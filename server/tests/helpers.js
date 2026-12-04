// Shared setup for the API test files. Each file gets its own database, dropped at the end.
process.env.NODE_ENV = 'test';
process.env.SSLCZ_STORE_ID = process.env.SSLCZ_STORE_ID || 'teststore';
process.env.SSLCZ_STORE_PASSWD = process.env.SSLCZ_STORE_PASSWD || 'testpass';
const { before, after } = require('node:test');
const { expect } = require('expect');
const mongoose = require('mongoose');
const request = require('supertest');
const bcrypt = require('bcryptjs');
const { createApp } = require('../src/app');
const config = require('../src/config');
const User = require('../src/models/User');
const { outbox } = require('../src/services/mailer');

const app = createApp();
const api = () => request(app);
const allWeek = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, start: '00:00', end: '23:45' }));

// A slot 2 days from now at 10:00 Dhaka time (04:00 UTC) plus an offset in hours.
function futureSlot(hoursOffset = 0) {
  const d = new Date(Date.now() + 2 * 24 * 3600 * 1000);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 4 + hoursOffset, 0)).toISOString();
}

// Reads the token from the newest email sent to this address, e.g. ...?token=abc
function tokenFromMail(email, subjectPart) {
  const mail = [...outbox].reverse().find((m) => m.to === email && m.subject.includes(subjectPart));
  if (!mail) return null;
  return mail.text.match(/token=([\w-]+)/)?.[1] || null;
}

const state = { n: 0, adminToken: null };

async function registerPatient({ verify = true } = {}) {
  state.n += 1;
  const email = `p${state.n}-${Date.now()}@test.bd`;
  const res = await api().post('/api/auth/register').send({ name: `Patient Number${state.n}`, email, password: 'secret123', role: 'patient', consent: true });
  expect(res.status).toBe(201);
  if (verify) {
    const v = await api().post('/api/auth/verify-email').send({ token: tokenFromMail(email, 'Confirm') });
    expect(v.status).toBe(200);
  }
  return { token: res.body.accessToken, id: res.body.user.id, email };
}

async function approvedDoctor() {
  state.n += 1;
  const reg = await api()
    .post('/api/auth/register')
    .send({
      name: `Dr. Test ${state.n}`,
      email: `d${state.n}-${Date.now()}@test.bd`,
      password: 'secret123',
      role: 'doctor',
      consent: true,
      doctor: { bmdcNumber: `A-${10000 + state.n}`, specialty: 'Medicine', feeBdt: 500 },
    });
  expect(reg.status).toBe(201);
  const token = reg.body.accessToken;
  const me = await api().patch('/api/doctors/me/profile').set('Authorization', `Bearer ${token}`).send({ availability: allWeek, slotMinutes: 15 });
  expect(me.status).toBe(200);
  const profileId = me.body.profile.id;
  const review = await api().post(`/api/admin/doctors/${profileId}/review`).set('Authorization', `Bearer ${state.adminToken}`).send({ decision: 'approve' });
  expect(review.status).toBe(200);
  return { token, profileId, userId: reg.body.user.id };
}

async function book(patient, doctor, startAt, extra = {}) {
  const res = await api().post('/api/appointments').set('Authorization', `Bearer ${patient.token}`).send({ doctorId: doctor.profileId, startAt, ...extra });
  return res;
}

async function bookAndPay(patient, doctor, startAt, extra) {
  const b = await book(patient, doctor, startAt, extra);
  expect(b.status).toBe(201);
  const init = await api().post('/api/payments/initiate').set('Authorization', `Bearer ${patient.token}`).send({ appointmentId: b.body.appointment.id, gateway: 'test' });
  expect(init.status).toBe(200);
  const pay = await api().post('/api/payments/test-gateway/pay').set('Authorization', `Bearer ${patient.token}`).send({ merchantTxnId: init.body.merchantTxnId });
  expect(pay.body.status).toBe('held');
  return { appointmentId: b.body.appointment.id, merchantTxnId: init.body.merchantTxnId };
}

function setupDatabase(name) {
  before(
    async () => {
      await mongoose.connect(config.mongoUri, { dbName: `bhf_${name}_${Date.now()}`, serverSelectionTimeoutMS: 20000 });
      await mongoose.syncIndexes();
      await User.create({ name: 'Admin', email: 'admin@test.bd', passwordHash: await bcrypt.hash('adminpass123', 12), role: 'admin', emailVerifiedAt: new Date() });
      const res = await api().post('/api/auth/login').send({ email: 'admin@test.bd', password: 'adminpass123' });
      state.adminToken = res.body.accessToken;
    },
    { timeout: 60000 }
  );
  after(async () => {
    if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
}

const auth = (t) => ({ Authorization: `Bearer ${t}` });

module.exports = { api, app, state, allWeek, futureSlot, tokenFromMail, registerPatient, approvedDoctor, book, bookAndPay, setupDatabase, auth, outbox };

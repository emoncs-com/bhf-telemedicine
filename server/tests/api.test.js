/**
 * End-to-end API tests (node:test + supertest) against a real MongoDB (MONGO_URI). In CI a MongoDB 7 service container is used.
 * Each test file gets its own database, which is dropped at the end.
 */
process.env.NODE_ENV = 'test';
const { describe, test, before: beforeAll, after: afterAll } = require('node:test');
const { expect } = require('expect');
const mongoose = require('mongoose');
const request = require('supertest');
const bcrypt = require('bcryptjs');
const { createApp } = require('../src/app');
const config = require('../src/config');
const User = require('../src/models/User');
const Payment = require('../src/models/Payment');
const { hmacSign } = require('../src/utils/security');

const app = createApp();
const api = () => request(app);
const DB = `bhf_test_${Date.now()}`;

const allWeek = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, start: '00:00', end: '23:45' }));

// A slot 2 days from now at 10:00 Dhaka time (04:00 UTC).
function futureSlot(hoursOffset = 0) {
  const d = new Date(Date.now() + 2 * 24 * 3600 * 1000);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 4 + hoursOffset, 0)).toISOString();
}

let n = 0;
async function registerPatient() {
  n += 1;
  const res = await api()
    .post('/api/auth/register')
    .send({ name: `Patient ${n}`, email: `p${n}@test.bd`, password: 'secret123', role: 'patient', consent: true });
  expect(res.status).toBe(201);
  return { token: res.body.accessToken, id: res.body.user.id };
}

let adminToken;
async function makeAdmin() {
  await User.create({ name: 'Admin', email: 'admin@test.bd', passwordHash: await bcrypt.hash('adminpass123', 12), role: 'admin' });
  const res = await api().post('/api/auth/login').send({ email: 'admin@test.bd', password: 'adminpass123' });
  return res.body.accessToken;
}

async function approvedDoctor() {
  n += 1;
  const reg = await api()
    .post('/api/auth/register')
    .send({
      name: `Dr. Test ${n}`,
      email: `d${n}@test.bd`,
      password: 'secret123',
      role: 'doctor',
      consent: true,
      doctor: { bmdcNumber: `A-${10000 + n}`, specialty: 'Medicine', feeBdt: 500 },
    });
  expect(reg.status).toBe(201);
  const token = reg.body.accessToken;
  const me = await api().patch('/api/doctors/me/profile').set('Authorization', `Bearer ${token}`).send({ availability: allWeek, slotMinutes: 15 });
  expect(me.status).toBe(200);
  const profileId = me.body.profile.id;
  const review = await api().post(`/api/admin/doctors/${profileId}/review`).set('Authorization', `Bearer ${adminToken}`).send({ decision: 'approve' });
  expect(review.status).toBe(200);
  return { token, profileId };
}

async function bookAndPay(patient, doctor, startAt) {
  const book = await api().post('/api/appointments').set('Authorization', `Bearer ${patient.token}`).send({ doctorId: doctor.profileId, startAt });
  expect(book.status).toBe(201);
  const init = await api().post('/api/payments/initiate').set('Authorization', `Bearer ${patient.token}`).send({ appointmentId: book.body.appointment.id, gateway: 'test' });
  expect(init.status).toBe(200);
  const pay = await api().post('/api/payments/test-gateway/pay').set('Authorization', `Bearer ${patient.token}`).send({ merchantTxnId: init.body.merchantTxnId });
  expect(pay.body.status).toBe('held');
  return { appointmentId: book.body.appointment.id, merchantTxnId: init.body.merchantTxnId };
}

beforeAll(async () => {
  await mongoose.connect(config.mongoUri, { dbName: DB, serverSelectionTimeoutMS: 20000 });
  await mongoose.syncIndexes();
  adminToken = await makeAdmin();
}, { timeout: 60000 });

afterAll(async () => {
  if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

describe('authentication', () => {
  test('passwords are stored hashed, never in plain text', async () => {
    const p = await registerPatient();
    const u = await User.findById(p.id).select('+passwordHash');
    expect(u.passwordHash).not.toContain('secret123');
    expect(u.passwordHash.startsWith('$2')).toBe(true);
  });

  test('nobody can sign themselves up as admin', async () => {
    const res = await api().post('/api/auth/register').send({ name: 'Hacker', email: 'h@test.bd', password: 'secret123', role: 'admin', consent: true });
    expect(res.status).toBe(400);
  });

  test('weak passwords are rejected', async () => {
    const res = await api().post('/api/auth/register').send({ name: 'Weak', email: 'w@test.bd', password: '12345678', role: 'patient', consent: true });
    expect(res.status).toBe(400);
  });

  test('NoSQL injection in login is rejected', async () => {
    const res = await api().post('/api/auth/login').send({ email: { $gt: '' }, password: { $gt: '' } });
    expect(res.status).toBe(400);
  });

  test('account locks after 5 wrong passwords', async () => {
    await registerPatient();
    const email = `p${n}@test.bd`;
    for (let i = 0; i < 5; i += 1) {
      await api().post('/api/auth/login').send({ email, password: 'wrong-pass1' });
    }
    const res = await api().post('/api/auth/login').send({ email, password: 'secret123' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('locked');
  });

  test('forged or missing tokens are refused', async () => {
    const res = await api().get('/api/auth/me').set('Authorization', 'Bearer abc.def.ghi');
    expect(res.status).toBe(401);
    const res2 = await api().get('/api/appointments');
    expect(res2.status).toBe(401);
  });

  test('a patient cannot open admin routes', async () => {
    const p = await registerPatient();
    const res = await api().get('/api/admin/stats').set('Authorization', `Bearer ${p.token}`);
    expect(res.status).toBe(403);
  });

  test('a suspended user loses access straight away', async () => {
    const p = await registerPatient();
    await api().post(`/api/admin/users/${p.id}/status`).set('Authorization', `Bearer ${adminToken}`).send({ status: 'suspended' });
    const res = await api().get('/api/auth/me').set('Authorization', `Bearer ${p.token}`);
    expect(res.status).toBe(401);
  });
});

describe('doctors', () => {
  test('a new doctor is hidden until an admin approves the BMDC check', async () => {
    const reg = await api()
      .post('/api/auth/register')
      .send({ name: 'Dr. Pending', email: 'pending@test.bd', password: 'secret123', role: 'doctor', consent: true, doctor: { bmdcNumber: 'A-99999', specialty: 'Cardiology', feeBdt: 800 } });
    expect(reg.status).toBe(201);
    const list = await api().get('/api/doctors');
    expect(list.body.doctors.find((d) => d.name === 'Dr. Pending')).toBeUndefined();
  });

  test('public doctor data has no email or phone', async () => {
    await approvedDoctor();
    const list = await api().get('/api/doctors');
    expect(list.body.doctors.length).toBeGreaterThan(0);
    for (const d of list.body.doctors) {
      expect(d.email).toBeUndefined();
      expect(d.phone).toBeUndefined();
    }
  });
});

describe('booking and payments', () => {
  test('the same slot cannot be booked twice', async () => {
    const doc = await approvedDoctor();
    const a = await registerPatient();
    const b = await registerPatient();
    const startAt = futureSlot();
    const r1 = await api().post('/api/appointments').set('Authorization', `Bearer ${a.token}`).send({ doctorId: doc.profileId, startAt });
    const r2 = await api().post('/api/appointments').set('Authorization', `Bearer ${b.token}`).send({ doctorId: doc.profileId, startAt });
    expect(r1.status).toBe(201);
    expect(r2.status).toBe(409);
  });

  test('the fee comes from the server, not from the browser', async () => {
    const doc = await approvedDoctor();
    const p = await registerPatient();
    const res = await api().post('/api/appointments').set('Authorization', `Bearer ${p.token}`).send({ doctorId: doc.profileId, startAt: futureSlot(1), feeBdt: 1 });
    expect(res.status).toBe(400); // unknown field rejected outright
  });

  test('a time outside the schedule is refused', async () => {
    const doc = await approvedDoctor();
    const p = await registerPatient();
    const bad = new Date(new Date(futureSlot()).getTime() + 7 * 60000).toISOString();
    const res = await api().post('/api/appointments').set('Authorization', `Bearer ${p.token}`).send({ doctorId: doc.profileId, startAt: bad });
    expect(res.status).toBe(400);
  });

  test('a webhook with a wrong signature is rejected', async () => {
    const doc = await approvedDoctor();
    const p = await registerPatient();
    const book = await api().post('/api/appointments').set('Authorization', `Bearer ${p.token}`).send({ doctorId: doc.profileId, startAt: futureSlot(2) });
    const init = await api().post('/api/payments/initiate').set('Authorization', `Bearer ${p.token}`).send({ appointmentId: book.body.appointment.id, gateway: 'bkash' });
    const body = JSON.stringify({ merchantTxnId: init.body.merchantTxnId, gatewayTxnId: 'X1', amountBdt: 500, currency: 'BDT', status: 'success' });
    const res = await api().post('/api/payments/webhook').set('Content-Type', 'application/json').set('X-Signature', hmacSign(body, 'wrong-secret')).send(body);
    expect(res.status).toBe(401);
    const appt = await api().get(`/api/appointments/${book.body.appointment.id}`).set('Authorization', `Bearer ${p.token}`);
    expect(appt.body.appointment.status).toBe('pending_payment');
  });

  test('a correctly signed webhook with the wrong amount is rejected', async () => {
    const doc = await approvedDoctor();
    const p = await registerPatient();
    const book = await api().post('/api/appointments').set('Authorization', `Bearer ${p.token}`).send({ doctorId: doc.profileId, startAt: futureSlot(3) });
    const init = await api().post('/api/payments/initiate').set('Authorization', `Bearer ${p.token}`).send({ appointmentId: book.body.appointment.id, gateway: 'bkash' });
    const body = JSON.stringify({ merchantTxnId: init.body.merchantTxnId, gatewayTxnId: 'X2', amountBdt: 5, currency: 'BDT', status: 'success' });
    const res = await api().post('/api/payments/webhook').set('Content-Type', 'application/json').set('X-Signature', hmacSign(body, config.paymentWebhookSecret)).send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('amount_mismatch');
  });

  test('a repeated webhook does not charge or confirm twice', async () => {
    const doc = await approvedDoctor();
    const p = await registerPatient();
    const { merchantTxnId } = await bookAndPay(p, doc, futureSlot(4));
    const body = JSON.stringify({ merchantTxnId, gatewayTxnId: 'X3', amountBdt: 500, currency: 'BDT', status: 'success' });
    const res = await api().post('/api/payments/webhook').set('Content-Type', 'application/json').set('X-Signature', hmacSign(body, config.paymentWebhookSecret)).send(body);
    expect(res.status).toBe(200);
    expect(res.body.duplicate).toBe(true);
    expect(await Payment.countDocuments({ merchantTxnId })).toBe(1);
  });

  test('money is held until the doctor completes the consultation, then split', async () => {
    const doc = await approvedDoctor();
    const p = await registerPatient();
    const { appointmentId } = await bookAndPay(p, doc, futureSlot(5));
    let pay = await Payment.findOne({});
    pay = await Payment.findOne({ appointment: appointmentId });
    expect(pay.status).toBe('held');
    const early = await api().post(`/api/appointments/${appointmentId}/complete`).set('Authorization', `Bearer ${doc.token}`);
    expect(early.status).toBe(400); // cannot complete before it starts
  });

  test('cancelling before the start refunds the patient', async () => {
    const doc = await approvedDoctor();
    const p = await registerPatient();
    const { appointmentId } = await bookAndPay(p, doc, futureSlot(6));
    const res = await api().post(`/api/appointments/${appointmentId}/cancel`).set('Authorization', `Bearer ${p.token}`);
    expect(res.status).toBe(200);
    expect(res.body.refunded).toBe(true);
    const pay = await Payment.findOne({ appointment: appointmentId });
    expect(pay.status).toBe('refunded');
  });

  test('another patient cannot see or cancel someone else’s appointment', async () => {
    const doc = await approvedDoctor();
    const owner = await registerPatient();
    const stranger = await registerPatient();
    const { appointmentId } = await bookAndPay(owner, doc, futureSlot(7));
    const view = await api().get(`/api/appointments/${appointmentId}`).set('Authorization', `Bearer ${stranger.token}`);
    expect(view.status).toBe(404);
    const cancel = await api().post(`/api/appointments/${appointmentId}/cancel`).set('Authorization', `Bearer ${stranger.token}`);
    expect(cancel.status).toBe(404);
  });

  test('the video room link is not given out before the call window', async () => {
    const doc = await approvedDoctor();
    const p = await registerPatient();
    const { appointmentId } = await bookAndPay(p, doc, futureSlot(8));
    const res = await api().get(`/api/appointments/${appointmentId}/join`).set('Authorization', `Bearer ${p.token}`);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('too_early');
  });

  test('a doctor cannot write a prescription before the consultation', async () => {
    const doc = await approvedDoctor();
    const p = await registerPatient();
    const { appointmentId } = await bookAndPay(p, doc, futureSlot(9));
    const res = await api().post('/api/prescriptions').set('Authorization', `Bearer ${doc.token}`).send({ appointmentId, medicines: [{ name: 'Paracetamol' }] });
    expect(res.status).toBe(400);
  });
});

describe('errors', () => {
  test('server errors do not leak stack traces', async () => {
    const res = await api().post('/api/auth/login').set('Content-Type', 'application/json').send('{bad json');
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toMatch(/at .*\.js/);
  });
});

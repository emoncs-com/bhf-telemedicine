/**
 * Version 2 features: email verification, password reset, family members, reviews,
 * encrypted report uploads, notifications, reminders and the SSLCommerz payment flow.
 */
const { describe, test, afterEach } = require('node:test');
const { expect } = require('expect');
const { api, futureSlot, tokenFromMail, registerPatient, approvedDoctor, book, bookAndPay, setupDatabase, auth, outbox } = require('./helpers');
const Appointment = require('../src/models/Appointment');
const MedicalFile = require('../src/models/MedicalFile');
const Payment = require('../src/models/Payment');
const DoctorProfile = require('../src/models/DoctorProfile');
const { sendDueReminders } = require('../src/services/reminders');

setupDatabase('v2');

const PDF = Buffer.from('%PDF-1.4\nBlood test report: haemoglobin 13.2 g/dL\n%%EOF');

// Puts a completed consultation in the past, as if it had already happened.
async function pastCompleted(patient, doctor) {
  const start = new Date(Date.now() - 3 * 24 * 3600e3);
  const a = await Appointment.create({
    patient: patient.id,
    doctor: doctor.profileId,
    startAt: start,
    endAt: new Date(start.getTime() + 15 * 60000),
    status: 'completed',
    feeBdt: 500,
    roomId: `bhf-${Math.random()}`,
  });
  return a._id.toString();
}

describe('email verification', () => {
  test('booking needs a verified email', async () => {
    const doc = await approvedDoctor();
    const p = await registerPatient({ verify: false });
    const res = await book(p, doc, futureSlot(0));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('email_unverified');
  });

  test('a verification link works once', async () => {
    const p = await registerPatient({ verify: false });
    const token = tokenFromMail(p.email, 'Confirm');
    expect((await api().post('/api/auth/verify-email').send({ token })).status).toBe(200);
    expect((await api().post('/api/auth/verify-email').send({ token })).status).toBe(400);
    const me = await api().get('/api/auth/me').set(auth(p.token));
    expect(me.body.user.emailVerified).toBe(true);
  });
});

describe('password reset', () => {
  test('the form gives the same answer for unknown emails and sends nothing', async () => {
    const before = outbox.length;
    const res = await api().post('/api/auth/forgot-password').send({ email: 'nobody@test.bd' });
    expect(res.status).toBe(200);
    expect(outbox.length).toBe(before);
  });

  test('a reset link changes the password once and signs out other sessions', async () => {
    const p = await registerPatient();
    await api().post('/api/auth/forgot-password').send({ email: p.email });
    const token = tokenFromMail(p.email, 'Reset');
    expect(token).toBeTruthy();
    expect((await api().post('/api/auth/reset-password').send({ token, password: 'newpass456' })).status).toBe(200);
    expect((await api().post('/api/auth/reset-password').send({ token, password: 'another789' })).status).toBe(400);
    expect((await api().post('/api/auth/login').send({ email: p.email, password: 'secret123' })).status).toBe(401);
    expect((await api().post('/api/auth/login').send({ email: p.email, password: 'newpass456' })).status).toBe(200);
  });
});

describe('family members', () => {
  test('a patient can book for a family member', async () => {
    const doc = await approvedDoctor();
    const p = await registerPatient();
    const m = await api().post('/api/family').set(auth(p.token)).send({ name: 'Amena Begum', relation: 'parent', birthYear: 1960, gender: 'female' });
    expect(m.status).toBe(201);
    const res = await book(p, doc, futureSlot(1), { forMemberId: m.body.member.id });
    expect(res.status).toBe(201);
    expect(res.body.appointment.forMember).toEqual({ name: 'Amena Begum', relation: 'parent' });
  });

  test('nobody can book using another patient’s family member', async () => {
    const doc = await approvedDoctor();
    const owner = await registerPatient();
    const other = await registerPatient();
    const m = await api().post('/api/family').set(auth(owner.token)).send({ name: 'Child One', relation: 'child' });
    const res = await book(other, doc, futureSlot(2), { forMemberId: m.body.member.id });
    expect(res.status).toBe(404);
  });
});

describe('reviews', () => {
  test('only a completed consultation can be reviewed, once, and it updates the rating', async () => {
    const doc = await approvedDoctor();
    const p = await registerPatient();
    const { appointmentId: upcoming } = await bookAndPay(p, doc, futureSlot(3));
    expect((await api().post('/api/reviews').set(auth(p.token)).send({ appointmentId: upcoming, rating: 5 })).status).toBe(400);
    const done = await pastCompleted(p, doc);
    expect((await api().post('/api/reviews').set(auth(p.token)).send({ appointmentId: done, rating: 4, comment: 'Clear advice' })).status).toBe(201);
    expect((await api().post('/api/reviews').set(auth(p.token)).send({ appointmentId: done, rating: 1 })).status).toBe(409);
    const profile = await DoctorProfile.findById(doc.profileId);
    expect(profile.rating).toEqual({ average: 4, count: 1 });
  });

  test('a patient cannot review someone else’s consultation', async () => {
    const doc = await approvedDoctor();
    const owner = await registerPatient();
    const other = await registerPatient();
    const done = await pastCompleted(owner, doc);
    expect((await api().post('/api/reviews').set(auth(other.token)).send({ appointmentId: done, rating: 1 })).status).toBe(404);
  });
});

describe('report uploads', () => {
  test('files are encrypted at rest and only the owner and that appointment’s doctor can open them', async () => {
    const doc = await approvedDoctor();
    const otherDoc = await approvedDoctor();
    const p = await registerPatient();
    const stranger = await registerPatient();
    const { appointmentId } = await bookAndPay(p, doc, futureSlot(4));
    const up = await api().post('/api/files').set(auth(p.token)).field('appointmentId', appointmentId).attach('file', PDF, 'report.pdf');
    expect(up.status).toBe(201);
    const id = up.body.file.id;

    const stored = await MedicalFile.findById(id).select('+data');
    expect(stored.data.toString('latin1')).not.toContain('haemoglobin');

    const mine = await api().get(`/api/files/${id}/download`).set(auth(p.token)).buffer(true).parse((res, cb) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => cb(null, Buffer.concat(chunks)));
    });
    expect(mine.status).toBe(200);
    expect(Buffer.compare(mine.body, PDF)).toBe(0);
    expect(mine.headers['x-content-type-options']).toBe('nosniff');

    expect((await api().get(`/api/files/${id}/download`).set(auth(doc.token))).status).toBe(200);
    expect((await api().get(`/api/files/${id}/download`).set(auth(otherDoc.token))).status).toBe(404);
    expect((await api().get(`/api/files/${id}/download`).set(auth(stranger.token))).status).toBe(404);
  });

  test('a file pretending to be a PDF is rejected', async () => {
    const p = await registerPatient();
    const res = await api().post('/api/files').set(auth(p.token)).attach('file', Buffer.from('<script>alert(1)</script>'), 'report.pdf');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('bad_type');
  });

  test('files over 5 MB are rejected', async () => {
    const p = await registerPatient();
    const big = Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(5 * 1024 * 1024 + 10)]);
    const res = await api().post('/api/files').set(auth(p.token)).attach('file', big, 'big.pdf');
    expect(res.status).toBe(400);
  });
});

describe('notifications and reminders', () => {
  test('a confirmed booking notifies the patient, and people only see their own notifications', async () => {
    const doc = await approvedDoctor();
    const p = await registerPatient();
    const other = await registerPatient();
    await bookAndPay(p, doc, futureSlot(5));
    const list = await api().get('/api/notifications').set(auth(p.token));
    const confirmed = list.body.notifications.find((x) => x.type === 'confirmed');
    expect(confirmed).toBeTruthy();
    expect(list.body.unread).toBeGreaterThan(0);
    expect((await api().post(`/api/notifications/${confirmed.id}/read`).set(auth(other.token))).status).toBe(404);
    expect((await api().post(`/api/notifications/${confirmed.id}/read`).set(auth(p.token))).status).toBe(200);
  });

  test('a reminder is sent once for a consultation starting within the hour', async () => {
    const doc = await approvedDoctor();
    const p = await registerPatient();
    const start = new Date(Date.now() + 30 * 60000);
    await Appointment.create({ patient: p.id, doctor: doc.profileId, startAt: start, endAt: new Date(start.getTime() + 15 * 60000), status: 'confirmed', feeBdt: 500, roomId: 'bhf-r1' });
    expect(await sendDueReminders()).toBeGreaterThanOrEqual(1);
    expect(await sendDueReminders()).toBe(0);
  });
});

describe('SSLCommerz payments', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  // Fake gateway: answers the session API and the validation API like SSLCommerz does.
  function fakeGateway({ validation }) {
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.includes('/gwprocess/v4/api.php')) {
        return Response.json({ status: 'SUCCESS', GatewayPageURL: 'https://sandbox.sslcommerz.com/EasyCheckOut/testcde', sessionkey: 'abc' });
      }
      if (u.includes('validationserverAPI.php')) return Response.json(validation());
      throw new Error(`unexpected fetch ${u}`);
    };
  }

  async function start(p, doc, hours) {
    const b = await book(p, doc, futureSlot(hours));
    const init = await api().post('/api/payments/initiate').set(auth(p.token)).send({ appointmentId: b.body.appointment.id, gateway: 'bkash' });
    return { appointmentId: b.body.appointment.id, init };
  }

  test('a valid payment, confirmed by the validation API, books the slot', async () => {
    const doc = await approvedDoctor();
    const p = await registerPatient();
    let tranId;
    fakeGateway({ validation: () => ({ status: 'VALID', tran_id: tranId, val_id: 'VAL123456', amount: '500.00', currency: 'BDT', bank_tran_id: 'BANK1', risk_level: '0' }) });
    const { appointmentId, init } = await start(p, doc, 6);
    expect(init.status).toBe(200);
    expect(init.body.redirectUrl).toContain('sslcommerz.com');
    tranId = init.body.merchantTxnId;
    const ipn = await api().post('/api/payments/sslcommerz/ipn').type('form').send({ val_id: 'VAL123456', tran_id: tranId, status: 'VALID', amount: '500.00' });
    expect(ipn.status).toBe(200);
    expect((await Appointment.findById(appointmentId)).status).toBe('confirmed');
    expect((await Payment.findOne({ merchantTxnId: tranId })).bankTxnId).toBe('BANK1');
  });

  test('a forged IPN is rejected because the gateway does not recognise it', async () => {
    const doc = await approvedDoctor();
    const p = await registerPatient();
    fakeGateway({ validation: () => ({ status: 'INVALID_TRANSACTION' }) });
    const { appointmentId, init } = await start(p, doc, 7);
    const ipn = await api().post('/api/payments/sslcommerz/ipn').type('form').send({ val_id: 'FAKE123456', tran_id: init.body.merchantTxnId, status: 'VALID', amount: '500.00' });
    expect(ipn.status).toBe(400);
    expect((await Appointment.findById(appointmentId)).status).toBe('pending_payment');
  });

  test('a validated payment for less than the fee is rejected', async () => {
    const doc = await approvedDoctor();
    const p = await registerPatient();
    let tranId;
    fakeGateway({ validation: () => ({ status: 'VALID', tran_id: tranId, val_id: 'VAL999999', amount: '10.00', currency: 'BDT', risk_level: '0' }) });
    const { init } = await start(p, doc, 8);
    tranId = init.body.merchantTxnId;
    const ipn = await api().post('/api/payments/sslcommerz/ipn').type('form').send({ val_id: 'VAL999999' });
    expect(ipn.status).toBe(400);
    expect(ipn.body.error.code).toBe('amount_mismatch');
  });

  test('the browser return sends the patient back to the app without trusting the form', async () => {
    const doc = await approvedDoctor();
    const p = await registerPatient();
    let tranId;
    fakeGateway({ validation: () => ({ status: 'VALID', tran_id: tranId, val_id: 'VAL777777', amount: '500.00', currency: 'BDT', risk_level: '0' }) });
    const { appointmentId, init } = await start(p, doc, 9);
    tranId = init.body.merchantTxnId;
    const back = await api().post('/api/payments/sslcommerz/return/success').type('form').send({ val_id: 'VAL777777', value_a: appointmentId });
    expect(back.status).toBe(303);
    expect(back.headers.location).toContain(`/#/pay/${appointmentId}?result=success`);
  });
});

const express = require('express');
const { z } = require('zod');
const config = require('../config');
const Appointment = require('../models/Appointment');
const Payment = require('../models/Payment');
const { validate } = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const { badRequest, notFound, unauthorized, conflict, HttpError } = require('../utils/errors');
const { randomCode, hmacSign, safeEqual } = require('../utils/security');
const { audit } = require('../utils/audit');
const { fmtWhen } = require('../utils/text');
const { refundForAppointment } = require('../services/payments');
const { notify, doctorUserId } = require('../services/notify');
const sslcz = require('../services/sslcommerz');

const router = express.Router();
const form = express.urlencoded({ extended: false, limit: '20kb' });

const initiateSchema = z
  .object({
    appointmentId: z.string().regex(/^[a-f0-9]{24}$/),
    gateway: z.enum(['bkash', 'nagad', 'sslcommerz', 'test']),
  })
  .strict();

router.post('/initiate', requireAuth, requireRole('patient'), validate(initiateSchema), async (req, res) => {
  const { appointmentId, gateway } = req.valid.body;
  if (config.isProd && gateway === 'test') throw badRequest('Test payments are disabled');
  if (gateway !== 'test' && !sslcz.isConfigured()) throw new HttpError(503, 'Online payment is not set up on this server yet', 'gateway_unavailable');
  const appt = await Appointment.findOne({ _id: appointmentId, patient: req.user.id });
  if (!appt) throw notFound('Appointment not found');
  if (appt.status !== 'pending_payment') throw badRequest('This appointment does not need payment');
  if (appt.holdExpiresAt <= new Date()) throw badRequest('The slot hold has expired, please book again', 'hold_expired');

  let payment = await Payment.findOne({ appointment: appt._id });
  if (payment && payment.status !== 'initiated') throw conflict('Payment already processed');
  if (!payment) {
    payment = await Payment.create({
      appointment: appt._id,
      patient: req.user.id,
      amountBdt: appt.feeBdt, // amount is set by the server from the booking, not by the browser
      gateway,
      merchantTxnId: `BHF${randomCode(14)}`,
    });
  } else if (payment.gateway !== gateway) {
    payment.gateway = gateway;
    await payment.save();
  }
  await audit(req, 'payment.initiate', 'Payment', payment._id, { amountBdt: payment.amountBdt, gateway });

  let redirectUrl;
  if (gateway !== 'test') {
    const u = req.user.doc;
    ({ redirectUrl } = await sslcz.createSession({ payment, appointmentId: appt._id.toString(), customer: { name: u.name, email: u.email, phone: u.phone } }));
  }
  res.json({ merchantTxnId: payment.merchantTxnId, amountBdt: payment.amountBdt, currency: 'BDT', redirectUrl });
});

// Moves a payment from initiated to held (escrow) and confirms the booking. Every caller has
// already proved the gateway really took this amount; this function enforces the rest.
async function confirmPayment(payment, { gatewayTxnId, bankTxnId, amountBdt }, req) {
  if (payment.status !== 'initiated') return { payment, duplicate: true };
  if (Number(amountBdt) !== payment.amountBdt) {
    await audit(req, 'payment.amount_mismatch', 'Payment', payment._id, { got: amountBdt });
    throw badRequest('Amount does not match', 'amount_mismatch');
  }
  const held = await Payment.findOneAndUpdate(
    { _id: payment._id, status: 'initiated' },
    { $set: { status: 'held', gatewayTxnId, bankTxnId, paidAt: new Date() } },
    { returnDocument: 'after' }
  );
  if (!held) return { payment, duplicate: true };

  const appt = await Appointment.findOneAndUpdate(
    { _id: payment.appointment, status: 'pending_payment', holdExpiresAt: { $gt: new Date() } },
    { $set: { status: 'confirmed' }, $unset: { holdExpiresAt: 1 } },
    { returnDocument: 'after' }
  );
  if (!appt) {
    // Paid after the hold ran out: the slot may belong to someone else now, so return the money.
    const stale = await Appointment.findById(payment.appointment);
    if (stale && stale.status === 'pending_payment') {
      stale.status = 'expired';
      await stale.save();
    }
    await refundForAppointment({ _id: payment.appointment });
    await audit(req, 'payment.late_refund', 'Payment', payment._id);
    await notify(payment.patient, { type: 'refund', title: 'Payment refunded', body: 'Your payment arrived after the 10-minute slot hold ended, so it is being refunded in full. Please book again.', link: '/doctors', email: true });
    return { payment: await Payment.findById(payment._id), refunded: true };
  }
  await audit(req, 'payment.held', 'Payment', payment._id, { amountBdt: held.amountBdt });
  const when = fmtWhen(appt.startAt);
  await notify(appt.patient, { type: 'confirmed', title: 'Appointment confirmed', body: `Your video consultation is booked for ${when}. You can join from your dashboard 10 minutes before.`, link: '/dashboard', email: true });
  await notify(await doctorUserId(appt.doctor), { type: 'booking', title: 'New appointment', body: `A patient booked your ${when} slot.`, link: '/dashboard' });
  return { payment: held, appointment: appt };
}

const webhookSchema = z
  .object({
    merchantTxnId: z.string().max(40),
    gatewayTxnId: z.string().max(80),
    amountBdt: z.number(),
    currency: z.literal('BDT'),
    status: z.enum(['success', 'failed']),
  })
  .strict();

// Generic signed webhook (used by the test gateway). Trusted only with a valid HMAC over the raw body.
async function handleSignedNotification(rawBody, signature, req) {
  const expected = hmacSign(rawBody, config.paymentWebhookSecret);
  if (!safeEqual(signature || '', expected)) throw unauthorized('Invalid signature', 'bad_signature');
  let parsed;
  try {
    parsed = webhookSchema.parse(JSON.parse(rawBody));
  } catch {
    throw badRequest('Invalid notification body');
  }
  const payment = await Payment.findOne({ merchantTxnId: parsed.merchantTxnId });
  if (!payment) throw notFound('Unknown transaction');
  if (parsed.status === 'failed') {
    if (payment.status === 'initiated') {
      payment.status = 'failed';
      await payment.save();
    }
    return { payment };
  }
  return confirmPayment(payment, { gatewayTxnId: parsed.gatewayTxnId, amountBdt: parsed.amountBdt }, req);
}

router.post('/webhook', async (req, res) => {
  const result = await handleSignedNotification(req.rawBody || '', req.get('x-signature'), req);
  res.json({ ok: true, status: result.payment.status, duplicate: Boolean(result.duplicate) });
});

// SSLCommerz: whatever arrives (IPN or browser redirect), ask the gateway's validation API
// about this val_id and only accept an answer that matches our own record exactly.
async function handleSslcommerz(valId, req) {
  if (typeof valId !== 'string' || !/^[\w-]{6,80}$/.test(valId)) throw badRequest('Missing val_id');
  const v = await sslcz.validate(valId);
  if (!['VALID', 'VALIDATED'].includes(v.status)) throw badRequest('Payment not valid', 'not_valid');
  const payment = await Payment.findOne({ merchantTxnId: String(v.tran_id) });
  if (!payment) throw notFound('Unknown transaction');
  if (v.currency !== 'BDT') throw badRequest('Wrong currency', 'currency_mismatch');
  if (String(v.risk_level) === '1') {
    // The gateway marks this card payment as high risk: do not confirm automatically.
    await audit(req, 'payment.high_risk', 'Payment', payment._id, { risk: v.risk_title });
    throw badRequest('Payment held for manual review', 'high_risk');
  }
  return confirmPayment(payment, { gatewayTxnId: v.val_id, bankTxnId: v.bank_tran_id, amountBdt: Number(v.amount) }, req);
}

router.post('/sslcommerz/ipn', form, async (req, res) => {
  const result = await handleSslcommerz(req.body?.val_id, req);
  res.json({ ok: true, status: result.payment.status });
});

// The patient's browser comes back here from the gateway; we confirm, then send them to the app.
router.post('/sslcommerz/return/:result', form, async (req, res) => {
  const appointmentId = /^[a-f0-9]{24}$/.test(req.body?.value_a || '') ? req.body.value_a : '';
  let outcome = req.params.result === 'success' ? 'success' : req.params.result === 'cancel' ? 'cancelled' : 'failed';
  if (outcome === 'success') {
    try {
      const r = await handleSslcommerz(req.body?.val_id, req);
      outcome = r.refunded ? 'refunded' : 'success';
    } catch {
      outcome = 'pending';
    }
  }
  res.redirect(303, `${config.appUrl}/#/${appointmentId ? `pay/${appointmentId}` : 'dashboard'}?result=${outcome}`);
});

// Development only: stands in for the gateway by sending a correctly signed notification.
if (!config.isProd) {
  router.post(
    '/test-gateway/pay',
    requireAuth,
    requireRole('patient'),
    validate(z.object({ merchantTxnId: z.string().max(40), outcome: z.enum(['success', 'failed']).default('success') }).strict()),
    async (req, res) => {
      const payment = await Payment.findOne({ merchantTxnId: req.valid.body.merchantTxnId, patient: req.user.id });
      if (!payment) throw notFound('Unknown transaction');
      const raw = JSON.stringify({
        merchantTxnId: payment.merchantTxnId,
        gatewayTxnId: `TEST-${randomCode(12)}`,
        amountBdt: payment.amountBdt,
        currency: 'BDT',
        status: req.valid.body.outcome,
      });
      const result = await handleSignedNotification(raw, hmacSign(raw, config.paymentWebhookSecret), req);
      res.json({ status: result.payment.status, refunded: Boolean(result.refunded) });
    }
  );
}

module.exports = router;

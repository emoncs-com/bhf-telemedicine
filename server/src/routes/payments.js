const express = require('express');
const { z } = require('zod');
const config = require('../config');
const Appointment = require('../models/Appointment');
const Payment = require('../models/Payment');
const { validate } = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const { badRequest, notFound, unauthorized, conflict } = require('../utils/errors');
const { randomCode, hmacSign, safeEqual } = require('../utils/security');
const { audit } = require('../utils/audit');
const { refundForAppointment } = require('../services/payments');

const router = express.Router();

const initiateSchema = z
  .object({
    appointmentId: z.string().regex(/^[a-f0-9]{24}$/),
    gateway: z.enum(['bkash', 'nagad', 'sslcommerz', 'test']),
  })
  .strict();

router.post('/initiate', requireAuth, requireRole('patient'), validate(initiateSchema), async (req, res) => {
  const { appointmentId, gateway } = req.valid.body;
  if (config.isProd && gateway === 'test') throw badRequest('Test payments are disabled');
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
  }
  await audit(req, 'payment.initiate', 'Payment', payment._id, { amountBdt: payment.amountBdt, gateway });
  // With a real gateway this returns the gateway's checkout URL (bKash / SSLCommerz session).
  res.json({ merchantTxnId: payment.merchantTxnId, amountBdt: payment.amountBdt, currency: 'BDT' });
});

const webhookSchema = z
  .object({
    merchantTxnId: z.string().max(40),
    gatewayTxnId: z.string().max(80),
    amountBdt: z.number(),
    currency: z.literal('BDT'),
    status: z.enum(['success', 'failed']),
  })
  .strict();

// The payment gateway calls this server-to-server. We trust it only if the HMAC signature
// over the exact raw body matches our shared secret, and the amount matches what we charged.
async function handleGatewayNotification(rawBody, signature, req) {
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

  // Idempotent: a gateway may send the same notification more than once.
  if (payment.status !== 'initiated') return { payment, duplicate: true };

  if (parsed.status === 'failed') {
    payment.status = 'failed';
    await payment.save();
    return { payment };
  }
  if (parsed.amountBdt !== payment.amountBdt) {
    await audit(req, 'payment.amount_mismatch', 'Payment', payment._id, { got: parsed.amountBdt });
    throw badRequest('Amount does not match', 'amount_mismatch');
  }

  const held = await Payment.findOneAndUpdate(
    { _id: payment._id, status: 'initiated' },
    { $set: { status: 'held', gatewayTxnId: parsed.gatewayTxnId, paidAt: new Date() } },
    { new: true }
  );
  if (!held) return { payment, duplicate: true };

  const appt = await Appointment.findOneAndUpdate(
    { _id: payment.appointment, status: 'pending_payment', holdExpiresAt: { $gt: new Date() } },
    { $set: { status: 'confirmed' }, $unset: { holdExpiresAt: 1 } },
    { new: true }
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
    return { payment: await Payment.findById(payment._id), refunded: true };
  }
  await audit(req, 'payment.held', 'Payment', payment._id, { amountBdt: held.amountBdt });
  return { payment: held, appointment: appt };
}

router.post('/webhook', async (req, res) => {
  const result = await handleGatewayNotification(req.rawBody || '', req.get('x-signature'), req);
  res.json({ ok: true, status: result.payment.status, duplicate: Boolean(result.duplicate) });
});

// Development only: stands in for bKash / SSLCommerz by sending a correctly signed notification.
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
      const result = await handleGatewayNotification(raw, hmacSign(raw, config.paymentWebhookSecret), req);
      res.json({ status: result.payment.status, refunded: Boolean(result.refunded) });
    }
  );
}

module.exports = router;

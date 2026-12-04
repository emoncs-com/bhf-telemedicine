const express = require('express');
const mongoose = require('mongoose');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const config = require('../config');
const Prescription = require('../models/Prescription');
const { validate } = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const { badRequest, notFound, conflict } = require('../utils/errors');
const { randomCode } = require('../utils/security');
const { audit } = require('../utils/audit');
const { loadForUser, myDoctorProfileId } = require('./appointments');
const { notify } = require('../services/notify');

const router = express.Router();

const medicine = z
  .object({
    name: z.string().trim().min(1).max(120),
    dose: z.string().trim().max(60).optional(),
    frequency: z.string().trim().max(60).optional(),
    duration: z.string().trim().max(60).optional(),
    note: z.string().trim().max(200).optional(),
  })
  .strict();

const createSchema = z
  .object({
    appointmentId: z.string().regex(/^[a-f0-9]{24}$/),
    diagnosis: z.string().trim().max(500).optional(),
    medicines: z.array(medicine).max(20).default([]),
    tests: z.array(z.string().trim().max(120)).max(20).default([]),
    advice: z.string().trim().max(1000).optional(),
    followUpDays: z.number().int().min(0).max(365).optional(),
  })
  .strict();

function view(p) {
  return {
    id: p._id.toString(),
    appointment: p.appointment.toString(),
    patient: p.patient?.name ? { name: p.patient.name } : undefined,
    doctor: p.doctor?.bmdcNumber
      ? { name: p.doctor.user?.name, bmdcNumber: p.doctor.bmdcNumber, specialty: p.doctor.specialty, degrees: p.doctor.degrees }
      : undefined,
    diagnosis: p.diagnosis,
    medicines: p.medicines,
    tests: p.tests,
    advice: p.advice,
    followUpDays: p.followUpDays,
    verifyCode: p.verifyCode,
    createdAt: p.createdAt,
  };
}

const populateAll = (q) =>
  q.populate('patient', 'name').populate({ path: 'doctor', select: 'bmdcNumber specialty degrees user', populate: { path: 'user', select: 'name' } });

router.post('/', requireAuth, requireRole('doctor'), validate(createSchema), async (req, res) => {
  const body = req.valid.body;
  const { appt, isDoctor } = await loadForUser(req, body.appointmentId);
  if (!isDoctor) throw notFound('Appointment not found');
  if (!['confirmed', 'completed'].includes(appt.status)) throw badRequest('Only for confirmed appointments');
  if (Date.now() < appt.startAt.getTime()) throw badRequest('You can write the prescription once the consultation starts', 'too_early');
  if (await Prescription.exists({ appointment: appt._id })) throw conflict('A prescription already exists for this appointment');
  const p = await Prescription.create({
    appointment: appt._id,
    patient: appt.patient,
    doctor: appt.doctor,
    diagnosis: body.diagnosis,
    medicines: body.medicines,
    tests: body.tests,
    advice: body.advice,
    followUpDays: body.followUpDays,
    verifyCode: randomCode(10),
  });
  await audit(req, 'prescription.create', 'Prescription', p._id);
  await notify(appt.patient, { type: 'prescription', title: 'Your prescription is ready', body: 'Open it from your dashboard to download or print it.', link: `/prescriptions/${p._id}`, email: true });
  res.status(201).json({ prescription: view(await populateAll(Prescription.findById(p._id))) });
});

router.get('/', requireAuth, requireRole('patient', 'doctor'), async (req, res) => {
  const filter = req.user.role === 'patient' ? { patient: req.user.id } : { doctor: await myDoctorProfileId(req) };
  const list = await populateAll(Prescription.find(filter).sort({ createdAt: -1 }).limit(200));
  res.json({ prescriptions: list.map(view) });
});

// Public check for pharmacies. Rate limited so codes cannot be guessed by brute force,
// and it shows only patient initials.
const verifyLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: config.env === 'test' ? 1000 : 30 });
router.get('/verify/:code', verifyLimiter, async (req, res) => {
  const code = String(req.params.code || '').toUpperCase();
  if (!/^[A-Z2-9]{10}$/.test(code)) throw notFound('Prescription not found');
  const p = await populateAll(Prescription.findOne({ verifyCode: code }));
  if (!p) throw notFound('Prescription not found');
  const initials = (p.patient?.name || '')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => `${w[0]}.`)
    .join(' ');
  res.json({
    valid: true,
    issuedAt: p.createdAt,
    patientInitials: initials,
    doctor: { name: p.doctor.user?.name, bmdcNumber: p.doctor.bmdcNumber, specialty: p.doctor.specialty },
    medicines: p.medicines,
  });
});

router.get('/:id', requireAuth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw notFound('Prescription not found');
  const p = await populateAll(Prescription.findById(req.params.id));
  if (!p) throw notFound('Prescription not found');
  const mine =
    (req.user.role === 'patient' && p.patient._id.toString() === req.user.id) ||
    (req.user.role === 'doctor' && p.doctor._id.toString() === (await myDoctorProfileId(req)));
  if (!mine) throw notFound('Prescription not found');
  await audit(req, 'prescription.view', 'Prescription', p._id);
  res.json({ prescription: view(p) });
});

module.exports = router;

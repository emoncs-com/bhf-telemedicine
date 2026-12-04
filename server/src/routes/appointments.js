const express = require('express');
const crypto = require('crypto');
const mongoose = require('mongoose');
const { z } = require('zod');
const config = require('../config');
const Appointment = require('../models/Appointment');
const DoctorProfile = require('../models/DoctorProfile');
const Payment = require('../models/Payment');
const { validate } = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const { badRequest, forbidden, notFound, conflict } = require('../utils/errors');
const { isOfferedSlot } = require('../utils/slots');
const { audit } = require('../utils/audit');
const { releaseForAppointment, refundForAppointment } = require('../services/payments');
const { notify, doctorUserId } = require('../services/notify');
const { fmtWhen } = require('../utils/text');

const router = express.Router();
router.use(requireAuth);

const JOIN_EARLY_MIN = 10;
const JOIN_LATE_MIN = 60;

async function myDoctorProfileId(req) {
  if (req.user.role !== 'doctor') return null;
  if (req.doctorProfileId !== undefined) return req.doctorProfileId;
  const p = await DoctorProfile.findOne({ user: req.user.id }).select('_id');
  req.doctorProfileId = p ? p._id.toString() : null;
  return req.doctorProfileId;
}

// Central access rule for one appointment. Every route below goes through it.
async function loadForUser(req, id, extraSelect = '') {
  if (!mongoose.isValidObjectId(id)) throw notFound('Appointment not found');
  const appt = await Appointment.findById(id).select(extraSelect);
  if (!appt) throw notFound('Appointment not found');
  const { role } = req.user;
  const isPatient = role === 'patient' && appt.patient.toString() === req.user.id;
  const isDoctor = role === 'doctor' && appt.doctor.toString() === (await myDoctorProfileId(req));
  const isHospital = role === 'hospital_admin' && appt.hospital && appt.hospital.toString() === req.user.hospital;
  const isAdmin = role === 'admin';
  // Answer "not found" rather than "forbidden" so ids of other people's appointments are not confirmed.
  if (!isPatient && !isDoctor && !isHospital && !isAdmin) throw notFound('Appointment not found');
  return { appt, isPatient, isDoctor, isHospital, isAdmin };
}

function view(a) {
  return {
    id: a._id.toString(),
    patient: a.patient?.name ? { id: a.patient._id.toString(), name: a.patient.name } : a.patient?.toString(),
    doctor: a.doctor?.specialty
      ? { id: a.doctor._id.toString(), name: a.doctor.user?.name, specialty: a.doctor.specialty }
      : a.doctor?.toString(),
    startAt: a.startAt,
    endAt: a.endAt,
    status: a.status,
    feeBdt: a.feeBdt,
    holdExpiresAt: a.status === 'pending_payment' ? a.holdExpiresAt : undefined,
    reason: a.reason,
    forMember: a.forMember?.name ? { name: a.forMember.name, relation: a.forMember.relation } : null,
  };
}

const bookSchema = z
  .object({
    doctorId: z.string().regex(/^[a-f0-9]{24}$/),
    startAt: z.iso.datetime(),
    reason: z.string().trim().max(500).optional(),
    forMemberId: z.string().regex(/^[a-f0-9]{24}$/).optional(),
  })
  .strict();

router.post('/', requireRole('patient'), validate(bookSchema), async (req, res) => {
  const { doctorId, reason, forMemberId } = req.valid.body;
  // A verified email means we can reach the patient about their booking and refunds.
  if (!req.user.doc.emailVerifiedAt) throw badRequest('Please verify your email before booking', 'email_unverified');
  let forMember;
  if (forMemberId) {
    const m = req.user.doc.family.id(forMemberId);
    if (!m) throw notFound('Family member not found');
    forMember = { memberId: m._id.toString(), name: m.name, relation: m.relation };
  }
  const startAt = new Date(req.valid.body.startAt);
  const profile = await DoctorProfile.findOne({ _id: doctorId, 'verification.status': 'approved' }).populate('user', 'status');
  if (!profile || profile.user?.status !== 'active') throw notFound('Doctor not found');
  if (!isOfferedSlot(profile, startAt)) throw badRequest('This time is not in the doctor’s schedule', 'invalid_slot');
  if (startAt.getTime() < Date.now() + 30 * 60000) throw badRequest('Please book at least 30 minutes ahead', 'too_soon');

  // Limit unpaid holds so one account cannot block a doctor's whole day.
  const openHolds = await Appointment.countDocuments({
    patient: req.user.id,
    status: 'pending_payment',
    holdExpiresAt: { $gt: new Date() },
  });
  if (openHolds >= 3) throw conflict('Finish or cancel your unpaid bookings first', 'too_many_holds');

  // Free this slot if an earlier unpaid hold on it has run out.
  await Appointment.updateMany(
    { doctor: profile._id, startAt, status: 'pending_payment', holdExpiresAt: { $lte: new Date() } },
    { $set: { status: 'expired' } }
  );

  try {
    const appt = await Appointment.create({
      patient: req.user.id,
      doctor: profile._id,
      hospital: profile.hospital,
      startAt,
      endAt: new Date(startAt.getTime() + profile.slotMinutes * 60000),
      feeBdt: profile.feeBdt, // the price always comes from the database
      holdExpiresAt: new Date(Date.now() + config.slotHoldMinutes * 60000),
      reason,
      forMember,
      roomId: `bhf-${crypto.randomUUID()}`,
    });
    await audit(req, 'appointment.book', 'Appointment', appt._id);
    res.status(201).json({ appointment: view(appt) });
  } catch (err) {
    // The unique index makes double-booking impossible even if two patients click at the same moment.
    if (err.code === 11000) throw conflict('Someone just booked this slot. Please pick another.', 'slot_taken');
    throw err;
  }
});

router.get('/', async (req, res) => {
  const filter = {};
  if (req.user.role === 'patient') filter.patient = req.user.id;
  else if (req.user.role === 'doctor') filter.doctor = await myDoctorProfileId(req);
  else if (req.user.role === 'hospital_admin') filter.hospital = req.user.hospital;
  else if (req.user.role !== 'admin') throw forbidden();
  const list = await Appointment.find(filter)
    .sort({ startAt: -1 })
    .limit(200)
    .populate('patient', 'name')
    .populate({ path: 'doctor', select: 'specialty user', populate: { path: 'user', select: 'name' } });
  res.json({ appointments: list.map(view) });
});

router.get('/:id', async (req, res) => {
  const { appt } = await loadForUser(req, req.params.id);
  await appt.populate('patient', 'name');
  await appt.populate({ path: 'doctor', select: 'specialty user', populate: { path: 'user', select: 'name' } });
  res.json({ appointment: view(appt) });
});

router.get('/:id/join', async (req, res) => {
  const { appt, isPatient, isDoctor } = await loadForUser(req, req.params.id, '+roomId');
  if (!isPatient && !isDoctor) throw forbidden('Only the patient and the doctor can join the call');
  if (appt.status !== 'confirmed') throw badRequest('This appointment is not confirmed', 'not_confirmed');
  const now = Date.now();
  if (now < appt.startAt.getTime() - JOIN_EARLY_MIN * 60000) throw badRequest('The call opens 10 minutes before the start time', 'too_early');
  if (now > appt.endAt.getTime() + JOIN_LATE_MIN * 60000) throw badRequest('This call has ended', 'too_late');
  await audit(req, 'appointment.join', 'Appointment', appt._id);
  res.json({ roomUrl: `https://meet.jit.si/${appt.roomId}` });
});

router.post('/:id/cancel', async (req, res) => {
  const { appt, isPatient, isDoctor, isAdmin } = await loadForUser(req, req.params.id);
  if (!isPatient && !isDoctor && !isAdmin) throw forbidden();
  if (!['pending_payment', 'confirmed'].includes(appt.status)) throw badRequest('This appointment cannot be cancelled');
  // Patients can cancel with a full refund until the start time. Doctors and admins can always cancel.
  if (isPatient && appt.startAt.getTime() <= Date.now()) throw badRequest('It is too late to cancel this appointment', 'too_late');
  const updated = await Appointment.findOneAndUpdate(
    { _id: appt._id, status: appt.status },
    { $set: { status: 'cancelled', cancelledBy: req.user.role === 'admin' ? 'admin' : req.user.role, cancelledAt: new Date() } },
    { returnDocument: 'after' }
  );
  if (!updated) throw conflict('The appointment changed, please refresh');
  const refund = await refundForAppointment(updated);
  await audit(req, 'appointment.cancel', 'Appointment', appt._id, { refunded: Boolean(refund) });
  const when = fmtWhen(updated.startAt);
  if (!isPatient) {
    await notify(updated.patient, { type: 'cancelled', title: 'Appointment cancelled', body: `Your consultation on ${when} was cancelled${refund ? ' and your payment will be refunded in full' : ''}.`, link: '/dashboard', email: true });
  }
  if (!isDoctor && updated.status === 'cancelled' && appt.status === 'confirmed') {
    await notify(await doctorUserId(updated.doctor), { type: 'cancelled', title: 'Appointment cancelled', body: `The consultation on ${when} was cancelled by the ${isPatient ? 'patient' : 'admin'}.`, link: '/dashboard' });
  }
  res.json({ appointment: view(updated), refunded: Boolean(refund) });
});

router.post('/:id/complete', requireRole('doctor'), async (req, res) => {
  const { appt, isDoctor } = await loadForUser(req, req.params.id);
  if (!isDoctor) throw forbidden();
  if (appt.status !== 'confirmed') throw badRequest('Only confirmed appointments can be completed');
  if (Date.now() < appt.startAt.getTime()) throw badRequest('The appointment has not started yet', 'too_early');
  const updated = await Appointment.findOneAndUpdate(
    { _id: appt._id, status: 'confirmed' },
    { $set: { status: 'completed' } },
    { returnDocument: 'after' }
  );
  if (!updated) throw conflict('The appointment changed, please refresh');
  const payment = await releaseForAppointment(updated);
  await audit(req, 'appointment.complete', 'Appointment', appt._id, { payoutBdt: payment?.payoutBdt });
  await notify(updated.patient, { type: 'completed', title: 'Consultation completed', body: 'How was your consultation? You can now rate your doctor.', link: '/dashboard' });
  res.json({ appointment: view(updated) });
});

router.get('/:id/payment', async (req, res) => {
  const { appt } = await loadForUser(req, req.params.id);
  const p = await Payment.findOne({ appointment: appt._id });
  res.json({ payment: p ? { status: p.status, amountBdt: p.amountBdt, gateway: p.gateway, paidAt: p.paidAt } : null });
});

module.exports = router;
module.exports.loadForUser = loadForUser;
module.exports.myDoctorProfileId = myDoctorProfileId;

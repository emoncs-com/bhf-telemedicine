const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const User = require('../models/User');
const DoctorProfile = require('../models/DoctorProfile');
const Hospital = require('../models/Hospital');
const Appointment = require('../models/Appointment');
const Payment = require('../models/Payment');
const AuditLog = require('../models/AuditLog');
const { validate } = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const { badRequest, notFound, conflict } = require('../utils/errors');
const { audit } = require('../utils/audit');
const { refundForAppointment } = require('../services/payments');
const { publicDoctor } = require('./doctors');
const { notify } = require('../services/notify');

const router = express.Router();
router.use(requireAuth, requireRole('admin'));

const idParam = (id) => {
  if (!mongoose.isValidObjectId(id)) throw notFound();
  return id;
};

router.get('/stats', async (_req, res) => {
  const [patients, doctors, pendingDoctors, hospitals, appointments, completed, revenue] = await Promise.all([
    User.countDocuments({ role: 'patient' }),
    DoctorProfile.countDocuments({ 'verification.status': 'approved' }),
    DoctorProfile.countDocuments({ 'verification.status': 'pending' }),
    Hospital.countDocuments({ status: 'active' }),
    Appointment.countDocuments({}),
    Appointment.countDocuments({ status: 'completed' }),
    Payment.aggregate([{ $match: { status: 'released' } }, { $group: { _id: null, commission: { $sum: '$commissionBdt' }, gross: { $sum: '$amountBdt' } } }]),
  ]);
  res.json({
    patients,
    doctors,
    pendingDoctors,
    hospitals,
    appointments,
    completed,
    grossBdt: revenue[0]?.gross || 0,
    commissionBdt: revenue[0]?.commission || 0,
  });
});

router.get('/doctors', validate(z.object({ status: z.enum(['pending', 'approved', 'rejected']).optional() }).strict(), 'query'), async (req, res) => {
  const filter = req.valid.query.status ? { 'verification.status': req.valid.query.status } : {};
  const list = await DoctorProfile.find(filter).populate('user', 'name email phone status').populate('hospital', 'name').sort({ createdAt: -1 });
  res.json({
    doctors: list.map((p) => ({ ...publicDoctor(p), email: p.user?.email, phone: p.user?.phone, verification: p.verification })),
  });
});

const reviewSchema = z.object({ decision: z.enum(['approve', 'reject']), note: z.string().trim().max(500).optional() }).strict();

router.post('/doctors/:id/review', validate(reviewSchema), async (req, res) => {
  const { decision, note } = req.valid.body;
  const p = await DoctorProfile.findById(idParam(req.params.id));
  if (!p) throw notFound('Doctor not found');
  p.verification = {
    status: decision === 'approve' ? 'approved' : 'rejected',
    reviewedBy: req.user.id,
    reviewedAt: new Date(),
    note,
  };
  await p.save();
  await audit(req, `doctor.${decision}`, 'DoctorProfile', p._id, { note });
  await notify(p.user, decision === 'approve'
    ? { type: 'approved', title: 'Your profile is approved', body: 'Patients can now find and book you on BHF.', link: '/dashboard', email: true }
    : { type: 'rejected', title: 'Your profile was not approved', body: note || 'Please contact BHF support.', link: '/dashboard', email: true });
  res.json({ ok: true, status: p.verification.status });
});

router.get('/users', validate(z.object({ role: z.enum(['patient', 'doctor', 'hospital_admin', 'admin']).optional() }).strict(), 'query'), async (req, res) => {
  const filter = req.valid.query.role ? { role: req.valid.query.role } : {};
  const users = await User.find(filter).sort({ createdAt: -1 }).limit(500);
  res.json({ users: users.map((u) => ({ ...u.toSafeJSON(), createdAt: u.createdAt })) });
});

router.post('/users/:id/status', validate(z.object({ status: z.enum(['active', 'suspended']) }).strict()), async (req, res) => {
  const id = idParam(req.params.id);
  if (id === req.user.id) throw badRequest('You cannot change your own status');
  const u = await User.findByIdAndUpdate(id, { $set: { status: req.valid.body.status, sessions: [] } }, { returnDocument: 'after' });
  if (!u) throw notFound('User not found');
  await audit(req, `user.${req.valid.body.status}`, 'User', u._id);
  res.json({ user: u.toSafeJSON() });
});

router.get('/payments', async (_req, res) => {
  const list = await Payment.find({}).sort({ createdAt: -1 }).limit(500).populate('patient', 'name');
  res.json({
    payments: list.map((p) => ({
      id: p._id.toString(),
      appointment: p.appointment.toString(),
      patient: p.patient?.name,
      amountBdt: p.amountBdt,
      gateway: p.gateway,
      status: p.status,
      commissionBdt: p.commissionBdt,
      payoutBdt: p.payoutBdt,
      createdAt: p.createdAt,
    })),
  });
});

router.post('/appointments/:id/refund', validate(z.object({ reason: z.string().trim().min(3).max(300), noShow: z.boolean().default(false) }).strict()), async (req, res) => {
  const appt = await Appointment.findById(idParam(req.params.id));
  if (!appt) throw notFound('Appointment not found');
  if (!['confirmed', 'completed'].includes(appt.status)) throw badRequest('Nothing to refund for this appointment');
  const payment = await refundForAppointment(appt);
  if (!payment) throw conflict('Payment is not held (already released or refunded)');
  appt.status = req.valid.body.noShow ? 'no_show' : 'cancelled';
  appt.cancelledBy = 'admin';
  appt.cancelledAt = new Date();
  await appt.save();
  if (req.valid.body.noShow) await DoctorProfile.updateOne({ _id: appt.doctor }, { $inc: { noShowCount: 1 } });
  await audit(req, 'payment.refund', 'Payment', payment._id, { reason: req.valid.body.reason });
  await notify(appt.patient, { type: 'refund', title: 'Payment refunded', body: `Your payment of ৳${payment.amountBdt} is being refunded. Reason: ${req.valid.body.reason}`, link: '/dashboard', email: true });
  res.json({ ok: true });
});

const hospitalSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    district: z.string().trim().max(40).optional(),
    address: z.string().trim().max(300).optional(),
    licenseNumber: z.string().trim().min(3).max(40),
    departments: z.array(z.string().trim().max(60)).max(30).optional(),
    commissionPercent: z.number().min(0).max(50).optional(),
    admin: z.object({ name: z.string().trim().min(2).max(80), email: z.email(), password: z.string().min(12).max(128) }).strict(),
  })
  .strict();

router.post('/hospitals', validate(hospitalSchema), async (req, res) => {
  const { admin, ...data } = req.valid.body;
  if (await User.exists({ email: admin.email })) throw conflict('That admin email is already used');
  const hospital = await Hospital.create({ ...data, status: 'active' });
  const user = await User.create({
    name: admin.name,
    email: admin.email,
    passwordHash: await bcrypt.hash(admin.password, 12),
    role: 'hospital_admin',
    hospital: hospital._id,
    consentAt: new Date(),
  });
  await audit(req, 'hospital.create', 'Hospital', hospital._id, { adminUser: user._id.toString() });
  res.status(201).json({ hospital: { id: hospital._id.toString(), name: hospital.name } });
});

router.get('/hospitals', async (_req, res) => {
  const list = await Hospital.find({}).sort({ name: 1 });
  res.json({ hospitals: list.map((h) => ({ id: h._id.toString(), name: h.name, district: h.district, status: h.status, commissionPercent: h.commissionPercent })) });
});

router.post('/hospitals/:id/doctors', validate(z.object({ doctorId: z.string().regex(/^[a-f0-9]{24}$/) }).strict()), async (req, res) => {
  const hospital = await Hospital.findById(idParam(req.params.id));
  if (!hospital) throw notFound('Hospital not found');
  const p = await DoctorProfile.findByIdAndUpdate(req.valid.body.doctorId, { $set: { hospital: hospital._id } }, { returnDocument: 'after' });
  if (!p) throw notFound('Doctor not found');
  await audit(req, 'hospital.assign_doctor', 'DoctorProfile', p._id, { hospital: hospital._id.toString() });
  res.json({ ok: true });
});

router.get('/audit', async (_req, res) => {
  const logs = await AuditLog.find({}).sort({ at: -1 }).limit(300).populate('actor', 'name');
  res.json({ logs: logs.map((l) => ({ at: l.at, actor: l.actor?.name, role: l.actorRole, action: l.action, target: l.targetType, targetId: l.targetId })) });
});

module.exports = router;

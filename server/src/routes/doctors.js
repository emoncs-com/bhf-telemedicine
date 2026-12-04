const express = require('express');
const mongoose = require('mongoose');
const { z } = require('zod');
const DoctorProfile = require('../models/DoctorProfile');
const Appointment = require('../models/Appointment');
const { validate } = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const { notFound } = require('../utils/errors');
const { slotsForDate, toMinutes } = require('../utils/slots');
const { escapeRegex } = require('../utils/text');

const router = express.Router();

// What patients may see about a doctor. No email, phone or internal fields.
function publicDoctor(p) {
  return {
    id: p._id.toString(),
    name: p.user?.name,
    specialty: p.specialty,
    degrees: p.degrees,
    experienceYears: p.experienceYears,
    bio: p.bio,
    district: p.district,
    languages: p.languages,
    feeBdt: p.feeBdt,
    slotMinutes: p.slotMinutes,
    bmdcNumber: p.bmdcNumber,
    verified: p.verification?.status === 'approved',
    hospital: p.hospital ? { id: p.hospital._id?.toString(), name: p.hospital.name } : null,
    rating: p.rating,
  };
}

const listQuery = z
  .object({
    specialty: z.string().trim().max(60).optional(),
    district: z.string().trim().max(40).optional(),
    q: z.string().trim().max(60).optional(),
  })
  .strict();

router.get('/', validate(listQuery, 'query'), async (req, res) => {
  const { specialty, district, q } = req.valid.query;
  const filter = { 'verification.status': 'approved' };
  if (specialty) filter.specialty = specialty;
  if (district) filter.district = district;
  let docs = await DoctorProfile.find(filter).populate('user', 'name status').populate('hospital', 'name').limit(100);
  docs = docs.filter((d) => d.user && d.user.status === 'active');
  if (q) {
    const re = new RegExp(escapeRegex(q), 'i');
    docs = docs.filter((d) => re.test(d.user.name) || re.test(d.specialty));
  }
  res.json({ doctors: docs.map(publicDoctor) });
});

const availabilitySchema = z
  .array(
    z
      .object({
        day: z.number().int().min(0).max(6),
        start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
        end: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
      })
      .strict()
      .refine((b) => toMinutes(b.end) > toMinutes(b.start), 'end must be after start')
  )
  .max(21);

const updateSchema = z
  .object({
    bio: z.string().max(1000).optional(),
    degrees: z.string().max(200).optional(),
    experienceYears: z.number().int().min(0).max(70).optional(),
    district: z.string().trim().max(40).optional(),
    languages: z.array(z.string().max(20)).max(5).optional(),
    feeBdt: z.number().int().min(100).max(20000).optional(),
    slotMinutes: z.union([z.literal(10), z.literal(15), z.literal(20), z.literal(30)]).optional(),
    availability: availabilitySchema.optional(),
  })
  .strict();

router.get('/me/profile', requireAuth, requireRole('doctor'), async (req, res) => {
  const p = await DoctorProfile.findOne({ user: req.user.id }).populate('user', 'name').populate('hospital', 'name');
  if (!p) throw notFound('Doctor profile not found');
  res.json({ profile: { ...publicDoctor(p), availability: p.availability, verification: p.verification } });
});

router.patch('/me/profile', requireAuth, requireRole('doctor'), validate(updateSchema), async (req, res) => {
  // BMDC number and specialty are not editable here: changing them needs a new admin review.
  const p = await DoctorProfile.findOneAndUpdate({ user: req.user.id }, { $set: req.valid.body }, { returnDocument: 'after', runValidators: true })
    .populate('user', 'name')
    .populate('hospital', 'name');
  if (!p) throw notFound('Doctor profile not found');
  res.json({ profile: { ...publicDoctor(p), availability: p.availability, verification: p.verification } });
});

async function findApproved(id) {
  if (!mongoose.isValidObjectId(id)) throw notFound('Doctor not found');
  const p = await DoctorProfile.findOne({ _id: id, 'verification.status': 'approved' })
    .populate('user', 'name status')
    .populate('hospital', 'name');
  if (!p || p.user?.status !== 'active') throw notFound('Doctor not found');
  return p;
}

router.get('/:id', async (req, res) => {
  const p = await findApproved(req.params.id);
  res.json({ doctor: publicDoctor(p) });
});

const slotsQuery = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).strict();

router.get('/:id/slots', validate(slotsQuery, 'query'), async (req, res) => {
  const p = await findApproved(req.params.id);
  const all = slotsForDate(p, req.valid.query.date);
  if (!all.length) return res.json({ slots: [] });
  const now = new Date();
  const taken = await Appointment.find({
    doctor: p._id,
    startAt: { $in: all },
    $or: [{ status: 'confirmed' }, { status: 'pending_payment', holdExpiresAt: { $gt: now } }],
  }).select('startAt');
  const takenSet = new Set(taken.map((a) => a.startAt.getTime()));
  const minStart = now.getTime() + 30 * 60000; // book at least 30 minutes ahead
  const slots = all.map((s) => ({
    startAt: s.toISOString(),
    available: s.getTime() >= minStart && !takenSet.has(s.getTime()),
  }));
  return res.json({ slots });
});

module.exports = router;
module.exports.publicDoctor = publicDoctor;

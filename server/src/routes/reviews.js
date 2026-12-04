const express = require('express');
const mongoose = require('mongoose');
const { z } = require('zod');
const Review = require('../models/Review');
const Appointment = require('../models/Appointment');
const DoctorProfile = require('../models/DoctorProfile');
const { validate } = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const { badRequest, notFound, conflict } = require('../utils/errors');
const { notify, doctorUserId } = require('../services/notify');

const router = express.Router();

async function refreshRating(doctorId) {
  const [agg] = await Review.aggregate([
    { $match: { doctor: new mongoose.Types.ObjectId(doctorId), hidden: false } },
    { $group: { _id: null, avg: { $avg: '$rating' }, n: { $sum: 1 } } },
  ]);
  await DoctorProfile.updateOne({ _id: doctorId }, { $set: { rating: { average: agg ? Math.round(agg.avg * 10) / 10 : 0, count: agg?.n || 0 } } });
}

// Public: shows first name and last initial only.
router.get('/doctor/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw notFound('Doctor not found');
  const list = await Review.find({ doctor: req.params.id, hidden: false }).sort({ createdAt: -1 }).limit(30).populate('patient', 'name');
  const short = (n = '') => {
    const [first, ...rest] = n.split(/\s+/);
    return rest.length ? `${first} ${rest.at(-1)[0]}.` : first;
  };
  res.json({ reviews: list.map((r) => ({ id: r._id.toString(), rating: r.rating, comment: r.comment, author: short(r.patient?.name), createdAt: r.createdAt })) });
});

const createSchema = z
  .object({
    appointmentId: z.string().regex(/^[a-f0-9]{24}$/),
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().max(500).optional(),
  })
  .strict();

// Only the patient of a completed consultation can review it, once.
router.post('/', requireAuth, requireRole('patient'), validate(createSchema), async (req, res) => {
  const { appointmentId, rating, comment } = req.valid.body;
  const appt = await Appointment.findOne({ _id: appointmentId, patient: req.user.id });
  if (!appt) throw notFound('Appointment not found');
  if (appt.status !== 'completed') throw badRequest('You can review a doctor after the consultation is completed');
  try {
    const r = await Review.create({ appointment: appt._id, doctor: appt.doctor, patient: req.user.id, rating, comment });
    await refreshRating(appt.doctor);
    await notify(await doctorUserId(appt.doctor), { type: 'review', title: `New ${rating}-star review`, body: comment?.slice(0, 140), link: '/dashboard' });
    res.status(201).json({ review: { id: r._id.toString(), rating, comment } });
  } catch (err) {
    if (err.code === 11000) throw conflict('You have already reviewed this consultation');
    throw err;
  }
});

router.get('/mine', requireAuth, requireRole('patient'), async (req, res) => {
  const list = await Review.find({ patient: req.user.id }).select('appointment rating');
  res.json({ reviews: list.map((r) => ({ appointment: r.appointment.toString(), rating: r.rating })) });
});

module.exports = router;
module.exports.refreshRating = refreshRating;

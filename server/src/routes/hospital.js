const express = require('express');
const Hospital = require('../models/Hospital');
const DoctorProfile = require('../models/DoctorProfile');
const Appointment = require('../models/Appointment');
const Payment = require('../models/Payment');
const { requireAuth, requireRole } = require('../middleware/auth');
const { notFound } = require('../utils/errors');
const { publicDoctor } = require('./doctors');

const router = express.Router();
router.use(requireAuth, requireRole('hospital_admin'));

// A hospital admin only ever sees data scoped to their own hospital.
router.get('/overview', async (req, res) => {
  const hospital = await Hospital.findById(req.user.hospital);
  if (!hospital) throw notFound('Hospital not found');
  const doctors = await DoctorProfile.find({ hospital: hospital._id }).populate('user', 'name').populate('hospital', 'name');
  const apptIds = await Appointment.find({ hospital: hospital._id }).distinct('_id');
  const [upcoming, completed, revenue] = await Promise.all([
    Appointment.countDocuments({ hospital: hospital._id, status: 'confirmed', startAt: { $gte: new Date() } }),
    Appointment.countDocuments({ hospital: hospital._id, status: 'completed' }),
    Payment.aggregate([
      { $match: { appointment: { $in: apptIds }, status: 'released' } },
      { $group: { _id: null, payout: { $sum: '$payoutBdt' } } },
    ]),
  ]);
  res.json({
    hospital: { id: hospital._id.toString(), name: hospital.name, district: hospital.district, commissionPercent: hospital.commissionPercent },
    doctors: doctors.map(publicDoctor),
    upcoming,
    completed,
    payoutBdt: revenue[0]?.payout || 0,
  });
});

module.exports = router;

const mongoose = require('mongoose');

// Weekly availability: day 0 (Sunday) .. 6, times as "HH:MM" in Asia/Dhaka.
const availabilitySchema = new mongoose.Schema(
  {
    day: { type: Number, min: 0, max: 6, required: true },
    start: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/, required: true },
    end: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/, required: true },
  },
  { _id: false }
);

const doctorProfileSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    bmdcNumber: { type: String, required: true, unique: true, trim: true },
    specialty: { type: String, required: true, trim: true, index: true },
    degrees: { type: String, trim: true, maxlength: 200 },
    experienceYears: { type: Number, min: 0, max: 70, default: 0 },
    bio: { type: String, maxlength: 1000 },
    district: { type: String, trim: true, index: true },
    languages: { type: [String], default: ['Bangla', 'English'] },
    feeBdt: { type: Number, min: 100, max: 20000, required: true },
    slotMinutes: { type: Number, enum: [10, 15, 20, 30], default: 15 },
    availability: { type: [availabilitySchema], default: [] },
    hospital: { type: mongoose.Schema.Types.ObjectId, ref: 'Hospital' },
    verification: {
      status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
      reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      reviewedAt: Date,
      note: { type: String, maxlength: 500 },
    },
    rating: { average: { type: Number, default: 0 }, count: { type: Number, default: 0 } },
    noShowCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('DoctorProfile', doctorProfileSchema);

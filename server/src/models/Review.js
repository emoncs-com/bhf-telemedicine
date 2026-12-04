const mongoose = require('mongoose');

// One review per completed appointment, written by the patient who booked it.
const reviewSchema = new mongoose.Schema(
  {
    appointment: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', required: true, unique: true },
    doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'DoctorProfile', required: true, index: true },
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    rating: { type: Number, min: 1, max: 5, required: true },
    comment: { type: String, maxlength: 500, trim: true },
    hidden: { type: Boolean, default: false }, // an admin can hide abusive reviews
  },
  { timestamps: true }
);

module.exports = mongoose.model('Review', reviewSchema);

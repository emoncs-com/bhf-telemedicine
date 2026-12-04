const mongoose = require('mongoose');

const STATUSES = ['pending_payment', 'confirmed', 'completed', 'cancelled', 'expired', 'no_show'];
// Statuses that occupy a slot. Only one such appointment may exist per doctor + start time.
const ACTIVE = ['pending_payment', 'confirmed'];

const appointmentSchema = new mongoose.Schema(
  {
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'DoctorProfile', required: true, index: true },
    hospital: { type: mongoose.Schema.Types.ObjectId, ref: 'Hospital' },
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true },
    status: { type: String, enum: STATUSES, default: 'pending_payment', index: true },
    // Price is copied from the doctor profile on the server; never taken from the client.
    feeBdt: { type: Number, required: true },
    holdExpiresAt: { type: Date },
    reason: { type: String, maxlength: 500 },
    // Who the consultation is for when a patient books for a family member (a snapshot, not a live link).
    forMember: {
      memberId: String,
      name: String,
      relation: String,
    },
    reminderSentAt: Date,
    // Unguessable video room id, only revealed to the two participants near the start time.
    roomId: { type: String, required: true, select: false },
    cancelledBy: { type: String, enum: ['patient', 'doctor', 'admin', 'system'] },
    cancelledAt: Date,
  },
  { timestamps: true }
);

appointmentSchema.index(
  { doctor: 1, startAt: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ACTIVE } } }
);

module.exports = mongoose.model('Appointment', appointmentSchema);
module.exports.ACTIVE = ACTIVE;

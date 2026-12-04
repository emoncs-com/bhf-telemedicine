const mongoose = require('mongoose');

const medicineSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, maxlength: 120 },
    dose: { type: String, maxlength: 60 },
    frequency: { type: String, maxlength: 60 },
    duration: { type: String, maxlength: 60 },
    note: { type: String, maxlength: 200 },
  },
  { _id: false }
);

const prescriptionSchema = new mongoose.Schema(
  {
    appointment: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', required: true, unique: true },
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'DoctorProfile', required: true },
    diagnosis: { type: String, maxlength: 500 },
    medicines: { type: [medicineSchema], default: [] },
    tests: { type: [String], default: [] },
    advice: { type: String, maxlength: 1000 },
    followUpDays: { type: Number, min: 0, max: 365 },
    // Short public code printed on the prescription so a pharmacy can check it is genuine.
    verifyCode: { type: String, required: true, unique: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Prescription', prescriptionSchema);

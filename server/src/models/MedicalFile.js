const mongoose = require('mongoose');

// Patient reports and images. The file body is encrypted with AES-256-GCM before it is stored.
const medicalFileSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    appointment: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', index: true },
    name: { type: String, required: true, maxlength: 120 },
    mime: { type: String, enum: ['application/pdf', 'image/png', 'image/jpeg'], required: true },
    size: { type: Number, required: true },
    iv: { type: Buffer, required: true, select: false },
    tag: { type: Buffer, required: true, select: false },
    data: { type: Buffer, required: true, select: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('MedicalFile', medicalFileSchema);

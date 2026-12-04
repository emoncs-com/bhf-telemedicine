const mongoose = require('mongoose');

const hospitalSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    district: { type: String, trim: true },
    address: { type: String, trim: true, maxlength: 300 },
    licenseNumber: { type: String, required: true, unique: true, trim: true },
    departments: { type: [String], default: [] },
    commissionPercent: { type: Number, min: 0, max: 50, default: 12 },
    status: { type: String, enum: ['pending', 'active', 'suspended'], default: 'pending' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Hospital', hospitalSchema);

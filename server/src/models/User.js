const mongoose = require('mongoose');

const ROLES = ['patient', 'doctor', 'hospital_admin', 'admin'];

const sessionSchema = new mongoose.Schema(
  {
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    createdAt: { type: Date, default: Date.now },
    userAgent: String,
  },
  { _id: true }
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, required: true, default: 'patient' },
    status: { type: String, enum: ['active', 'suspended'], default: 'active' },
    hospital: { type: mongoose.Schema.Types.ObjectId, ref: 'Hospital' },
    failedLogins: { type: Number, default: 0, select: false },
    lockedUntil: { type: Date, select: false },
    sessions: { type: [sessionSchema], select: false, default: [] },
    consentAt: { type: Date },
  },
  { timestamps: true }
);

userSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id.toString(),
    name: this.name,
    email: this.email,
    phone: this.phone,
    role: this.role,
    status: this.status,
    hospital: this.hospital ? this.hospital.toString() : null,
  };
};

module.exports = mongoose.model('User', userSchema);
module.exports.ROLES = ROLES;

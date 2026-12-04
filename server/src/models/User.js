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

// Family members a patient can book for (parents, children, spouse).
const familySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    relation: { type: String, enum: ['parent', 'child', 'spouse', 'sibling', 'other'], required: true },
    birthYear: { type: Number, min: 1900, max: 2100 },
    gender: { type: String, enum: ['female', 'male', 'other'] },
  },
  { _id: true }
);

// Single-use token for email links; only a hash is stored, so a database leak does not expose live links.
const tokenSchema = new mongoose.Schema({ tokenHash: String, expiresAt: Date }, { _id: false });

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
    emailVerifiedAt: { type: Date },
    emailVerify: { type: tokenSchema, select: false },
    passwordReset: { type: tokenSchema, select: false },
    family: { type: [familySchema], default: [] },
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
    emailVerified: Boolean(this.emailVerifiedAt),
  };
};

module.exports = mongoose.model('User', userSchema);
module.exports.ROLES = ROLES;

const mongoose = require('mongoose');

// Append-only record of sensitive actions: who did what to which record, and when.
const auditLogSchema = new mongoose.Schema({
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  actorRole: String,
  action: { type: String, required: true, index: true },
  targetType: String,
  targetId: String,
  meta: { type: Object },
  ip: String,
  at: { type: Date, default: Date.now, index: true },
});

module.exports = mongoose.model('AuditLog', auditLogSchema);

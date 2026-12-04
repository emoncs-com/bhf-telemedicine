const AuditLog = require('../models/AuditLog');

async function audit(req, action, targetType, targetId, meta) {
  try {
    await AuditLog.create({
      actor: req.user?.id,
      actorRole: req.user?.role,
      action,
      targetType,
      targetId: targetId ? String(targetId) : undefined,
      meta,
      ip: req.ip,
    });
  } catch (err) {
    // An audit failure must never be silent in production logs.
    console.error('audit log write failed', action, err.message);
  }
}

module.exports = { audit };

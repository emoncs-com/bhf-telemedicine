const express = require('express');
const mongoose = require('mongoose');
const multer = require('multer');
const config = require('../config');
const MedicalFile = require('../models/MedicalFile');
const Appointment = require('../models/Appointment');
const { requireAuth, requireRole } = require('../middleware/auth');
const { badRequest, notFound } = require('../utils/errors');
const { encrypt, decrypt, sniffMime } = require('../utils/fileCrypto');
const { audit } = require('../utils/audit');
const { loadForUser } = require('./appointments');

const router = express.Router();
router.use(requireAuth);

const MAX_FILES_PER_USER = 30;
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.maxUploadBytes, files: 1, fields: 5 } });

function uploadOne(req, res, next) {
  upload.single('file')(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') return next(badRequest('File is larger than 5 MB', 'file_too_large'));
    return next(badRequest('Upload failed', 'upload_error'));
  });
}

const view = (f) => ({ id: f._id.toString(), name: f.name, mime: f.mime, size: f.size, appointment: f.appointment?.toString() || null, createdAt: f.createdAt });

// Strip paths and odd characters from the original name before it is stored or sent back.
const cleanName = (n) => (n || 'file').replace(/[/\\]/g, '_').replace(/[^\p{L}\p{N} ._()-]/gu, '').slice(0, 120) || 'file';

router.post('/', requireRole('patient'), uploadOne, async (req, res) => {
  if (!req.file) throw badRequest('No file received');
  const mime = sniffMime(req.file.buffer);
  if (!mime) throw badRequest('Only PDF, PNG or JPEG files are allowed', 'bad_type');
  let appointment;
  if (req.body.appointmentId) {
    if (!/^[a-f0-9]{24}$/.test(req.body.appointmentId)) throw badRequest('Invalid appointment');
    const appt = await Appointment.findOne({ _id: req.body.appointmentId, patient: req.user.id });
    if (!appt) throw notFound('Appointment not found');
    appointment = appt._id;
  }
  if ((await MedicalFile.countDocuments({ owner: req.user.id })) >= MAX_FILES_PER_USER) throw badRequest('File limit reached. Delete old files first.');
  const enc = encrypt(req.file.buffer);
  const f = await MedicalFile.create({ owner: req.user.id, appointment, name: cleanName(req.file.originalname), mime, size: req.file.size, ...enc });
  await audit(req, 'file.upload', 'MedicalFile', f._id);
  res.status(201).json({ file: view(f) });
});

// A patient lists their own files; a doctor lists the files attached to one of their appointments.
router.get('/', async (req, res) => {
  const { appointmentId } = req.query;
  if (appointmentId) {
    if (typeof appointmentId !== 'string' || !/^[a-f0-9]{24}$/.test(appointmentId)) throw badRequest('Invalid appointment');
    const { appt, isPatient, isDoctor } = await loadForUser(req, appointmentId);
    if (!isPatient && !isDoctor) throw notFound('Appointment not found');
    const list = await MedicalFile.find({ appointment: appt._id }).sort({ createdAt: -1 });
    return res.json({ files: list.map(view) });
  }
  if (req.user.role !== 'patient') throw badRequest('appointmentId is required');
  const list = await MedicalFile.find({ owner: req.user.id }).sort({ createdAt: -1 });
  return res.json({ files: list.map(view) });
});

async function loadFile(req, id) {
  if (!mongoose.isValidObjectId(id)) throw notFound('File not found');
  const f = await MedicalFile.findById(id).select('+iv +tag +data');
  if (!f) throw notFound('File not found');
  if (f.owner.toString() === req.user.id) return f;
  if (req.user.role === 'doctor' && f.appointment) {
    const { isDoctor } = await loadForUser(req, f.appointment.toString()).catch(() => ({}));
    if (isDoctor) return f;
  }
  throw notFound('File not found');
}

router.get('/:id/download', async (req, res) => {
  const f = await loadFile(req, req.params.id);
  const body = decrypt(f);
  await audit(req, 'file.view', 'MedicalFile', f._id);
  res.set({
    'Content-Type': f.mime,
    'Content-Length': body.length,
    'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}`,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, no-store',
  });
  res.send(body);
});

router.delete('/:id', requireRole('patient'), async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw notFound('File not found');
  const r = await MedicalFile.deleteOne({ _id: req.params.id, owner: req.user.id });
  if (!r.deletedCount) throw notFound('File not found');
  await audit(req, 'file.delete', 'MedicalFile', req.params.id);
  res.json({ ok: true });
});

module.exports = router;

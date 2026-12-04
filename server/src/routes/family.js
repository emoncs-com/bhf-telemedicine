const express = require('express');
const mongoose = require('mongoose');
const { z } = require('zod');
const User = require('../models/User');
const { validate } = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const { badRequest, notFound } = require('../utils/errors');

const router = express.Router();
router.use(requireAuth, requireRole('patient'));

const MAX = 8;
const memberSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    relation: z.enum(['parent', 'child', 'spouse', 'sibling', 'other']),
    birthYear: z.number().int().min(1900).max(new Date().getFullYear()).optional(),
    gender: z.enum(['female', 'male', 'other']).optional(),
  })
  .strict();

const view = (m) => ({ id: m._id.toString(), name: m.name, relation: m.relation, birthYear: m.birthYear, gender: m.gender });

router.get('/', async (req, res) => {
  res.json({ members: req.user.doc.family.map(view) });
});

router.post('/', validate(memberSchema), async (req, res) => {
  const u = await User.findById(req.user.id);
  if (u.family.length >= MAX) throw badRequest(`You can add up to ${MAX} family members`);
  u.family.push(req.valid.body);
  await u.save();
  res.status(201).json({ member: view(u.family.at(-1)) });
});

router.patch('/:id', validate(memberSchema.partial()), async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw notFound('Family member not found');
  const u = await User.findById(req.user.id);
  const m = u.family.id(req.params.id);
  if (!m) throw notFound('Family member not found');
  Object.assign(m, req.valid.body);
  await u.save();
  res.json({ member: view(m) });
});

router.delete('/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw notFound('Family member not found');
  const r = await User.updateOne({ _id: req.user.id }, { $pull: { family: { _id: req.params.id } } });
  if (!r.modifiedCount) throw notFound('Family member not found');
  res.json({ ok: true });
});

module.exports = router;

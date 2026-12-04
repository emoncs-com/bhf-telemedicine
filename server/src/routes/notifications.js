const express = require('express');
const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const { requireAuth } = require('../middleware/auth');
const { notFound } = require('../utils/errors');

const router = express.Router();
router.use(requireAuth);

const view = (n) => ({ id: n._id.toString(), type: n.type, title: n.title, body: n.body, link: n.link, read: Boolean(n.readAt), createdAt: n.createdAt });

router.get('/', async (req, res) => {
  const list = await Notification.find({ user: req.user.id }).sort({ createdAt: -1 }).limit(50);
  const unread = await Notification.countDocuments({ user: req.user.id, readAt: null });
  res.json({ notifications: list.map(view), unread });
});

router.post('/read-all', async (req, res) => {
  await Notification.updateMany({ user: req.user.id, readAt: null }, { $set: { readAt: new Date() } });
  res.json({ ok: true });
});

router.post('/:id/read', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw notFound();
  // Scoped by user: nobody can mark another person's notifications.
  const n = await Notification.findOneAndUpdate({ _id: req.params.id, user: req.user.id }, { $set: { readAt: new Date() } }, { returnDocument: 'after' });
  if (!n) throw notFound();
  res.json({ notification: view(n) });
});

module.exports = router;

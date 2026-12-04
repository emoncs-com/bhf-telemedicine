const Notification = require('../models/Notification');
const User = require('../models/User');
const DoctorProfile = require('../models/DoctorProfile');
const { sendMail } = require('./mailer');

// Creates an in-app notification and, for important events, sends the same message by email.
async function notify(userId, { type, title, body, link, email = false }) {
  if (!userId) return;
  try {
    await Notification.create({ user: userId, type, title, body, link });
    if (email) {
      const u = await User.findById(userId).select('email name');
      if (u) await sendMail({ to: u.email, subject: `BHF: ${title}`, text: `Hello ${u.name},\n\n${body || title}\n\nBHF` });
    }
  } catch (err) {
    console.error('notify failed', type, err.message);
  }
}

async function doctorUserId(doctorProfileId) {
  const p = await DoctorProfile.findById(doctorProfileId).select('user');
  return p?.user;
}

module.exports = { notify, doctorUserId };

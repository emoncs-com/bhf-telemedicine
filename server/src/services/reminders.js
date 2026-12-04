const Appointment = require('../models/Appointment');
const { notify, doctorUserId } = require('./notify');
const { fmtWhen } = require('../utils/text');

// Every minute: remind both sides about confirmed consultations starting within the next hour.
// The conditional update makes sure each reminder goes out once, even with several servers running.
async function sendDueReminders(now = new Date()) {
  const soon = new Date(now.getTime() + 60 * 60000);
  const due = await Appointment.find({ status: 'confirmed', reminderSentAt: null, startAt: { $gt: now, $lte: soon } }).limit(100);
  let sent = 0;
  for (const a of due) {
    const claimed = await Appointment.findOneAndUpdate({ _id: a._id, reminderSentAt: null }, { $set: { reminderSentAt: now } });
    if (!claimed) continue;
    const when = fmtWhen(a.startAt);
    await notify(a.patient, { type: 'reminder', title: 'Consultation starts soon', body: `Your video consultation starts at ${when}. Join from your dashboard 10 minutes before.`, link: '/dashboard', email: true });
    await notify(await doctorUserId(a.doctor), { type: 'reminder', title: 'Consultation starts soon', body: `You have a consultation at ${when}.`, link: '/dashboard' });
    sent += 1;
  }
  return sent;
}

function startReminderLoop() {
  const tick = () => sendDueReminders().catch((err) => console.error('reminder loop', err.message));
  tick();
  return setInterval(tick, 60 * 1000);
}

module.exports = { sendDueReminders, startReminderLoop };

const nodemailer = require('nodemailer');
const config = require('../config');

// In tests, emails are kept in memory so tests can read the links inside them.
const outbox = [];
let transport = null;

function getTransport() {
  if (transport) return transport;
  if (config.smtpUrl) transport = nodemailer.createTransport(config.smtpUrl);
  return transport;
}

async function sendMail({ to, subject, text }) {
  if (config.env === 'test') {
    outbox.push({ to, subject, text });
    return;
  }
  const t = getTransport();
  if (!t) {
    // Development without SMTP: print instead of sending.
    console.log(`\n[mail] to=${to}\n[mail] subject=${subject}\n${text}\n`);
    return;
  }
  try {
    await t.sendMail({ from: config.mailFrom, to, subject, text });
  } catch (err) {
    // A failed email must not break the request that triggered it.
    console.error('mail send failed', subject, err.message);
  }
}

module.exports = { sendMail, outbox };

// Escape user text before using it in a regular expression (prevents ReDoS and regex injection).
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// "Fri, 4 Dec, 9:00 PM" in Bangladesh time, for messages and emails.
const fmtWhen = (d) =>
  new Date(d).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });

module.exports = { escapeRegex, fmtWhen };

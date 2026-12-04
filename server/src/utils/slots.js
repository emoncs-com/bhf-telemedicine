// Bangladesh has no daylight saving, so Asia/Dhaka is always UTC+06:00.
const DHAKA_OFFSET_MIN = 6 * 60;

const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

// "2026-12-10" + 600 (10:00 Dhaka) -> Date in UTC
function dhakaDateTime(dateStr, minutesOfDay) {
  const [y, mo, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1, d, 0, minutesOfDay - DHAKA_OFFSET_MIN));
}

function dhakaWeekday(dateStr) {
  const [y, mo, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
}

// All slot start times a doctor offers on a given Dhaka calendar date.
function slotsForDate(profile, dateStr) {
  const day = dhakaWeekday(dateStr);
  const out = [];
  for (const block of profile.availability || []) {
    if (block.day !== day) continue;
    const start = toMinutes(block.start);
    const end = toMinutes(block.end);
    for (let t = start; t + profile.slotMinutes <= end; t += profile.slotMinutes) {
      out.push(dhakaDateTime(dateStr, t));
    }
  }
  return out.sort((a, b) => a - b);
}

function isOfferedSlot(profile, startAt) {
  const shifted = new Date(startAt.getTime() + DHAKA_OFFSET_MIN * 60000);
  const dateStr = shifted.toISOString().slice(0, 10);
  return slotsForDate(profile, dateStr).some((s) => s.getTime() === startAt.getTime());
}

module.exports = { slotsForDate, isOfferedSlot, dhakaDateTime, toMinutes };

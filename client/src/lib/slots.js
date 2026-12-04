// Same rules as the server (server/src/utils/slots.js). Bangladesh is always UTC+06:00.
const OFFSET_MIN = 6 * 60

export const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

export function dhakaDateTime(dateStr, minutesOfDay) {
  const [y, mo, d] = dateStr.split('-').map(Number)
  return new Date(Date.UTC(y, mo - 1, d, 0, minutesOfDay - OFFSET_MIN))
}

export function dhakaWeekday(dateStr) {
  const [y, mo, d] = dateStr.split('-').map(Number)
  return new Date(Date.UTC(y, mo - 1, d)).getUTCDay()
}

export function dhakaDateStr(date) {
  return new Date(date.getTime() + OFFSET_MIN * 60000).toISOString().slice(0, 10)
}

export function slotsForDate(profile, dateStr) {
  const day = dhakaWeekday(dateStr)
  const out = []
  for (const block of profile.availability || []) {
    if (block.day !== day) continue
    const start = toMinutes(block.start)
    const end = toMinutes(block.end)
    for (let t = start; t + profile.slotMinutes <= end; t += profile.slotMinutes) out.push(dhakaDateTime(dateStr, t))
  }
  return out.sort((a, b) => a - b)
}

export function isOfferedSlot(profile, startAt) {
  return slotsForDate(profile, dhakaDateStr(startAt)).some((s) => s.getTime() === startAt.getTime())
}

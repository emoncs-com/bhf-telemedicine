const tz = 'Asia/Dhaka'

export const fmtDate = (d) =>
  new Date(d).toLocaleDateString('en-GB', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

export const fmtTime = (d) => new Date(d).toLocaleTimeString('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' })

export const fmtDateTime = (d) => `${fmtDate(d)}, ${fmtTime(d)}`

export const taka = (n) => `৳${Number(n || 0).toLocaleString('en-IN')}`

export const initials = (name = '') =>
  name
    .replace(/^Dr\.?\s+/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('')

export const STATUS_LABEL = {
  pending_payment: 'Awaiting payment',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
  expired: 'Expired',
  no_show: 'Doctor no-show',
}

export const STATUS_STYLE = {
  pending_payment: 'bg-amber-50 text-amber-800',
  confirmed: 'bg-brand-50 text-brand-800',
  completed: 'bg-slate-100 text-slate-700',
  cancelled: 'bg-red-50 text-red-700',
  expired: 'bg-slate-100 text-slate-500',
  no_show: 'bg-red-50 text-red-700',
}

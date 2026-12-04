const tz = 'Asia/Dhaka'
let locale = 'en'
export const setLocale = (l) => {
  locale = l
}
const loc = () => (locale === 'bn' ? 'bn-BD' : 'en-GB')

export const fmtDate = (d) => new Date(d).toLocaleDateString(loc(), { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

export const fmtTime = (d) =>
  new Date(d).toLocaleTimeString(locale === 'bn' ? 'bn-BD' : 'en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' })

export const fmtDateTime = (d) => `${fmtDate(d)}, ${fmtTime(d)}`

export const fmtDay = (d, opts) => new Date(d).toLocaleDateString(loc(), { timeZone: tz, ...opts })

export const num = (n) => Number(n || 0).toLocaleString(locale === 'bn' ? 'bn-BD' : 'en-IN')

export const taka = (n) => `৳${num(n)}`

export const ago = (d) => {
  const s = Math.max(1, Math.round((Date.now() - new Date(d).getTime()) / 1000))
  const rtf = new Intl.RelativeTimeFormat(locale === 'bn' ? 'bn' : 'en', { numeric: 'auto' })
  if (s < 60) return rtf.format(-s, 'second')
  if (s < 3600) return rtf.format(-Math.round(s / 60), 'minute')
  if (s < 86400) return rtf.format(-Math.round(s / 3600), 'hour')
  return rtf.format(-Math.round(s / 86400), 'day')
}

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

export const RELATION = { parent: 'Parent', child: 'Child', spouse: 'Spouse', sibling: 'Sibling', other: 'Other' }

import { useEffect, useState } from 'react'
import { initials, STATUS_LABEL, STATUS_STYLE } from '../lib/format'
import { useT } from '../lib/i18n'

const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }
const make = (d) =>
  function Icon({ className = 'h-5 w-5' }) {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...P}>
        {d}
      </svg>
    )
  }

export const Icon = {
  shield: make(<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3zm-3 9l2 2 4-4" />),
  video: make(<><rect x="3" y="6" width="13" height="12" rx="2" /><path d="M16 10l5-3v10l-5-3" /></>),
  calendar: make(<><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>),
  search: make(<><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></>),
  file: make(<><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></>),
  hospital: make(<><path d="M4 21V7l8-4 8 4v14" /><path d="M12 9v6M9 12h6M9 21v-3h6v3" /></>),
  lock: make(<><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 018 0v4" /></>),
  check: make(<path d="M5 12l5 5L20 7" />),
  star: make(<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />),
  wallet: make(<><rect x="3" y="6" width="18" height="14" rx="2" /><path d="M16 13h2M3 10h18" /></>),
  users: make(<><circle cx="9" cy="8" r="3.5" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 010 7M21 20c0-2.6-1.6-4.9-4-5.7" /></>),
  logout: make(<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" />),
  clock: make(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>),
  alert: make(<><path d="M12 3l10 18H2z" /><path d="M12 10v4M12 17.5v.5" /></>),
  menu: make(<path d="M4 7h16M4 12h16M4 17h16" />),
  x: make(<path d="M6 6l12 12M18 6L6 18" />),
  sun: make(<><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>),
  moon: make(<path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z" />),
  bell: make(<path d="M6 8a6 6 0 1112 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 004 0" />),
  upload: make(<path d="M12 16V4M7 9l5-5 5 5M4 16v3a2 2 0 002 2h12a2 2 0 002-2v-3" />),
  trash: make(<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />),
  mail: make(<><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></>),
  plus: make(<path d="M12 5v14M5 12h14" />),
  pin: make(<><path d="M12 21s7-6.2 7-11.5A7 7 0 005 9.5C5 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></>),
}

export function Avatar({ name, size = 'h-12 w-12', className = '' }) {
  const palette = ['bg-brand-100 text-brand-800', 'bg-sky-100 text-sky-800', 'bg-amber-100 text-amber-800', 'bg-rose-100 text-rose-800', 'bg-violet-100 text-violet-800']
  const idx = [...(name || '')].reduce((s, c) => s + c.charCodeAt(0), 0) % palette.length
  return <div className={`${size} ${palette[idx]} ${className} grid shrink-0 place-items-center rounded-full text-sm font-semibold`}>{initials(name)}</div>
}

export function StatusBadge({ status }) {
  const { t } = useT()
  return <span className={`badge ${STATUS_STYLE[status] || 'bg-slate-100'}`}>{t(STATUS_LABEL[status] || status)}</span>
}

export function Spinner({ label = 'Loading' }) {
  const { t } = useT()
  return (
    <div className="flex items-center justify-center gap-3 py-12 text-sm text-slate-500" role="status">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-brand-700" />
      {t(label)}
    </div>
  )
}

// Error messages from the API are in English; the Bangla dictionary translates the known ones.
export function ErrorNote({ error }) {
  const { t } = useT()
  if (!error) return null
  return (
    <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800" role="alert">
      <Icon.alert className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{t(error.message || String(error))}</span>
    </div>
  )
}

export function Stars({ value = 0, onChange, size = 'h-5 w-5', label }) {
  const { t } = useT()
  return (
    <div className="flex items-center gap-0.5" role={onChange ? 'radiogroup' : 'img'} aria-label={label || t('{n} out of 5 stars', { n: value })}>
      {[1, 2, 3, 4, 5].map((i) => {
        const on = i <= Math.round(value)
        const star = (
          <svg viewBox="0 0 24 24" className={`${size} ${on ? 'text-amber-400' : 'text-slate-300'}`} fill="currentColor" aria-hidden="true">
            <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />
          </svg>
        )
        return onChange ? (
          <button key={i} type="button" role="radio" aria-checked={i === value} aria-label={t('{n} stars', { n: i })} onClick={() => onChange(i)} className="transition hover:scale-110">
            {star}
          </button>
        ) : (
          <span key={i}>{star}</span>
        )
      })}
    </div>
  )
}

export function Modal({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4 backdrop-blur-sm" onClick={onClose} role="presentation">
      <div className="card animate-page w-full max-w-md p-6 shadow-xl" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-800" aria-label="Close">
            <Icon.x className="h-5 w-5" />
          </button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  )
}

export function Empty({ title, children }) {
  const { t } = useT()
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-surface px-6 py-10 text-center">
      <p className="font-medium text-slate-800">{t(title)}</p>
      {children && <div className="mt-1 text-sm text-slate-500">{children}</div>}
    </div>
  )
}

export function useAsync(fn, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true })
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let alive = true
    setState((s) => ({ ...s, loading: true }))
    fn()
      .then((data) => alive && setState({ data, error: null, loading: false }))
      .catch((error) => alive && setState({ data: null, error, loading: false }))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])
  return { ...state, reload: () => setTick((t) => t + 1) }
}

export function Stat({ label, value, icon: I }) {
  return (
    <div className="card p-5 transition-transform duration-300 hover:-translate-y-0.5" data-reveal>
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500">{label}</p>
        {I && <I className="h-5 w-5 text-brand-700" />}
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-tight">{value}</p>
    </div>
  )
}

import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import { Avatar, ErrorNote, Icon, Spinner, Stars, useAsync } from '../components/ui'
import { useAuth } from '../lib/auth'
import { fmtDay, fmtTime, num, RELATION, taka } from '../lib/format'
import { useT } from '../lib/i18n'
import { dhakaDateStr } from '../lib/slots'

function nextDays(n) {
  const out = []
  const now = new Date()
  for (let i = 0; i < n; i += 1) {
    const str = dhakaDateStr(new Date(now.getTime() + i * 24 * 3600e3))
    out.push({ str, at: `${str}T12:00:00+06:00` })
  }
  return out
}

function Reviews({ doctorId }) {
  const { t } = useT()
  const q = useAsync(() => api.listDoctorReviews(doctorId), [doctorId])
  const list = q.data?.reviews || []
  if (!list.length) return null
  return (
    <div className="card p-6" data-reveal>
      <h2 className="font-semibold">{t('Patient reviews')}</h2>
      <ul className="mt-4 divide-y divide-slate-100">
        {list.map((r) => (
          <li key={r.id} className="py-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium">{r.author}</span>
              <Stars value={r.rating} size="h-4 w-4" />
            </div>
            {r.comment && <p className="mt-1 text-sm text-slate-600">{r.comment}</p>}
            <p className="mt-1 text-xs text-slate-400">{fmtDay(r.createdAt, { day: 'numeric', month: 'short', year: 'numeric' })}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function DoctorDetail() {
  const { id } = useParams()
  const { user } = useAuth()
  const { t } = useT()
  const navigate = useNavigate()
  const days = useMemo(() => nextDays(7), [])
  const [date, setDate] = useState(days[0].str)
  const [slot, setSlot] = useState(null)
  const [reason, setReason] = useState('')
  const [forMemberId, setForMemberId] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)

  const doc = useAsync(() => api.getDoctor(id), [id])
  const slots = useAsync(() => api.getSlots(id, date), [id, date])
  const family = useAsync(() => (user?.role === 'patient' ? api.listFamily() : Promise.resolve({ members: [] })), [user?.id])

  if (doc.loading) return <Spinner />
  if (doc.error) return <div className="mx-auto max-w-3xl px-4 py-10"><ErrorNote error={doc.error} /></div>
  const d = doc.data.doctor
  const available = (slots.data?.slots || []).filter((s) => s.available)
  const members = family.data?.members || []

  async function book() {
    setErr(null)
    if (!user) return navigate('/login', { state: { from: `/doctors/${id}` } })
    setBusy(true)
    try {
      const r = await api.book({ doctorId: d.id, startAt: slot, reason: reason.trim() || undefined, forMemberId: forMemberId || undefined })
      navigate(`/pay/${r.appointment.id}`)
    } catch (e) {
      setErr(e)
      slots.reload()
      setSlot(null)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 lg:grid-cols-5">
      <div className="space-y-6 lg:col-span-3">
        <Link to="/doctors" className="text-sm text-slate-500 hover:text-slate-800">← {t('All doctors')}</Link>
        <div className="card p-6">
          <div className="flex flex-col gap-5 sm:flex-row">
            <Avatar name={d.name} size="h-20 w-20" className="text-xl" />
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">{d.name}</h1>
              <p className="text-brand-700">{t(d.specialty)}</p>
              <p className="mt-1 text-sm text-slate-600">{d.degrees}</p>
              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                <span className="badge bg-brand-50 text-brand-800"><Icon.shield className="h-3.5 w-3.5" /> BMDC {d.bmdcNumber}</span>
                <span className="badge bg-slate-100 text-slate-700">{t('{n} yrs experience', { n: num(d.experienceYears) })}</span>
                {d.rating?.count > 0 && (
                  <span className="badge bg-amber-50 text-amber-800">
                    <Icon.star className="h-3.5 w-3.5" /> {num(d.rating.average.toFixed(1))} · {t('{n} reviews', { n: num(d.rating.count) })}
                  </span>
                )}
              </div>
            </div>
          </div>
          {d.bio && <p className="mt-6 text-slate-700">{d.bio}</p>}
          <dl className="mt-6 grid gap-4 border-t border-slate-100 pt-6 text-sm sm:grid-cols-3">
            <div><dt className="text-slate-500">{t('Hospital')}</dt><dd className="font-medium">{d.hospital?.name || t('Independent practice')}</dd></div>
            <div><dt className="text-slate-500">{t('District')}</dt><dd className="font-medium">{t(d.district)}</dd></div>
            <div><dt className="text-slate-500">{t('Languages')}</dt><dd className="font-medium">{d.languages?.map((l) => t(l)).join(', ')}</dd></div>
          </dl>
        </div>
        <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <Icon.alert className="mt-0.5 h-5 w-5 shrink-0" />
          <p>{t('Online consultations are not for emergencies. For chest pain, breathing trouble, heavy bleeding or loss of consciousness, call 999 or go to the nearest hospital now.')}</p>
        </div>
        <Reviews doctorId={d.id} />
      </div>

      <div className="lg:col-span-2">
        <div className="card sticky top-24 p-6">
          <div className="flex items-baseline justify-between">
            <h2 className="font-semibold">{t('Book a video consultation')}</h2>
            <p className="text-lg font-semibold">{taka(d.feeBdt)}</p>
          </div>
          <p className="mt-1 text-xs text-slate-500">{t('{n}-minute slots · times in Bangladesh time', { n: num(d.slotMinutes) })}</p>
          <div className="mt-5 flex gap-2 overflow-x-auto pb-1">
            {days.map((x) => (
              <button
                key={x.str}
                onClick={() => {
                  setDate(x.str)
                  setSlot(null)
                }}
                className={`min-w-16 rounded-lg border px-3 py-2 text-center text-sm transition ${date === x.str ? 'border-brand-700 bg-brand-50 text-brand-800' : 'border-slate-200 hover:border-slate-300'}`}
              >
                <span className="block text-xs text-slate-500">{fmtDay(x.at, { weekday: 'short' })}</span>
                <span className="font-medium">{fmtDay(x.at, { day: 'numeric', month: 'short' })}</span>
              </button>
            ))}
          </div>
          <div className="mt-4 max-h-56 overflow-y-auto">
            {slots.loading ? (
              <Spinner label="Loading slots" />
            ) : available.length ? (
              <div className="grid grid-cols-3 gap-2">
                {available.map((s) => (
                  <button
                    key={s.startAt}
                    onClick={() => setSlot(s.startAt)}
                    className={`rounded-lg border px-2 py-2 text-sm transition ${slot === s.startAt ? 'border-[#0f766e] bg-[#0f766e] text-white' : 'border-slate-200 hover:border-brand-300'}`}
                  >
                    {fmtTime(s.startAt)}
                  </button>
                ))}
              </div>
            ) : (
              <p className="py-6 text-center text-sm text-slate-500">{t('No free slots on this day. Try another date.')}</p>
            )}
          </div>
          {user?.role === 'patient' && (
            <>
              <label className="label mt-5" htmlFor="who">{t('Who is this consultation for?')}</label>
              <select id="who" className="input" value={forMemberId} onChange={(e) => setForMemberId(e.target.value)}>
                <option value="">{t('Myself')}</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>{m.name} ({t(RELATION[m.relation])})</option>
                ))}
              </select>
              {!members.length && <p className="mt-1 text-xs text-slate-500">{t('Add family members from your dashboard to book for them.')}</p>}
            </>
          )}
          <label className="label mt-5" htmlFor="reason">{t('Reason for visit (optional)')}</label>
          <textarea id="reason" className="input" rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('e.g. fever for 3 days')} />
          <div className="mt-4"><ErrorNote error={err} /></div>
          {err?.code === 'email_unverified' && (
            <Link to="/dashboard" className="mt-2 block text-sm font-medium text-brand-700">{t('Verify your email from the dashboard →')}</Link>
          )}
          {user && user.role !== 'patient' ? (
            <p className="mt-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">{t('Sign in with a patient account to book. (Demo: use the Patient demo login.)')}</p>
          ) : (
            <button className="btn-primary mt-4 w-full" disabled={!slot || busy} onClick={book}>
              {busy ? t('Reserving…') : user ? t('Reserve slot and pay') : t('Sign in to book')}
            </button>
          )}
          <p className="mt-3 text-center text-xs text-slate-500">{t('The slot is held for 10 minutes while you pay.')}</p>
        </div>
      </div>
    </div>
  )
}

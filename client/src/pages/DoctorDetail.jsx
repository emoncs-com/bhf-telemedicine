import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import { Avatar, ErrorNote, Icon, Spinner, useAsync } from '../components/ui'
import { useAuth } from '../lib/auth'
import { fmtTime, taka } from '../lib/format'
import { dhakaDateStr } from '../lib/slots'

function nextDays(n) {
  const out = []
  const now = new Date()
  for (let i = 0; i < n; i += 1) {
    const d = new Date(now.getTime() + i * 24 * 3600e3)
    const str = dhakaDateStr(d)
    out.push({
      str,
      day: new Date(`${str}T12:00:00+06:00`).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'Asia/Dhaka' }),
      date: new Date(`${str}T12:00:00+06:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Dhaka' }),
    })
  }
  return out
}

export default function DoctorDetail() {
  const { id } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const days = useMemo(() => nextDays(7), [])
  const [date, setDate] = useState(days[0].str)
  const [slot, setSlot] = useState(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)

  const doc = useAsync(() => api.getDoctor(id), [id])
  const slots = useAsync(() => api.getSlots(id, date), [id, date])

  if (doc.loading) return <Spinner />
  if (doc.error) return <div className="mx-auto max-w-3xl px-4 py-10"><ErrorNote error={doc.error} /></div>
  const d = doc.data.doctor
  const available = (slots.data?.slots || []).filter((s) => s.available)

  async function book() {
    setErr(null)
    if (!user) return navigate('/login', { state: { from: `/doctors/${id}` } })
    setBusy(true)
    try {
      const r = await api.book({ doctorId: d.id, startAt: slot, reason: reason.trim() || undefined })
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
        <Link to="/doctors" className="text-sm text-slate-500 hover:text-slate-800">← All doctors</Link>
        <div className="card p-6">
          <div className="flex flex-col gap-5 sm:flex-row">
            <Avatar name={d.name} size="h-20 w-20" className="text-xl" />
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">{d.name}</h1>
              <p className="text-brand-700">{d.specialty}</p>
              <p className="mt-1 text-sm text-slate-600">{d.degrees}</p>
              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                <span className="badge bg-brand-50 text-brand-800"><Icon.shield className="h-3.5 w-3.5" /> BMDC {d.bmdcNumber}</span>
                <span className="badge bg-slate-100 text-slate-700">{d.experienceYears} yrs experience</span>
                {d.rating?.count > 0 && (
                  <span className="badge bg-amber-50 text-amber-800"><Icon.star className="h-3.5 w-3.5" /> {d.rating.average.toFixed(1)} · {d.rating.count} reviews</span>
                )}
              </div>
            </div>
          </div>
          {d.bio && <p className="mt-6 text-slate-700">{d.bio}</p>}
          <dl className="mt-6 grid gap-4 border-t border-slate-100 pt-6 text-sm sm:grid-cols-3">
            <div><dt className="text-slate-500">Hospital</dt><dd className="font-medium">{d.hospital?.name || 'Independent practice'}</dd></div>
            <div><dt className="text-slate-500">District</dt><dd className="font-medium">{d.district}</dd></div>
            <div><dt className="text-slate-500">Languages</dt><dd className="font-medium">{d.languages?.join(', ')}</dd></div>
          </dl>
        </div>
        <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <Icon.alert className="mt-0.5 h-5 w-5 shrink-0" />
          <p>Online consultations are not for emergencies. For chest pain, breathing trouble, heavy bleeding or loss of consciousness, call <strong>999</strong> or go to the nearest hospital now.</p>
        </div>
      </div>

      <div className="lg:col-span-2">
        <div className="card sticky top-24 p-6">
          <div className="flex items-baseline justify-between">
            <h2 className="font-semibold">Book a video consultation</h2>
            <p className="text-lg font-semibold">{taka(d.feeBdt)}</p>
          </div>
          <p className="mt-1 text-xs text-slate-500">{d.slotMinutes}-minute slots · times in Bangladesh time</p>
          <div className="mt-5 flex gap-2 overflow-x-auto pb-1">
            {days.map((x) => (
              <button
                key={x.str}
                onClick={() => {
                  setDate(x.str)
                  setSlot(null)
                }}
                className={`min-w-16 rounded-lg border px-3 py-2 text-center text-sm ${date === x.str ? 'border-brand-700 bg-brand-50 text-brand-800' : 'border-slate-200 hover:border-slate-300'}`}
              >
                <span className="block text-xs text-slate-500">{x.day}</span>
                <span className="font-medium">{x.date}</span>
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
                    className={`rounded-lg border px-2 py-2 text-sm ${slot === s.startAt ? 'border-[#0f766e] bg-[#0f766e] text-white' : 'border-slate-200 hover:border-brand-300'}`}
                  >
                    {fmtTime(s.startAt)}
                  </button>
                ))}
              </div>
            ) : (
              <p className="py-6 text-center text-sm text-slate-500">No free slots on this day. Try another date.</p>
            )}
          </div>
          <label className="label mt-5" htmlFor="reason">Reason for visit (optional)</label>
          <textarea id="reason" className="input" rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. fever for 3 days" />
          <div className="mt-4"><ErrorNote error={err} /></div>
          {user && user.role !== 'patient' ? (
            <p className="mt-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">Sign in with a patient account to book. (Demo: use the Patient demo login.)</p>
          ) : (
            <button className="btn-primary mt-4 w-full" disabled={!slot || busy} onClick={book}>
              {busy ? 'Reserving…' : user ? 'Reserve slot and pay' : 'Sign in to book'}
            </button>
          )}
          <p className="mt-3 text-center text-xs text-slate-500">The slot is held for 10 minutes while you pay.</p>
        </div>
      </div>
    </div>
  )
}

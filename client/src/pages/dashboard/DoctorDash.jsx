import { useEffect, useState } from 'react'
import { api } from '../../api'
import AppointmentList, { splitAppointments } from '../../components/AppointmentList'
import { ErrorNote, Icon, Spinner, Stat, useAsync } from '../../components/ui'
import { useAuth } from '../../lib/auth'
import { num, taka } from '../../lib/format'
import { useT } from '../../lib/i18n'
import { PrescriptionList } from './PatientDash'
import { DashShell } from './Shell'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function ScheduleEditor({ profile, onSaved }) {
  const { t } = useT()
  const toRows = (av) => DAYS.map((_, day) => {
    const b = av.find((x) => x.day === day)
    return { day, on: Boolean(b), start: b?.start || '17:00', end: b?.end || '21:00' }
  })
  const [rows, setRows] = useState(() => toRows(profile.availability || []))
  const [fee, setFee] = useState(profile.feeBdt)
  const [slotMinutes, setSlotMinutes] = useState(profile.slotMinutes)
  const [bio, setBio] = useState(profile.bio || '')
  const [msg, setMsg] = useState(null)
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setRows(toRows(profile.availability || []))
  }, [profile])

  async function save() {
    setErr(null)
    setMsg(null)
    const bad = rows.find((r) => r.on && r.end <= r.start)
    if (bad) return setErr({ message: t('{day}: end time must be after start time', { day: t(DAYS[bad.day]) }) })
    setBusy(true)
    try {
      await api.updateMyDoctorProfile({
        feeBdt: Number(fee),
        slotMinutes: Number(slotMinutes),
        bio,
        availability: rows.filter((r) => r.on).map(({ day, start, end }) => ({ day, start, end })),
      })
      setMsg(t('Schedule saved.'))
      onSaved?.()
    } catch (e) {
      setErr(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="card p-5 lg:col-span-2">
        <h2 className="font-semibold">{t('Weekly hours')}</h2>
        <p className="text-sm text-slate-500">{t('Bangladesh time. Patients can book any free slot inside these hours.')}</p>
        <div className="mt-4 divide-y divide-slate-100">
          {rows.map((r, i) => (
            <div key={r.day} className="flex flex-wrap items-center gap-3 py-3">
              <label className="flex w-36 items-center gap-2 text-sm font-medium">
                <input type="checkbox" className="accent-brand-700" checked={r.on} onChange={(e) => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x)))} />
                {t(DAYS[r.day])}
              </label>
              {r.on ? (
                <div className="flex items-center gap-2 text-sm">
                  <input type="time" className="input w-32" value={r.start} onChange={(e) => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)))} />
                  <span>{t('to')}</span>
                  <input type="time" className="input w-32" value={r.end} onChange={(e) => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)))} />
                </div>
              ) : (
                <span className="text-sm text-slate-400">{t('Unavailable')}</span>
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="card space-y-4 p-5">
        <h2 className="font-semibold">{t('Consultation')}</h2>
        <div>
          <label className="label" htmlFor="fee">{t('Fee (৳)')}</label>
          <input id="fee" type="number" min={100} max={20000} className="input" value={fee} onChange={(e) => setFee(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="slot">{t('Slot length')}</label>
          <select id="slot" className="input" value={slotMinutes} onChange={(e) => setSlotMinutes(e.target.value)}>
            {[10, 15, 20, 30].map((m) => <option key={m} value={m}>{t('{n} minutes', { n: num(m) })}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="bio">{t('About you')}</label>
          <textarea id="bio" rows={4} maxLength={1000} className="input" value={bio} onChange={(e) => setBio(e.target.value)} />
        </div>
        <ErrorNote error={err} />
        {msg && <p className="text-sm text-brand-700">{msg}</p>}
        <button className="btn-primary w-full" disabled={busy} onClick={save}>{busy ? t('Saving…') : t('Save changes')}</button>
      </div>
    </div>
  )
}

export default function DoctorDash() {
  const { user } = useAuth()
  const { t } = useT()
  const [tab, setTab] = useState('upcoming')
  const prof = useAsync(() => api.getMyDoctorProfile(), [])
  const appts = useAsync(() => api.listAppointments(), [])
  const rx = useAsync(() => api.listPrescriptions(), [])
  const all = appts.data?.appointments || []
  const { upcoming, past } = splitAppointments(all)
  const p = prof.data?.profile
  const status = p?.verification?.status

  if (prof.loading && !p) return <Spinner />

  return (
    <DashShell
      title={user.name}
      subtitle={p ? `${t(p.specialty)} · BMDC ${p.bmdcNumber}` : ''}
      tabs={[
        ['upcoming', t('Upcoming ({n})', { n: num(upcoming.length) })],
        ['past', t('Past')],
        ['schedule', t('Schedule & fee')],
        ['rx', t('Prescriptions')],
      ]}
      tab={tab}
      setTab={setTab}
    >
      {status === 'pending' && (
        <div className="mb-6 flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <Icon.clock className="mt-0.5 h-5 w-5 shrink-0" />
          <p>{t('Your BMDC registration is being checked. Patients cannot see your profile until it is approved. You can set up your schedule now. (Demo: sign in as Admin to approve yourself.)')}</p>
        </div>
      )}
      {status === 'rejected' && (
        <div className="mb-6"><ErrorNote error={{ message: `${t('Your profile was not approved.')} ${p.verification.note || t('Please contact support.')}` }} /></div>
      )}
      <ErrorNote error={appts.error || prof.error} />
      {tab !== 'schedule' && (
        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <Stat label={t('Upcoming')} value={num(upcoming.filter((a) => a.status === 'confirmed').length)} icon={Icon.calendar} />
          <Stat label={t('Completed')} value={num(all.filter((a) => a.status === 'completed').length)} icon={Icon.check} />
          <Stat label={t('Your fee')} value={taka(p?.feeBdt)} icon={Icon.wallet} />
        </div>
      )}
      {tab === 'upcoming' && <AppointmentList items={upcoming} role="doctor" onChange={appts.reload} emptyTitle="No upcoming consultations" />}
      {tab === 'past' && <AppointmentList items={past} role="doctor" onChange={appts.reload} />}
      {tab === 'schedule' && p && <ScheduleEditor profile={p} onSaved={prof.reload} />}
      {tab === 'rx' && <PrescriptionList items={rx.data?.prescriptions || []} role="doctor" />}
    </DashShell>
  )
}

import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api'
import AppointmentList, { splitAppointments } from '../../components/AppointmentList'
import Files from '../../components/Files'
import { Avatar, Empty, ErrorNote, Icon, Spinner, useAsync } from '../../components/ui'
import { useAuth } from '../../lib/auth'
import { fmtDate, num, RELATION } from '../../lib/format'
import { useT } from '../../lib/i18n'
import { DashShell } from './Shell'

export function PrescriptionList({ items, role }) {
  const { t } = useT()
  if (!items.length) return <Empty title="No prescriptions yet">{t('They appear here after a consultation.')}</Empty>
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {items.map((p) => (
        <Link key={p.id} to={`/prescriptions/${p.id}`} className="card flex items-start gap-4 p-4 transition hover:-translate-y-0.5 hover:shadow-md" data-reveal>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700"><Icon.file /></span>
          <div className="min-w-0">
            <p className="font-semibold">{p.diagnosis || t('Prescription')}</p>
            <p className="text-sm text-slate-600">{role === 'patient' ? p.doctor?.name : p.patient?.name} · {fmtDate(p.createdAt)}</p>
            <p className="mt-1 text-xs text-slate-500">{t('{n} medicines · code {code}', { n: num(p.medicines.length), code: p.verifyCode })}</p>
          </div>
        </Link>
      ))}
    </div>
  )
}

function Family() {
  const { t } = useT()
  const q = useAsync(() => api.listFamily(), [])
  const [f, setF] = useState({ name: '', relation: 'parent', birthYear: '', gender: '' })
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const members = q.data?.members || []
  const year = new Date().getFullYear()

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <div className="space-y-3 lg:col-span-3">
        <p className="text-sm text-slate-600">{t('Book consultations for your parents, children or spouse from your own account. Each appointment shows who it is for.')}</p>
        {q.loading && !q.data ? (
          <Spinner />
        ) : !members.length ? (
          <Empty title="No family members yet" />
        ) : (
          <ul className="card divide-y divide-slate-100">
            {members.map((m) => (
              <li key={m.id} className="flex items-center gap-3 p-4" data-reveal>
                <Avatar name={m.name} size="h-10 w-10" />
                <div className="flex-1">
                  <p className="font-medium">{m.name}</p>
                  <p className="text-sm text-slate-500">
                    {t(RELATION[m.relation])}
                    {m.birthYear ? ` · ${t('{n} years', { n: num(year - m.birthYear) })}` : ''}
                    {m.gender ? ` · ${t(m.gender === 'female' ? 'Female' : m.gender === 'male' ? 'Male' : 'Other')}` : ''}
                  </p>
                </div>
                <button
                  className="text-slate-400 hover:text-red-600"
                  aria-label={t('Remove')}
                  onClick={async () => {
                    if (!window.confirm(t('Remove {name}?', { name: m.name }))) return
                    await api.removeFamily(m.id).catch(setErr)
                    q.reload()
                  }}
                >
                  <Icon.trash className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <form
        className="card space-y-4 p-5 lg:col-span-2"
        onSubmit={async (e) => {
          e.preventDefault()
          setErr(null)
          setBusy(true)
          try {
            await api.addFamily({ name: f.name.trim(), relation: f.relation, birthYear: f.birthYear ? Number(f.birthYear) : undefined, gender: f.gender || undefined })
            setF({ name: '', relation: 'parent', birthYear: '', gender: '' })
            q.reload()
          } catch (ex) {
            setErr(ex)
          } finally {
            setBusy(false)
          }
        }}
      >
        <h2 className="font-semibold">{t('Add a family member')}</h2>
        <div>
          <label className="label" htmlFor="fm-name">{t('Full name')}</label>
          <input id="fm-name" required minLength={2} maxLength={80} className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="fm-rel">{t('Relation')}</label>
            <select id="fm-rel" className="input" value={f.relation} onChange={(e) => setF({ ...f, relation: e.target.value })}>
              {Object.entries(RELATION).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="fm-year">{t('Birth year')}</label>
            <input id="fm-year" type="number" min={1900} max={year} className="input" value={f.birthYear} onChange={(e) => setF({ ...f, birthYear: e.target.value })} />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="fm-g">{t('Gender')}</label>
          <select id="fm-g" className="input" value={f.gender} onChange={(e) => setF({ ...f, gender: e.target.value })}>
            <option value="">{t('Prefer not to say')}</option>
            <option value="female">{t('Female')}</option>
            <option value="male">{t('Male')}</option>
            <option value="other">{t('Other')}</option>
          </select>
        </div>
        <ErrorNote error={err} />
        <button className="btn-primary w-full" disabled={busy}><Icon.plus className="h-4 w-4" /> {t('Add member')}</button>
      </form>
    </div>
  )
}

export default function PatientDash() {
  const { user } = useAuth()
  const { t } = useT()
  const [tab, setTab] = useState('upcoming')
  const appts = useAsync(() => api.listAppointments(), [])
  const rx = useAsync(() => api.listPrescriptions(), [])
  const reviews = useAsync(() => api.myReviews(), [tab])
  const { upcoming, past } = splitAppointments(appts.data?.appointments || [])
  const reviewed = new Set((reviews.data?.reviews || []).map((r) => r.appointment))

  return (
    <DashShell
      title={t('Hello, {name}', { name: user.name.split(' ')[0] })}
      subtitle={t('Your consultations and prescriptions in one place.')}
      actions={<Link to="/doctors" className="btn-primary"><Icon.search className="h-4 w-4" /> {t('Book a doctor')}</Link>}
      tabs={[
        ['upcoming', t('Upcoming ({n})', { n: num(upcoming.length) })],
        ['past', t('Past')],
        ['rx', t('Prescriptions')],
        ['reports', t('Reports')],
        ['family', t('Family')],
      ]}
      tab={tab}
      setTab={setTab}
    >
      <ErrorNote error={appts.error || rx.error} />
      {appts.loading && !appts.data ? (
        <Spinner />
      ) : tab === 'upcoming' ? (
        <AppointmentList items={upcoming} role="patient" onChange={appts.reload} emptyTitle="No upcoming appointments" emptyText={<Link to="/doctors" className="text-brand-700">{t('Find a doctor →')}</Link>} />
      ) : tab === 'past' ? (
        <AppointmentList
          items={past}
          role="patient"
          reviewed={reviewed}
          onChange={() => {
            appts.reload()
            reviews.reload()
          }}
          emptyTitle="No past appointments"
        />
      ) : tab === 'rx' ? (
        <PrescriptionList items={rx.data?.prescriptions || []} role="patient" />
      ) : tab === 'reports' ? (
        <Files canUpload canDelete emptyText={t('Upload old prescriptions, test results or X-ray images so your doctor can see them.')} />
      ) : (
        <Family />
      )}
    </DashShell>
  )
}

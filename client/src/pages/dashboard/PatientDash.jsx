import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api'
import AppointmentList, { splitAppointments } from '../../components/AppointmentList'
import { Empty, ErrorNote, Icon, Spinner, useAsync } from '../../components/ui'
import { useAuth } from '../../lib/auth'
import { fmtDate } from '../../lib/format'
import { DashShell } from './Shell'

export function PrescriptionList({ items, role }) {
  if (!items.length) return <Empty title="No prescriptions yet">They appear here after a consultation.</Empty>
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {items.map((p) => (
        <Link key={p.id} to={`/prescriptions/${p.id}`} className="card flex items-start gap-4 p-4 hover:shadow-md">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700"><Icon.file /></span>
          <div className="min-w-0">
            <p className="font-semibold">{p.diagnosis || 'Prescription'}</p>
            <p className="text-sm text-slate-600">{role === 'patient' ? p.doctor?.name : p.patient?.name} · {fmtDate(p.createdAt)}</p>
            <p className="mt-1 text-xs text-slate-500">{p.medicines.length} medicines · code {p.verifyCode}</p>
          </div>
        </Link>
      ))}
    </div>
  )
}

export default function PatientDash() {
  const { user } = useAuth()
  const [tab, setTab] = useState('upcoming')
  const appts = useAsync(() => api.listAppointments(), [])
  const rx = useAsync(() => api.listPrescriptions(), [])
  const { upcoming, past } = splitAppointments(appts.data?.appointments || [])

  return (
    <DashShell
      title={`Hello, ${user.name.split(' ')[0]}`}
      subtitle="Your consultations and prescriptions in one place."
      actions={<Link to="/doctors" className="btn-primary"><Icon.search className="h-4 w-4" /> Book a doctor</Link>}
      tabs={[
        ['upcoming', `Upcoming (${upcoming.length})`],
        ['past', 'Past'],
        ['rx', 'Prescriptions'],
      ]}
      tab={tab}
      setTab={setTab}
    >
      <ErrorNote error={appts.error || rx.error} />
      {appts.loading && !appts.data ? (
        <Spinner />
      ) : tab === 'upcoming' ? (
        <AppointmentList items={upcoming} role="patient" onChange={appts.reload} emptyTitle="No upcoming appointments" emptyText={<Link to="/doctors" className="text-brand-700">Find a doctor →</Link>} />
      ) : tab === 'past' ? (
        <AppointmentList items={past} role="patient" onChange={appts.reload} emptyTitle="No past appointments" />
      ) : (
        <PrescriptionList items={rx.data?.prescriptions || []} role="patient" />
      )}
    </DashShell>
  )
}

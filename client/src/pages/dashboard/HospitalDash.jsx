import { useState } from 'react'
import { api } from '../../api'
import AppointmentList from '../../components/AppointmentList'
import { Avatar, ErrorNote, Icon, Spinner, Stat, useAsync } from '../../components/ui'
import { num, taka } from '../../lib/format'
import { useT } from '../../lib/i18n'
import { DashShell } from './Shell'

export default function HospitalDash() {
  const { t } = useT()
  const [tab, setTab] = useState('doctors')
  const ov = useAsync(() => api.hospitalOverview(), [])
  const appts = useAsync(() => api.listAppointments(), [])
  if (ov.loading && !ov.data) return <Spinner />
  if (ov.error) return <div className="mx-auto max-w-6xl px-4 py-10"><ErrorNote error={ov.error} /></div>
  const o = ov.data
  return (
    <DashShell
      title={o.hospital.name}
      subtitle={t('{district} · platform commission {pct}%', { district: t(o.hospital.district), pct: num(o.hospital.commissionPercent) })}
      tabs={[
        ['doctors', t('Doctors ({n})', { n: num(o.doctors.length) })],
        ['appointments', t('Appointments')],
      ]}
      tab={tab}
      setTab={setTab}
    >
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label={t('Upcoming consultations')} value={num(o.upcoming)} icon={Icon.calendar} />
        <Stat label={t('Completed')} value={num(o.completed)} icon={Icon.check} />
        <Stat label={t('Paid out to hospital')} value={taka(o.payoutBdt)} icon={Icon.wallet} />
      </div>
      {tab === 'doctors' ? (
        <div className="card divide-y divide-slate-100">
          {o.doctors.map((d) => (
            <div key={d.id} className="flex items-center gap-4 p-4">
              <Avatar name={d.name} />
              <div className="flex-1">
                <p className="font-medium">{d.name}</p>
                <p className="text-sm text-slate-500">{t(d.specialty)} · BMDC {d.bmdcNumber}</p>
              </div>
              <p className="text-sm font-medium">{taka(d.feeBdt)}</p>
            </div>
          ))}
        </div>
      ) : (
        <AppointmentList items={appts.data?.appointments || []} role="hospital_admin" onChange={appts.reload} />
      )}
    </DashShell>
  )
}

import { useState } from 'react'
import { api } from '../../api'
import { Avatar, Empty, ErrorNote, Icon, Spinner, Stat, StatusBadge, useAsync } from '../../components/ui'
import { fmtDateTime, taka } from '../../lib/format'
import { DashShell, ROLE_LABEL } from './Shell'

function Verification() {
  const q = useAsync(() => api.adminDoctors('pending'), [])
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(null)
  async function review(d, decision) {
    let note
    if (decision === 'reject') {
      note = window.prompt('Reason for rejection (shown to the doctor):', 'BMDC number does not match the official register')
      if (note === null) return
    }
    setErr(null)
    setBusy(d.id)
    try {
      await api.adminReview(d.id, decision, note)
      q.reload()
    } catch (e) {
      setErr(e)
    } finally {
      setBusy(null)
    }
  }
  if (q.loading && !q.data) return <Spinner />
  const list = q.data?.doctors || []
  return (
    <div className="space-y-4">
      <div className="flex gap-3 rounded-xl border border-slate-200 bg-surface p-4 text-sm text-slate-600">
        <Icon.shield className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" />
        <p>
          Before approving, search the BMDC number on the{' '}
          <a href="https://verify.bmdc.org.bd/" target="_blank" rel="noreferrer" className="font-medium text-brand-700 underline">official BMDC register</a>{' '}
          and check that the name and degree match. Every decision is written to the audit log.
        </p>
      </div>
      <ErrorNote error={err || q.error} />
      {!list.length ? (
        <Empty title="No doctors waiting for review" />
      ) : (
        list.map((d) => (
          <div key={d.id} className="card flex flex-col gap-4 p-4 md:flex-row md:items-center">
            <Avatar name={d.name} />
            <div className="flex-1">
              <p className="font-semibold">{d.name}</p>
              <p className="text-sm text-slate-600">{d.specialty} · {d.degrees} · {d.district}</p>
              <p className="text-sm text-slate-500">BMDC <strong className="text-slate-800">{d.bmdcNumber}</strong> · {d.email}</p>
            </div>
            <div className="flex gap-2">
              <button className="btn-primary" disabled={busy === d.id} onClick={() => review(d, 'approve')}><Icon.check className="h-4 w-4" /> Approve</button>
              <button className="btn-danger" disabled={busy === d.id} onClick={() => review(d, 'reject')}>Reject</button>
            </div>
          </div>
        ))
      )}
    </div>
  )
}

function Users() {
  const q = useAsync(() => api.adminUsers(), [])
  const [err, setErr] = useState(null)
  async function toggle(u) {
    const next = u.status === 'active' ? 'suspended' : 'active'
    if (!window.confirm(`${next === 'suspended' ? 'Suspend' : 'Reactivate'} ${u.name}?`)) return
    setErr(null)
    try {
      await api.adminSetUserStatus(u.id, next)
      q.reload()
    } catch (e) {
      setErr(e)
    }
  }
  if (q.loading && !q.data) return <Spinner />
  return (
    <div className="space-y-3">
      <ErrorNote error={err || q.error} />
      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 text-slate-500">
            <tr><th className="p-3 font-medium">Name</th><th className="p-3 font-medium">Email</th><th className="p-3 font-medium">Role</th><th className="p-3 font-medium">Status</th><th className="p-3" /></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(q.data?.users || []).map((u) => (
              <tr key={u.id}>
                <td className="p-3 font-medium">{u.name}</td>
                <td className="p-3 text-slate-600">{u.email}</td>
                <td className="p-3">{ROLE_LABEL[u.role]}</td>
                <td className="p-3"><span className={`badge ${u.status === 'active' ? 'bg-brand-50 text-brand-800' : 'bg-red-50 text-red-700'}`}>{u.status}</span></td>
                <td className="p-3 text-right">
                  {u.role !== 'admin' && (
                    <button className="text-sm font-medium text-slate-600 underline hover:text-slate-900" onClick={() => toggle(u)}>
                      {u.status === 'active' ? 'Suspend' : 'Reactivate'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Appointments() {
  const q = useAsync(() => api.listAppointments(), [])
  const [err, setErr] = useState(null)
  async function refund(a) {
    const reason = window.prompt('Reason for refund (kept in the audit log):', 'Doctor did not join the call')
    if (!reason) return
    setErr(null)
    try {
      await api.adminRefund(a.id, reason, /did not join|no.?show/i.test(reason))
      q.reload()
    } catch (e) {
      setErr(e)
    }
  }
  if (q.loading && !q.data) return <Spinner />
  return (
    <div className="space-y-3">
      <ErrorNote error={err || q.error} />
      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 text-slate-500">
            <tr><th className="p-3 font-medium">When</th><th className="p-3 font-medium">Patient</th><th className="p-3 font-medium">Doctor</th><th className="p-3 font-medium">Fee</th><th className="p-3 font-medium">Status</th><th className="p-3" /></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(q.data?.appointments || []).map((a) => (
              <tr key={a.id}>
                <td className="p-3 whitespace-nowrap">{fmtDateTime(a.startAt)}</td>
                <td className="p-3">{a.patient?.name}</td>
                <td className="p-3">{a.doctor?.name}</td>
                <td className="p-3">{taka(a.feeBdt)}</td>
                <td className="p-3"><StatusBadge status={a.status} /></td>
                <td className="p-3 text-right">
                  {a.status === 'confirmed' && (
                    <button className="text-sm font-medium text-red-700 underline" onClick={() => refund(a)}>Refund</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

const PAY_STYLE = { held: 'bg-amber-50 text-amber-800', released: 'bg-brand-50 text-brand-800', refunded: 'bg-sky-50 text-sky-800', failed: 'bg-red-50 text-red-700', initiated: 'bg-slate-100 text-slate-600' }

function Payments() {
  const q = useAsync(() => api.adminPayments(), [])
  if (q.loading && !q.data) return <Spinner />
  return (
    <div className="card overflow-x-auto">
      <ErrorNote error={q.error} />
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 text-slate-500">
          <tr><th className="p-3 font-medium">Transaction</th><th className="p-3 font-medium">Patient</th><th className="p-3 font-medium">Gateway</th><th className="p-3 font-medium">Amount</th><th className="p-3 font-medium">Commission</th><th className="p-3 font-medium">Status</th></tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {(q.data?.payments || []).map((p) => (
            <tr key={p.id || p.merchantTxnId}>
              <td className="p-3 font-mono text-xs">{p.merchantTxnId}</td>
              <td className="p-3">{p.patient}</td>
              <td className="p-3 capitalize">{p.gateway}</td>
              <td className="p-3">{taka(p.amountBdt)}</td>
              <td className="p-3">{p.commissionBdt ? taka(p.commissionBdt) : '—'}</td>
              <td className="p-3"><span className={`badge ${PAY_STYLE[p.status]}`}>{p.status}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Audit() {
  const q = useAsync(() => api.adminAudit(), [])
  if (q.loading && !q.data) return <Spinner />
  const logs = q.data?.logs || []
  if (!logs.length) return <Empty title="No activity recorded yet">Actions such as bookings, payments and approvals appear here.</Empty>
  return (
    <div className="card overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 text-slate-500">
          <tr><th className="p-3 font-medium">Time</th><th className="p-3 font-medium">Who</th><th className="p-3 font-medium">Action</th><th className="p-3 font-medium">Record</th></tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {logs.map((l, i) => (
            <tr key={i}>
              <td className="p-3 whitespace-nowrap">{fmtDateTime(l.at)}</td>
              <td className="p-3">{l.actor || '—'} <span className="text-slate-400">{l.role ? `(${ROLE_LABEL[l.role]})` : ''}</span></td>
              <td className="p-3 font-mono text-xs">{l.action}</td>
              <td className="p-3 text-slate-500">{l.target} {l.targetId}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function AdminDash() {
  const [tab, setTab] = useState('overview')
  const stats = useAsync(() => api.adminStats(), [tab])
  const s = stats.data
  return (
    <DashShell
      title="Platform administration"
      subtitle="Verify doctors, manage users and keep payments honest."
      tabs={[
        ['overview', 'Overview'],
        ['verify', `Doctor verification${s?.pendingDoctors ? ` (${s.pendingDoctors})` : ''}`],
        ['users', 'Users'],
        ['appointments', 'Appointments'],
        ['payments', 'Payments'],
        ['audit', 'Audit log'],
      ]}
      tab={tab}
      setTab={setTab}
    >
      {tab === 'overview' &&
        (s ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Patients" value={s.patients} icon={Icon.users} />
            <Stat label="Verified doctors" value={s.doctors} icon={Icon.shield} />
            <Stat label="Waiting for review" value={s.pendingDoctors} icon={Icon.clock} />
            <Stat label="Partner hospitals" value={s.hospitals} icon={Icon.hospital} />
            <Stat label="Appointments" value={s.appointments} icon={Icon.calendar} />
            <Stat label="Completed" value={s.completed} icon={Icon.check} />
            <Stat label="Paid out (gross)" value={taka(s.grossBdt)} icon={Icon.wallet} />
            <Stat label="Platform commission" value={taka(s.commissionBdt)} icon={Icon.wallet} />
          </div>
        ) : (
          <Spinner />
        ))}
      {tab === 'verify' && <Verification />}
      {tab === 'users' && <Users />}
      {tab === 'appointments' && <Appointments />}
      {tab === 'payments' && <Payments />}
      {tab === 'audit' && <Audit />}
    </DashShell>
  )
}

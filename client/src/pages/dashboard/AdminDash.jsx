import { useState } from 'react'
import { api } from '../../api'
import { Avatar, Empty, ErrorNote, Icon, Spinner, Stat, StatusBadge, useAsync } from '../../components/ui'
import { fmtDateTime, num, taka } from '../../lib/format'
import { useT } from '../../lib/i18n'
import { DashShell, ROLE_LABEL } from './Shell'

function Verification() {
  const { t } = useT()
  const q = useAsync(() => api.adminDoctors('pending'), [])
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(null)
  async function review(d, decision) {
    let note
    if (decision === 'reject') {
      note = window.prompt(t('Reason for rejection (shown to the doctor):'), t('BMDC number does not match the official register'))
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
          {t('Before approving, search the BMDC number on the')}{' '}
          <a href="https://verify.bmdc.org.bd/" target="_blank" rel="noreferrer" className="font-medium text-brand-700 underline">{t('official BMDC register')}</a>{' '}
          {t('and check that the name and degree match. Every decision is written to the audit log.')}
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
              <p className="text-sm text-slate-600">{t(d.specialty)} · {d.degrees} · {t(d.district)}</p>
              <p className="text-sm text-slate-500">BMDC <strong className="text-slate-800">{d.bmdcNumber}</strong> · {d.email}</p>
            </div>
            <div className="flex gap-2">
              <button className="btn-primary" disabled={busy === d.id} onClick={() => review(d, 'approve')}><Icon.check className="h-4 w-4" /> {t('Approve')}</button>
              <button className="btn-danger" disabled={busy === d.id} onClick={() => review(d, 'reject')}>{t('Reject')}</button>
            </div>
          </div>
        ))
      )}
    </div>
  )
}

function Users() {
  const { t } = useT()
  const q = useAsync(() => api.adminUsers(), [])
  const [err, setErr] = useState(null)
  async function toggle(u) {
    const next = u.status === 'active' ? 'suspended' : 'active'
    if (!window.confirm(`${t(next === 'suspended' ? 'Suspend' : 'Reactivate')} ${u.name}?`)) return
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
            <tr><th className="p-3 font-medium">{t('Name')}</th><th className="p-3 font-medium">{t('Email')}</th><th className="p-3 font-medium">{t('Role')}</th><th className="p-3 font-medium">{t('Status')}</th><th className="p-3" /></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(q.data?.users || []).map((u) => (
              <tr key={u.id}>
                <td className="p-3 font-medium">{u.name}</td>
                <td className="p-3 text-slate-600">{u.email}</td>
                <td className="p-3">{t(ROLE_LABEL[u.role])}</td>
                <td className="p-3"><span className={`badge ${u.status === 'active' ? 'bg-brand-50 text-brand-800' : 'bg-red-50 text-red-700'}`}>{t(u.status === 'active' ? 'Active' : 'Suspended')}</span></td>
                <td className="p-3 text-right">
                  {u.role !== 'admin' && (
                    <button className="text-sm font-medium text-slate-600 underline hover:text-slate-900" onClick={() => toggle(u)}>
                      {t(u.status === 'active' ? 'Suspend' : 'Reactivate')}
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
  const { t } = useT()
  const q = useAsync(() => api.listAppointments(), [])
  const [err, setErr] = useState(null)
  async function refund(a) {
    const reason = window.prompt(t('Reason for refund (kept in the audit log):'), 'Doctor did not join the call')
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
            <tr><th className="p-3 font-medium">{t('When')}</th><th className="p-3 font-medium">{t('Patient')}</th><th className="p-3 font-medium">{t('Doctor')}</th><th className="p-3 font-medium">{t('Fee')}</th><th className="p-3 font-medium">{t('Status')}</th><th className="p-3" /></tr>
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
                    <button className="text-sm font-medium text-red-700 underline" onClick={() => refund(a)}>{t('Refund')}</button>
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

const PAY_STYLE = { refund_pending: 'bg-amber-50 text-amber-800', held: 'bg-amber-50 text-amber-800', released: 'bg-brand-50 text-brand-800', refunded: 'bg-sky-50 text-sky-800', failed: 'bg-red-50 text-red-700', initiated: 'bg-slate-100 text-slate-600' }

function Payments() {
  const { t } = useT()
  const q = useAsync(() => api.adminPayments(), [])
  if (q.loading && !q.data) return <Spinner />
  return (
    <div className="card overflow-x-auto">
      <ErrorNote error={q.error} />
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 text-slate-500">
          <tr><th className="p-3 font-medium">{t('Transaction')}</th><th className="p-3 font-medium">{t('Patient')}</th><th className="p-3 font-medium">{t('Gateway')}</th><th className="p-3 font-medium">{t('Amount')}</th><th className="p-3 font-medium">{t('Commission')}</th><th className="p-3 font-medium">{t('Status')}</th></tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {(q.data?.payments || []).map((p) => (
            <tr key={p.id || p.merchantTxnId}>
              <td className="p-3 font-mono text-xs">{p.merchantTxnId}</td>
              <td className="p-3">{p.patient}</td>
              <td className="p-3 capitalize">{p.gateway}</td>
              <td className="p-3">{taka(p.amountBdt)}</td>
              <td className="p-3">{p.commissionBdt ? taka(p.commissionBdt) : '—'}</td>
              <td className="p-3"><span className={`badge ${PAY_STYLE[p.status]}`}>{t(p.status)}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Audit() {
  const { t } = useT()
  const q = useAsync(() => api.adminAudit(), [])
  if (q.loading && !q.data) return <Spinner />
  const logs = q.data?.logs || []
  if (!logs.length) return <Empty title="No activity recorded yet">{t('Actions such as bookings, payments and approvals appear here.')}</Empty>
  return (
    <div className="card overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 text-slate-500">
          <tr><th className="p-3 font-medium">{t('Time')}</th><th className="p-3 font-medium">{t('Who')}</th><th className="p-3 font-medium">{t('Action')}</th><th className="p-3 font-medium">{t('Record')}</th></tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {logs.map((l, i) => (
            <tr key={i}>
              <td className="p-3 whitespace-nowrap">{fmtDateTime(l.at)}</td>
              <td className="p-3">{l.actor || '—'} <span className="text-slate-400">{l.role ? `(${t(ROLE_LABEL[l.role])})` : ''}</span></td>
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
  const { t } = useT()
  const [tab, setTab] = useState('overview')
  const stats = useAsync(() => api.adminStats(), [tab])
  const s = stats.data
  return (
    <DashShell
      title={t('Platform administration')}
      subtitle={t('Verify doctors, manage users and keep payments honest.')}
      tabs={[
        ['overview', t('Overview')],
        ['verify', `${t('Doctor verification')}${s?.pendingDoctors ? ` (${num(s.pendingDoctors)})` : ''}`],
        ['users', t('Users')],
        ['appointments', t('Appointments')],
        ['payments', t('Payments')],
        ['audit', t('Audit log')],
      ]}
      tab={tab}
      setTab={setTab}
    >
      {tab === 'overview' &&
        (s ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label={t('Patients')} value={num(s.patients)} icon={Icon.users} />
            <Stat label={t('Verified doctors')} value={num(s.doctors)} icon={Icon.shield} />
            <Stat label={t('Waiting for review')} value={num(s.pendingDoctors)} icon={Icon.clock} />
            <Stat label={t('Partner hospitals')} value={num(s.hospitals)} icon={Icon.hospital} />
            <Stat label={t('Appointments')} value={num(s.appointments)} icon={Icon.calendar} />
            <Stat label={t('Completed')} value={num(s.completed)} icon={Icon.check} />
            <Stat label={t('Paid out (gross)')} value={taka(s.grossBdt)} icon={Icon.wallet} />
            <Stat label={t('Platform commission')} value={taka(s.commissionBdt)} icon={Icon.wallet} />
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

import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { fmtDate, fmtTime, taka } from '../lib/format'
import { delay } from '../lib/reveal'
import { Avatar, Empty, ErrorNote, Icon, StatusBadge } from './ui'

const inCallWindow = (a) => {
  const now = Date.now()
  return a.status === 'confirmed' && now >= new Date(a.startAt).getTime() - 10 * 60000 && now <= new Date(a.endAt).getTime() + 60 * 60000
}

export default function AppointmentList({ items, role, onChange, emptyTitle = 'No appointments yet', emptyText }) {
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(null)
  if (!items.length) return <Empty title={emptyTitle}>{emptyText}</Empty>

  async function cancel(a) {
    const msg = role === 'patient' ? 'Cancel this appointment? You will get a full refund.' : 'Cancel this appointment? The patient will be refunded in full.'
    if (!window.confirm(msg)) return
    setErr(null)
    setBusy(a.id)
    try {
      await api.cancelAppointment(a.id)
      onChange?.()
    } catch (e) {
      setErr(e)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-3">
      <ErrorNote error={err} />
      {items.map((a, i) => {
        const other = role === 'patient' ? a.doctor : a.patient
        const canJoin = (role === 'patient' || role === 'doctor') && inCallWindow(a)
        const future = new Date(a.startAt).getTime() > Date.now()
        return (
          <div key={a.id} className="card flex flex-col gap-4 p-4 sm:flex-row sm:items-center" data-reveal style={delay(i, 50)}>
            <Avatar name={other?.name} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold">{other?.name}</p>
                <StatusBadge status={a.status} />
                {canJoin && <span className="badge bg-red-50 text-red-700"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-600" /> Live now</span>}
              </div>
              <p className="text-sm text-slate-600">
                {role === 'patient' ? a.doctor?.specialty : role !== 'doctor' ? `with ${a.doctor?.name}` : a.reason || 'Video consultation'}
              </p>
              <p className="mt-1 flex items-center gap-1 text-sm text-slate-500">
                <Icon.calendar className="h-4 w-4" /> {fmtDate(a.startAt)} · {fmtTime(a.startAt)} · {taka(a.feeBdt)}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {canJoin && (
                <Link to={`/consult/${a.id}`} className="btn-primary">
                  <Icon.video className="h-4 w-4" /> Join call
                </Link>
              )}
              {role === 'patient' && a.status === 'pending_payment' && (
                <Link to={`/pay/${a.id}`} className="btn-primary">Pay now</Link>
              )}
              {role === 'doctor' && ['confirmed', 'completed'].includes(a.status) && !future && !canJoin && (
                <Link to={`/consult/${a.id}`} className="btn-secondary">Open</Link>
              )}
              {['pending_payment', 'confirmed'].includes(a.status) && (role !== 'patient' || future) && (role === 'patient' || role === 'doctor' || role === 'admin') && (
                <button className="btn-danger" disabled={busy === a.id} onClick={() => cancel(a)}>
                  Cancel
                </button>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function splitAppointments(list) {
  const now = Date.now()
  const upcoming = list
    .filter((a) => ['pending_payment', 'confirmed'].includes(a.status) && new Date(a.endAt).getTime() + 60 * 60000 > now)
    .sort((x, y) => new Date(x.startAt) - new Date(y.startAt))
  const past = list.filter((a) => !upcoming.includes(a))
  return { upcoming, past }
}

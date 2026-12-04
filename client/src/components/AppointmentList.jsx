import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { fmtDate, fmtTime, RELATION, taka } from '../lib/format'
import { useT } from '../lib/i18n'
import { delay } from '../lib/reveal'
import { Avatar, Empty, ErrorNote, Icon, Modal, Stars, StatusBadge } from './ui'

const inCallWindow = (a) => {
  const now = Date.now()
  return a.status === 'confirmed' && now >= new Date(a.startAt).getTime() - 10 * 60000 && now <= new Date(a.endAt).getTime() + 60 * 60000
}

function ReviewModal({ appointment, onClose, onDone }) {
  const { t } = useT()
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  return (
    <Modal title={t('Rate {name}', { name: appointment.doctor?.name })} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!rating) return setErr({ message: 'Please choose 1 to 5 stars' })
          setBusy(true)
          try {
            await api.createReview({ appointmentId: appointment.id, rating, comment: comment.trim() || undefined })
            onDone()
          } catch (ex) {
            setErr(ex)
            setBusy(false)
          }
          return undefined
        }}
      >
        <Stars value={rating} onChange={setRating} size="h-8 w-8" label={t('Your rating')} />
        <div>
          <label className="label" htmlFor="rc">{t('Comment (optional)')}</label>
          <textarea id="rc" rows={3} maxLength={500} className="input" value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t('What went well? What could be better?')} />
        </div>
        <p className="text-xs text-slate-500">{t('Only your first name and last initial are shown with your review.')}</p>
        <ErrorNote error={err} />
        <button className="btn-primary w-full" disabled={busy}>{t('Submit review')}</button>
      </form>
    </Modal>
  )
}

export default function AppointmentList({ items, role, onChange, emptyTitle = 'No appointments yet', emptyText, reviewed }) {
  const { t } = useT()
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(null)
  const [reviewing, setReviewing] = useState(null)
  if (!items.length) return <Empty title={emptyTitle}>{emptyText}</Empty>

  async function cancel(a) {
    const msg = role === 'patient' ? t('Cancel this appointment? You will get a full refund.') : t('Cancel this appointment? The patient will be refunded in full.')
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
      {reviewing && (
        <ReviewModal
          appointment={reviewing}
          onClose={() => setReviewing(null)}
          onDone={() => {
            setReviewing(null)
            onChange?.()
          }}
        />
      )}
      {items.map((a, i) => {
        const other = role === 'patient' ? a.doctor : a.patient
        const canJoin = (role === 'patient' || role === 'doctor') && inCallWindow(a)
        const future = new Date(a.startAt).getTime() > Date.now()
        const canReview = role === 'patient' && a.status === 'completed' && reviewed && !reviewed.has(a.id)
        return (
          <div key={a.id} className="card flex flex-col gap-4 p-4 transition-shadow hover:shadow-md sm:flex-row sm:items-center" data-reveal style={delay(i, 50)}>
            <Avatar name={other?.name} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold">{other?.name}</p>
                <StatusBadge status={a.status} />
                {canJoin && (
                  <span className="badge bg-red-50 text-red-700">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-600" /> {t('Live now')}
                  </span>
                )}
              </div>
              <p className="text-sm text-slate-600">
                {role === 'patient' ? t(a.doctor?.specialty) : role !== 'doctor' ? t('with {name}', { name: a.doctor?.name }) : a.reason || t('Video consultation')}
              </p>
              {a.forMember && (
                <p className="text-sm text-slate-500">
                  {t('For {name}', { name: `${a.forMember.name} (${t(RELATION[a.forMember.relation])})` })}
                </p>
              )}
              <p className="mt-1 flex items-center gap-1 text-sm text-slate-500">
                <Icon.calendar className="h-4 w-4" /> {fmtDate(a.startAt)} · {fmtTime(a.startAt)} · {taka(a.feeBdt)}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {canJoin && (
                <Link to={`/consult/${a.id}`} className="btn-primary">
                  <Icon.video className="h-4 w-4" /> {t('Join call')}
                </Link>
              )}
              {role === 'patient' && a.status === 'confirmed' && !canJoin && (
                <Link to={`/consult/${a.id}`} className="btn-secondary">{t('Add reports')}</Link>
              )}
              {role === 'patient' && a.status === 'pending_payment' && <Link to={`/pay/${a.id}`} className="btn-primary">{t('Pay now')}</Link>}
              {canReview && (
                <button className="btn-secondary" onClick={() => setReviewing(a)}>
                  <Icon.star className="h-4 w-4 text-amber-500" /> {t('Rate doctor')}
                </button>
              )}
              {role === 'doctor' && ['confirmed', 'completed'].includes(a.status) && !future && !canJoin && (
                <Link to={`/consult/${a.id}`} className="btn-secondary">{t('Open')}</Link>
              )}
              {['pending_payment', 'confirmed'].includes(a.status) && (role !== 'patient' || future) && ['patient', 'doctor', 'admin'].includes(role) && (
                <button className="btn-danger" disabled={busy === a.id} onClick={() => cancel(a)}>
                  {t('Cancel')}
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

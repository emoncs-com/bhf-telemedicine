import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api, isDemo } from '../api'
import { ErrorNote, Icon, Spinner, StatusBadge, useAsync } from '../components/ui'
import { fmtDateTime, num, taka } from '../lib/format'
import { useT } from '../lib/i18n'

const GATEWAYS = [
  { id: 'bkash', name: 'bKash', note: 'Mobile wallet' },
  { id: 'nagad', name: 'Nagad', note: 'Mobile wallet' },
  { id: 'sslcommerz', name: 'Card / Internet banking', note: 'Visa, Mastercard, Amex and banks via SSLCommerz' },
]

const RESULT_MSG = {
  failed: 'Payment failed. No money was taken. You can try again.',
  cancelled: 'You cancelled the payment. No money was taken.',
  pending: 'We are still confirming your payment with the gateway. Refresh in a minute.',
  refunded: 'Your payment arrived after the slot hold ended, so it is being refunded in full. Please book again.',
}

function useCountdown(until) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  return until ? Math.max(0, new Date(until).getTime() - now) : 0
}

export default function Checkout() {
  const { id } = useParams()
  const { t } = useT()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const result = params.get('result')
  const appt = useAsync(() => api.getAppointment(id), [id])
  const [gateway, setGateway] = useState('bkash')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const a = appt.data?.appointment
  const left = useCountdown(a?.holdExpiresAt)

  if (appt.loading && !a) return <Spinner />
  if (appt.error) return <div className="mx-auto max-w-lg px-4 py-10"><ErrorNote error={appt.error} /></div>

  async function pay() {
    setErr(null)
    setBusy(true)
    try {
      const init = await api.initiatePayment({ appointmentId: a.id, gateway })
      // The patient pays on the gateway's own page; we never see card or wallet details.
      if (init.redirectUrl?.startsWith('#')) navigate(init.redirectUrl.slice(1))
      else if (init.redirectUrl) window.location.assign(init.redirectUrl)
    } catch (e) {
      setErr(e)
      setBusy(false)
    }
  }

  if (a.status === 'confirmed') {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-brand-100 text-brand-800"><Icon.check className="h-7 w-7" /></div>
        <h1 className="mt-4 text-2xl font-semibold">{t('Appointment confirmed')}</h1>
        <p className="mt-2 text-slate-600">{a.doctor.name} · {fmtDateTime(a.startAt)}</p>
        {a.forMember && <p className="mt-1 text-sm text-slate-500">{t('For {name}', { name: a.forMember.name })}</p>}
        <p className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
          {t('{amount} is held safely by BHF and released to the doctor only after your consultation. Cancel before the start time for a full refund.', { amount: taka(a.feeBdt) })}
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link to="/dashboard" className="btn-primary">{t('Go to my appointments')}</Link>
        </div>
      </div>
    )
  }

  const expired = a.status !== 'pending_payment' || !a.holdExpiresAt || left <= 0
  const mm = num(String(Math.floor(left / 60000)).padStart(2, '0'))
  const ss = num(String(Math.floor((left % 60000) / 1000)).padStart(2, '0'))

  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <h1 className="text-2xl font-semibold tracking-tight">{t('Payment')}</h1>
      <div className="card mt-6 p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-semibold">{a.doctor.name}</p>
            <p className="text-sm text-slate-600">{t(a.doctor.specialty)} · {t('Video consultation')}</p>
            <p className="mt-1 text-sm text-slate-600">{fmtDateTime(a.startAt)}</p>
            {a.forMember && <p className="mt-1 text-sm text-slate-500">{t('For {name}', { name: a.forMember.name })}</p>}
          </div>
          <StatusBadge status={a.status} />
        </div>
        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
          <span className="text-slate-600">{t('Total')}</span>
          <span className="text-xl font-semibold">{taka(a.feeBdt)}</span>
        </div>
      </div>

      {result && RESULT_MSG[result] && <div className="mt-4"><ErrorNote error={{ message: RESULT_MSG[result] }} /></div>}

      {expired ? (
        <div className="mt-6 space-y-3">
          <ErrorNote error={{ message: 'The 10-minute hold on this slot has ended. Please book again.' }} />
          <Link to={`/doctors/${a.doctor.id}`} className="btn-primary w-full">{t('Choose another slot')}</Link>
        </div>
      ) : (
        <>
          <p className="mt-4 flex items-center gap-2 text-sm text-amber-800">
            <Icon.clock className="h-4 w-4" /> {t('Slot held for {time}', { time: `${mm}:${ss}` })}
          </p>
          <fieldset className="mt-4 space-y-2">
            <legend className="label">{t('Pay with')}</legend>
            {GATEWAYS.map((g) => (
              <label key={g.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 transition ${gateway === g.id ? 'border-brand-700 bg-brand-50' : 'border-slate-200 bg-surface hover:border-slate-300'}`}>
                <input type="radio" name="gw" value={g.id} checked={gateway === g.id} onChange={() => setGateway(g.id)} className="accent-brand-700" />
                <span>
                  <span className="block font-medium">{t(g.name)}</span>
                  <span className="text-xs text-slate-500">{t(g.note)}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <div className="mt-4"><ErrorNote error={err} /></div>
          <button className="btn-primary mt-5 h-12 w-full" disabled={busy} onClick={pay}>
            <Icon.lock className="h-4 w-4" /> {busy ? t('Opening the payment page…') : t('Pay {amount}', { amount: taka(a.feeBdt) })}
          </button>
          <p className="mt-5 text-center text-xs text-slate-500">
            {isDemo
              ? t('Demo: you will see a test payment page. No real money moves.')
              : t('You will pay on the secure SSLCommerz page. BHF never sees your card or wallet PIN.')}
          </p>
          <p className="mt-2 text-center text-xs text-slate-500">{t('The amount is set by our server from the doctor’s fee and checked again with the gateway before your booking is confirmed.')}</p>
        </>
      )}
    </div>
  )
}

// Demo stand-in for the hosted payment page. It collects nothing: it only lets you choose what the
// gateway reports, the same way the real server's test gateway does.
export function TestGateway() {
  const { txn } = useParams()
  const { t } = useT()
  const navigate = useNavigate()
  const q = useAsync(() => api.testGatewayInfo(txn), [txn])
  const [busy, setBusy] = useState(false)
  if (q.loading) return <Spinner />
  if (q.error) return <div className="mx-auto max-w-lg px-4 py-10"><ErrorNote error={q.error} /></div>
  const p = q.data

  async function finish(outcome) {
    setBusy(true)
    if (outcome === 'cancelled') return navigate(`/pay/${p.appointmentId}?result=cancelled`)
    const r = await api.testPay({ merchantTxnId: p.merchantTxnId, outcome }).catch(() => ({ status: 'failed' }))
    const result = r.status === 'held' ? 'success' : r.refunded ? 'refunded' : 'failed'
    return navigate(`/pay/${p.appointmentId}?result=${result}`)
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="card overflow-hidden">
        <div className="bg-slate-100 px-6 py-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{t('Test payment gateway')}</p>
          <p className="mt-1 text-sm text-slate-600">{t('Sandbox: no real money moves and nothing is collected here.')}</p>
        </div>
        <div className="p-6">
          <div className="flex items-center justify-between">
            <span className="text-slate-600">{t('Merchant')}</span>
            <span className="font-medium">BHF</span>
          </div>
          <div className="mt-2 flex items-center justify-between">
            <span className="text-slate-600">{t('Method')}</span>
            <span className="font-medium">{t(GATEWAYS.find((g) => g.id === p.gateway)?.name || p.gateway)}</span>
          </div>
          <div className="mt-2 flex items-center justify-between">
            <span className="text-slate-600">{t('Transaction')}</span>
            <span className="font-mono text-xs">{p.merchantTxnId}</span>
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
            <span className="text-slate-600">{t('Amount')}</span>
            <span className="text-2xl font-semibold">{taka(p.amountBdt)}</span>
          </div>
          <div className="mt-6 space-y-2">
            <button className="btn-primary h-11 w-full" disabled={busy} onClick={() => finish('success')}>{t('Simulate successful payment')}</button>
            <button className="btn-secondary w-full" disabled={busy} onClick={() => finish('failed')}>{t('Simulate failed payment')}</button>
            <button className="w-full py-2 text-sm text-slate-500 underline" disabled={busy} onClick={() => finish('cancelled')}>{t('Cancel and go back')}</button>
          </div>
        </div>
      </div>
    </div>
  )
}

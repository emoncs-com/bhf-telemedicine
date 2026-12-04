import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, isDemo } from '../api'
import { ErrorNote, Icon, Spinner, StatusBadge, useAsync } from '../components/ui'
import { fmtDateTime, taka } from '../lib/format'

const GATEWAYS = [
  { id: 'bkash', name: 'bKash', note: 'Mobile wallet' },
  { id: 'nagad', name: 'Nagad', note: 'Mobile wallet' },
  { id: 'sslcommerz', name: 'Card / Internet banking', note: 'Visa, Mastercard, Amex via SSLCommerz' },
]

function useCountdown(until) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  return until ? Math.max(0, new Date(until).getTime() - now) : 0
}

export default function Checkout() {
  const { id } = useParams()
  const appt = useAsync(() => api.getAppointment(id), [id])
  const [gateway, setGateway] = useState('bkash')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const [result, setResult] = useState(null)
  const a = appt.data?.appointment
  const left = useCountdown(a?.holdExpiresAt)

  if (appt.loading && !a) return <Spinner />
  if (appt.error) return <div className="mx-auto max-w-lg px-4 py-10"><ErrorNote error={appt.error} /></div>

  async function pay(outcome = 'success') {
    setErr(null)
    setBusy(true)
    try {
      const init = await api.initiatePayment({ appointmentId: a.id, gateway: isDemo ? gateway : 'test' })
      // Demo: the test gateway sends a signed confirmation. With a live gateway the browser is
      // redirected to bKash / SSLCommerz and the server is told the result directly by them.
      const r = await api.testPay({ merchantTxnId: init.merchantTxnId, outcome })
      setResult(r.status)
      appt.reload()
    } catch (e) {
      setErr(e)
    } finally {
      setBusy(false)
    }
  }

  if (result === 'held' || a.status === 'confirmed') {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-brand-100 text-brand-800"><Icon.check className="h-7 w-7" /></div>
        <h1 className="mt-4 text-2xl font-semibold">Appointment confirmed</h1>
        <p className="mt-2 text-slate-600">{a.doctor.name} · {fmtDateTime(a.startAt)}</p>
        <p className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
          {taka(a.feeBdt)} is held safely by BHF and released to the doctor only after your consultation. Cancel before the start time for a full refund.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link to="/dashboard" className="btn-primary">Go to my appointments</Link>
        </div>
      </div>
    )
  }

  const expired = a.status !== 'pending_payment' || !a.holdExpiresAt || left <= 0
  const mm = String(Math.floor(left / 60000)).padStart(2, '0')
  const ss = String(Math.floor((left % 60000) / 1000)).padStart(2, '0')

  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <h1 className="text-2xl font-semibold tracking-tight">Payment</h1>
      <div className="card mt-6 p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-semibold">{a.doctor.name}</p>
            <p className="text-sm text-slate-600">{a.doctor.specialty} · Video consultation</p>
            <p className="mt-1 text-sm text-slate-600">{fmtDateTime(a.startAt)}</p>
          </div>
          <StatusBadge status={a.status} />
        </div>
        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
          <span className="text-slate-600">Total</span>
          <span className="text-xl font-semibold">{taka(a.feeBdt)}</span>
        </div>
      </div>

      {expired ? (
        <div className="mt-6 space-y-3">
          <ErrorNote error={{ message: 'The 10-minute hold on this slot has ended. Please book again.' }} />
          <Link to={`/doctors/${a.doctor.id}`} className="btn-primary w-full">Choose another slot</Link>
        </div>
      ) : (
        <>
          <p className="mt-4 flex items-center gap-2 text-sm text-amber-800">
            <Icon.clock className="h-4 w-4" /> Slot held for {mm}:{ss}
          </p>
          <fieldset className="mt-4 space-y-2">
            <legend className="label">Pay with</legend>
            {GATEWAYS.map((g) => (
              <label key={g.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 ${gateway === g.id ? 'border-brand-700 bg-brand-50' : 'border-slate-200 bg-surface'}`}>
                <input type="radio" name="gw" value={g.id} checked={gateway === g.id} onChange={() => setGateway(g.id)} className="accent-brand-700" />
                <span>
                  <span className="block font-medium">{g.name}</span>
                  <span className="text-xs text-slate-500">{g.note}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <div className="mt-4"><ErrorNote error={err} /></div>
          {result === 'failed' && <div className="mt-4"><ErrorNote error={{ message: 'Payment failed. No money was taken. You can try again.' }} /></div>}
          <button className="btn-primary mt-5 h-12 w-full" disabled={busy} onClick={() => pay('success')}>
            <Icon.lock className="h-4 w-4" /> {busy ? 'Processing…' : `Pay ${taka(a.feeBdt)}${isDemo ? ' (test)' : ''}`}
          </button>
          {isDemo && (
            <button className="mt-3 w-full text-center text-xs text-slate-500 underline" disabled={busy} onClick={() => pay('failed')}>
              Simulate a failed payment
            </button>
          )}
          <p className="mt-5 text-center text-xs text-slate-500">
            BHF never sees or stores your card or wallet PIN. The amount is set by our server from the doctor’s fee and checked again when the gateway confirms.
          </p>
        </>
      )}
    </div>
  )
}

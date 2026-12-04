import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api'
import { Logo } from '../components/Layout'
import { ErrorNote, Icon, Spinner, useAsync } from '../components/ui'
import { fmtDate, num } from '../lib/format'
import { useT } from '../lib/i18n'

export function PrescriptionView() {
  const { t } = useT()
  const { id } = useParams()
  const q = useAsync(() => api.getPrescription(id), [id])
  if (q.loading) return <Spinner />
  if (q.error) return <div className="mx-auto max-w-3xl px-4 py-10"><ErrorNote error={q.error} /></div>
  const p = q.data.prescription
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <div className="no-print mb-4 flex justify-between">
        <Link to="/dashboard" className="text-sm text-slate-500 hover:text-slate-800">← {t('Dashboard')}</Link>
        <button className="btn-secondary" onClick={() => window.print()}>{t('Download / print PDF')}</button>
      </div>
      <article className="card p-8 print:border-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <p className="text-lg font-semibold">{p.doctor.name}</p>
            <p className="text-sm text-slate-600">{p.doctor.degrees}</p>
            <p className="text-sm text-slate-600">{t(p.doctor.specialty)} · {t('BMDC Reg.')} {p.doctor.bmdcNumber}</p>
          </div>
          <Logo />
        </header>
        <div className="mt-4 flex flex-wrap justify-between gap-2 text-sm">
          <p><span className="text-slate-500">{t('Patient')}:</span> <strong>{p.patient.name}</strong></p>
          <p><span className="text-slate-500">{t('Date')}:</span> {fmtDate(p.createdAt)}</p>
        </div>
        {p.diagnosis && <p className="mt-4 text-sm"><span className="text-slate-500">{t('Diagnosis')}:</span> {p.diagnosis}</p>}
        <h2 className="mt-6 text-2xl font-semibold text-brand-800">℞</h2>
        <ol className="mt-2 space-y-3">
          {p.medicines.map((m, i) => (
            <li key={i} className="border-b border-dashed border-slate-200 pb-3">
              <p className="font-medium">{num(i + 1)}. {m.name}</p>
              <p className="text-sm text-slate-600">{[m.dose, m.frequency, m.duration, m.note].filter(Boolean).join(' · ')}</p>
            </li>
          ))}
        </ol>
        {p.tests?.length > 0 && (
          <div className="mt-5">
            <p className="text-sm font-semibold">{t('Tests')}</p>
            <p className="text-sm text-slate-700">{p.tests.join(', ')}</p>
          </div>
        )}
        {p.advice && (
          <div className="mt-5">
            <p className="text-sm font-semibold">{t('Advice')}</p>
            <p className="text-sm text-slate-700">{p.advice}</p>
          </div>
        )}
        {p.followUpDays ? <p className="mt-5 text-sm"><strong>{t('Follow-up')}:</strong> {t('after {n} days', { n: num(p.followUpDays) })}</p> : null}
        <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4 text-sm">
          <span className="flex items-center gap-2 text-slate-600"><Icon.shield className="h-4 w-4 text-brand-700" /> {t('Verify at BHF → Verify prescription')}</span>
          <span className="font-mono text-base font-semibold tracking-widest">{p.verifyCode}</span>
        </footer>
      </article>
    </div>
  )
}

export function Verify() {
  const { t } = useT()
  const params = useParams()
  const [code, setCode] = useState(params.code || '')
  const [res, setRes] = useState(null)
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)

  async function check(e) {
    e?.preventDefault()
    setErr(null)
    setRes(null)
    setBusy(true)
    try {
      setRes(await api.verifyPrescription(code))
    } catch {
      setErr({ message: 'No prescription matches this code. It may be fake, or the code was typed wrongly.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <h1 className="text-2xl font-semibold tracking-tight">{t('Verify a prescription')}</h1>
      <p className="mt-1 text-slate-600">{t('For pharmacies: enter the 10-character code printed at the bottom of a BHF prescription.')}</p>
      <form className="mt-6 flex gap-2" onSubmit={check}>
        <input className="input h-12 font-mono uppercase tracking-widest" maxLength={10} placeholder="BHF7K2M9QX" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} aria-label="Verification code" />
        <button className="btn-primary h-12" disabled={busy || code.length !== 10}>{t('Check')}</button>
      </form>
      <p className="mt-2 text-xs text-slate-500">{t('Demo code to try')}: BHF7K2M9QX</p>
      <div className="mt-6"><ErrorNote error={err} /></div>
      {res && (
        <div className="card p-5">
          <p className="flex items-center gap-2 font-semibold text-brand-800"><Icon.check /> {t('Genuine prescription')}</p>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-slate-500">{t('Doctor')}</dt><dd className="font-medium">{res.doctor.name}</dd></div>
            <div><dt className="text-slate-500">BMDC</dt><dd className="font-medium">{res.doctor.bmdcNumber}</dd></div>
            <div><dt className="text-slate-500">{t('Issued')}</dt><dd className="font-medium">{fmtDate(res.issuedAt)}</dd></div>
            <div><dt className="text-slate-500">{t('Patient')}</dt><dd className="font-medium">{res.patientInitials}</dd></div>
          </dl>
          <p className="mt-4 text-sm font-medium">{t('Medicines')}</p>
          <ul className="mt-1 list-inside list-disc text-sm text-slate-700">
            {res.medicines.map((m, i) => <li key={i}>{m.name} {m.frequency ? `(${m.frequency})` : ''}</li>)}
          </ul>
          <p className="mt-4 text-xs text-slate-500">{t('Only the patient’s initials are shown, to protect their privacy.')}</p>
        </div>
      )}
    </div>
  )
}

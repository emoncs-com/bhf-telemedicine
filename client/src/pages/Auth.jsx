import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { isDemo } from '../api'
import { DEMO_ACCOUNTS, DEMO_PASSWORD, DISTRICTS, SPECIALTIES } from '../api/demoData'
import { Logo } from '../components/Layout'
import { ErrorNote } from '../components/ui'
import { useAuth } from '../lib/auth'

function Shell({ title, children, footer }) {
  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-12">
      <div className="mx-auto"><Logo /></div>
      <div className="card mt-8 p-6 sm:p-8">
        <h1 className="text-xl font-semibold">{title}</h1>
        {children}
      </div>
      {footer && <p className="mt-6 text-center text-sm text-slate-600">{footer}</p>}
    </div>
  )
}

export function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)

  async function go(e, p) {
    setErr(null)
    setBusy(true)
    try {
      await login(e, p)
      navigate(location.state?.from || '/dashboard', { replace: true })
    } catch (ex) {
      setErr(ex)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell title="Sign in" footer={<>New to BHF? <Link to="/register" className="font-semibold text-brand-700">Create an account</Link></>}>
      {isDemo && (
        <div className="mt-5 rounded-xl bg-brand-50 p-4">
          <p className="text-sm font-medium text-brand-900">Try a demo account</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map((a) => (
              <button key={a.email} className="btn-secondary" disabled={busy} onClick={() => go(a.email, DEMO_PASSWORD)}>
                {a.label}
              </button>
            ))}
          </div>
        </div>
      )}
      <form
        className="mt-5 space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          go(email, password)
        }}
      >
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input id="password" type="password" autoComplete="current-password" required className="input" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <ErrorNote error={err} />
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </Shell>
  )
}

export function Register() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [role, setRole] = useState('patient')
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '', bmdcNumber: '', specialty: SPECIALTIES[0], degrees: '', district: DISTRICTS[0], feeBdt: 500, consent: false })
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  async function submit(e) {
    e.preventDefault()
    setErr(null)
    setBusy(true)
    try {
      const body = { name: f.name, email: f.email, password: f.password, role, consent: f.consent }
      if (f.phone) body.phone = f.phone
      if (role === 'doctor') body.doctor = { bmdcNumber: f.bmdcNumber.trim(), specialty: f.specialty, degrees: f.degrees || undefined, district: f.district, feeBdt: Number(f.feeBdt) }
      await register(body)
      navigate('/dashboard', { replace: true })
    } catch (ex) {
      setErr(ex)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell title="Create your account" footer={<>Already have an account? <Link to="/login" className="font-semibold text-brand-700">Sign in</Link></>}>
      <div className="mt-5 grid grid-cols-2 rounded-lg bg-slate-100 p-1 text-sm font-medium">
        {[
          ['patient', 'I am a patient'],
          ['doctor', 'I am a doctor'],
        ].map(([r, l]) => (
          <button key={r} type="button" onClick={() => setRole(r)} className={`rounded-md py-2 ${role === r ? 'bg-surface shadow-sm' : 'text-slate-600'}`}>
            {l}
          </button>
        ))}
      </div>
      <form className="mt-5 space-y-4" onSubmit={submit}>
        <div>
          <label className="label" htmlFor="name">Full name</label>
          <input id="name" required className="input" value={f.name} onChange={set('name')} autoComplete="name" />
        </div>
        <div>
          <label className="label" htmlFor="remail">Email</label>
          <input id="remail" type="email" required className="input" value={f.email} onChange={set('email')} autoComplete="email" />
        </div>
        <div>
          <label className="label" htmlFor="phone">Mobile (optional)</label>
          <input id="phone" className="input" placeholder="01XXXXXXXXX" pattern="01[3-9][0-9]{8}" value={f.phone} onChange={set('phone')} autoComplete="tel" />
        </div>
        <div>
          <label className="label" htmlFor="rpass">Password</label>
          <input id="rpass" type="password" required minLength={8} className="input" value={f.password} onChange={set('password')} autoComplete="new-password" />
          <p className="mt-1 text-xs text-slate-500">At least 8 characters, with a letter and a number.</p>
        </div>
        {role === 'doctor' && (
          <div className="space-y-4 rounded-xl border border-slate-200 p-4">
            <p className="text-sm text-slate-600">Your profile stays hidden until our team checks your BMDC registration.</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="bmdc">BMDC number</label>
                <input id="bmdc" required className="input" placeholder="A-12345" value={f.bmdcNumber} onChange={set('bmdcNumber')} />
              </div>
              <div>
                <label className="label" htmlFor="fee">Fee (৳)</label>
                <input id="fee" type="number" min={100} max={20000} required className="input" value={f.feeBdt} onChange={set('feeBdt')} />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="spec">Specialty</label>
              <select id="spec" className="input" value={f.specialty} onChange={set('specialty')}>
                {SPECIALTIES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="deg">Degrees</label>
                <input id="deg" className="input" placeholder="MBBS, FCPS" value={f.degrees} onChange={set('degrees')} />
              </div>
              <div>
                <label className="label" htmlFor="dist">District</label>
                <select id="dist" className="input" value={f.district} onChange={set('district')}>
                  {DISTRICTS.map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
            </div>
          </div>
        )}
        <label className="flex items-start gap-2 text-sm text-slate-600">
          <input type="checkbox" className="mt-1 accent-brand-700" checked={f.consent} onChange={set('consent')} required />
          <span>I agree to the terms and to BHF storing my health information securely to provide consultations.</span>
        </label>
        <ErrorNote error={err} />
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
      </form>
    </Shell>
  )
}

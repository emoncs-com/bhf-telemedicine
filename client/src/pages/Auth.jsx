import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { api, isDemo } from '../api'
import { DEMO_ACCOUNTS, DEMO_PASSWORD, DISTRICTS, SPECIALTIES } from '../api/demoData'
import { Logo } from '../components/Layout'
import { Empty, ErrorNote, Icon, Spinner, useAsync } from '../components/ui'
import { useAuth } from '../lib/auth'
import { ago } from '../lib/format'
import { useT } from '../lib/i18n'

function Shell({ title, children, footer }) {
  const { t } = useT()
  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-12">
      <div className="mx-auto"><Logo /></div>
      <div className="card mt-8 p-6 sm:p-8">
        <h1 className="text-xl font-semibold">{t(title)}</h1>
        {children}
      </div>
      {footer && <p className="mt-6 text-center text-sm text-slate-600">{footer}</p>}
    </div>
  )
}

const DemoInboxHint = () => {
  const { t } = useT()
  if (!isDemo) return null
  return (
    <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
      {t('Demo: emails are not really sent. Open the')} <Link to="/inbox" className="font-semibold underline">{t('Demo inbox')}</Link>.
    </p>
  )
}

export function Login() {
  const { login } = useAuth()
  const { t } = useT()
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
    <Shell title="Sign in" footer={<>{t('New to BHF?')} <Link to="/register" className="font-semibold text-brand-700">{t('Create an account')}</Link></>}>
      {isDemo && (
        <div className="mt-5 rounded-xl bg-brand-50 p-4">
          <p className="text-sm font-medium text-brand-900">{t('Try a demo account')}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map((a) => (
              <button key={a.email} className="btn-secondary" disabled={busy} onClick={() => go(a.email, DEMO_PASSWORD)} aria-label={a.label}>
                {t(a.label)}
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
          <label className="label" htmlFor="email">{t('Email')}</label>
          <input id="email" type="email" autoComplete="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <div className="flex items-center justify-between">
            <label className="label" htmlFor="password">{t('Password')}</label>
            <Link to="/forgot-password" className="mb-1 text-xs font-medium text-brand-700">{t('Forgot password?')}</Link>
          </div>
          <input id="password" type="password" autoComplete="current-password" required className="input" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <ErrorNote error={err} />
        <button className="btn-primary w-full" disabled={busy}>{busy ? t('Signing in…') : t('Sign in')}</button>
      </form>
    </Shell>
  )
}

export function Register() {
  const { register } = useAuth()
  const { t } = useT()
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
    <Shell title="Create your account" footer={<>{t('Already have an account?')} <Link to="/login" className="font-semibold text-brand-700">{t('Sign in')}</Link></>}>
      <div className="mt-5 grid grid-cols-2 rounded-lg bg-slate-100 p-1 text-sm font-medium">
        {[
          ['patient', 'I am a patient'],
          ['doctor', 'I am a doctor'],
        ].map(([r, l]) => (
          <button key={r} type="button" onClick={() => setRole(r)} className={`rounded-md py-2 transition ${role === r ? 'bg-surface shadow-sm' : 'text-slate-600'}`}>
            {t(l)}
          </button>
        ))}
      </div>
      <form className="mt-5 space-y-4" onSubmit={submit}>
        <div>
          <label className="label" htmlFor="name">{t('Full name')}</label>
          <input id="name" required className="input" value={f.name} onChange={set('name')} autoComplete="name" />
        </div>
        <div>
          <label className="label" htmlFor="remail">{t('Email')}</label>
          <input id="remail" type="email" required className="input" value={f.email} onChange={set('email')} autoComplete="email" />
        </div>
        <div>
          <label className="label" htmlFor="phone">{t('Mobile (optional)')}</label>
          <input id="phone" className="input" placeholder="01XXXXXXXXX" pattern="01[3-9][0-9]{8}" value={f.phone} onChange={set('phone')} autoComplete="tel" />
        </div>
        <div>
          <label className="label" htmlFor="rpass">{t('Password')}</label>
          <input id="rpass" type="password" required minLength={8} className="input" value={f.password} onChange={set('password')} autoComplete="new-password" />
          <p className="mt-1 text-xs text-slate-500">{t('At least 8 characters, with a letter and a number.')}</p>
        </div>
        {role === 'doctor' && (
          <div className="animate-page space-y-4 rounded-xl border border-slate-200 p-4">
            <p className="text-sm text-slate-600">{t('Your profile stays hidden until our team checks your BMDC registration.')}</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="bmdc">{t('BMDC number')}</label>
                <input id="bmdc" required className="input" placeholder="A-12345" value={f.bmdcNumber} onChange={set('bmdcNumber')} />
              </div>
              <div>
                <label className="label" htmlFor="fee">{t('Fee (৳)')}</label>
                <input id="fee" type="number" min={100} max={20000} required className="input" value={f.feeBdt} onChange={set('feeBdt')} />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="spec">{t('Specialty')}</label>
              <select id="spec" className="input" value={f.specialty} onChange={set('specialty')}>
                {SPECIALTIES.map((s) => <option key={s} value={s}>{t(s)}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="deg">{t('Degrees')}</label>
                <input id="deg" className="input" placeholder="MBBS, FCPS" value={f.degrees} onChange={set('degrees')} />
              </div>
              <div>
                <label className="label" htmlFor="dist">{t('District')}</label>
                <select id="dist" className="input" value={f.district} onChange={set('district')}>
                  {DISTRICTS.map((s) => <option key={s} value={s}>{t(s)}</option>)}
                </select>
              </div>
            </div>
          </div>
        )}
        <label className="flex items-start gap-2 text-sm text-slate-600">
          <input type="checkbox" className="mt-1 accent-brand-700" checked={f.consent} onChange={set('consent')} required />
          <span>{t('I agree to the terms and to BHF storing my health information securely to provide consultations.')}</span>
        </label>
        <ErrorNote error={err} />
        <button className="btn-primary w-full" disabled={busy}>{busy ? t('Creating account…') : t('Create account')}</button>
      </form>
    </Shell>
  )
}

export function ForgotPassword() {
  const { t } = useT()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(null)
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  return (
    <Shell title="Reset your password" footer={<Link to="/login" className="font-semibold text-brand-700">← {t('Back to sign in')}</Link>}>
      {sent && isDemo && sent.demoSent === false ? (
        <div className="mt-5 space-y-3">
          <ErrorNote error={{ message: 'There is no account with this email in the demo, so no email was sent.' }} />
          <p className="text-sm text-slate-600">{t('The real site would not say this, so attackers cannot find out who has an account.')}</p>
          <button className="btn-secondary w-full" onClick={() => setSent(null)}>{t('Try another email')}</button>
        </div>
      ) : sent ? (
        <div className="mt-5">
          <p className="text-sm text-slate-600">{t('If an account exists for {email}, we have sent a link to reset the password. It works once, for 30 minutes.', { email })}</p>
          <DemoInboxHint />
        </div>
      ) : (
        <form
          className="mt-5 space-y-4"
          onSubmit={async (e) => {
            e.preventDefault()
            setErr(null)
            setBusy(true)
            try {
              setSent(await api.forgotPassword(email))
            } catch (ex) {
              setErr(ex)
            } finally {
              setBusy(false)
            }
          }}
        >
          <p className="text-sm text-slate-600">{t('Enter your email and we will send you a link to choose a new password.')}</p>
          {isDemo && (
            <div className="rounded-lg bg-brand-50 p-3 text-sm text-brand-900">
              <p>{t('Demo: use an email that has an account here, for example:')}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {DEMO_ACCOUNTS.map((a) => (
                  <button key={a.email} type="button" className="badge bg-surface px-2.5 py-1 font-mono text-slate-700 ring-1 ring-slate-200 hover:ring-brand-300" onClick={() => setEmail(a.email)}>
                    {a.email}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div>
            <label className="label" htmlFor="femail">{t('Email')}</label>
            <input id="femail" type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </div>
          <ErrorNote error={err} />
          <button className="btn-primary w-full" disabled={busy}>{busy ? t('Sending…') : t('Send reset link')}</button>
        </form>
      )}
    </Shell>
  )
}

export function ResetPassword() {
  const { t } = useT()
  const [params] = useSearchParams()
  const token = params.get('token') || ''
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [done, setDone] = useState(false)
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  return (
    <Shell title="Choose a new password">
      {done ? (
        <div className="mt-5 space-y-4">
          <p className="flex items-center gap-2 text-sm text-brand-800"><Icon.check className="h-4 w-4" /> {t('Your password has been changed. You have been signed out everywhere for safety.')}</p>
          <Link to="/login" className="btn-primary w-full">{t('Sign in')}</Link>
        </div>
      ) : (
        <form
          className="mt-5 space-y-4"
          onSubmit={async (e) => {
            e.preventDefault()
            setErr(null)
            if (pw !== pw2) return setErr({ message: 'The two passwords do not match' })
            setBusy(true)
            try {
              await api.resetPassword(token, pw)
              setDone(true)
            } catch (ex) {
              setErr(ex)
            } finally {
              setBusy(false)
            }
            return undefined
          }}
        >
          <div>
            <label className="label" htmlFor="np">{t('New password')}</label>
            <input id="np" type="password" required minLength={8} className="input" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
            <p className="mt-1 text-xs text-slate-500">{t('At least 8 characters, with a letter and a number.')}</p>
          </div>
          <div>
            <label className="label" htmlFor="np2">{t('Repeat new password')}</label>
            <input id="np2" type="password" required minLength={8} className="input" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" />
          </div>
          <ErrorNote error={err} />
          <button className="btn-primary w-full" disabled={busy || !token}>{busy ? t('Saving…') : t('Change password')}</button>
        </form>
      )}
    </Shell>
  )
}

export function VerifyEmail() {
  const { t } = useT()
  const [params] = useSearchParams()
  const token = params.get('token') || ''
  const [state, setState] = useState({ loading: true })
  const ran = useRef(false)
  useEffect(() => {
    if (ran.current) return
    ran.current = true // the link is single-use, so call it exactly once
    api
      .verifyEmail(token)
      .then(() => setState({ ok: true }))
      .catch((error) => setState({ error }))
  }, [token])
  return (
    <Shell title="Email verification">
      <div className="mt-5">
        {state.loading ? (
          <Spinner label="Checking your link" />
        ) : state.ok ? (
          <div className="space-y-4">
            <p className="flex items-center gap-2 text-sm text-brand-800"><Icon.check className="h-4 w-4" /> {t('Your email is verified. You can now book consultations.')}</p>
            <Link to="/dashboard" className="btn-primary w-full">{t('Go to dashboard')}</Link>
          </div>
        ) : (
          <ErrorNote error={state.error} />
        )}
      </div>
    </Shell>
  )
}

export function Inbox() {
  const { t } = useT()
  const q = useAsync(() => api.demoInbox(), [])
  const mail = q.data?.mail || []
  // Turns the link inside a demo email into an in-app link.
  const linkOf = (text) => text.match(/#(\/[\w-]+\?token=[\w-]+)/)?.[1]
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-semibold tracking-tight">{t('Demo inbox')}</h1>
      <p className="mt-1 text-slate-600">{t('In this demo, emails are kept here instead of being sent. The real server sends them by email.')}</p>
      <div className="mt-6 space-y-3">
        {q.loading ? (
          <Spinner />
        ) : !mail.length ? (
          <Empty title="No emails yet">
            {t('Create an account or use “Forgot password” to see emails here.')} {t('Only emails that have an account in the demo (such as patient@demo.bhf) receive messages.')}
          </Empty>
        ) : (
          mail.map((m) => {
            const link = linkOf(m.text)
            return (
              <article key={m.id} className="card p-5" data-reveal>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold">{m.subject}</p>
                  <span className="text-xs text-slate-500">{ago(m.at)}</span>
                </div>
                <p className="text-xs text-slate-500">{t('To')}: {m.to}</p>
                <pre className="mt-3 whitespace-pre-wrap font-sans text-sm text-slate-700">{m.text.replace(/https?:\/\/\S+/g, '[link]')}</pre>
                {link && <Link to={link} className="btn-primary mt-4">{link.startsWith('/verify-email') ? t('Verify email') : t('Reset password')}</Link>}
              </article>
            )
          })
        )}
      </div>
    </div>
  )
}

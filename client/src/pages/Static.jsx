import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/ui'
import { useT } from '../lib/i18n'

const models = [
  ['Commission partner', 'Free listing for your doctors and new online patients.', 'A share of each consultation fee'],
  ['Subscription partner', 'Lower commission, featured placement and a reporting dashboard.', 'Fixed monthly fee'],
  ['Referral partner', 'Online patients referred to you for admission, tests or surgery.', 'Fee per successful referral'],
]

export function Hospitals() {
  const { t } = useT()
  const [sent, setSent] = useState(false)
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <div className="max-w-2xl">
        <span className="badge bg-brand-50 text-brand-800"><Icon.hospital className="h-3.5 w-3.5" /> {t('For hospitals and clinics')}</span>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">{t('Bring your doctors to patients across Bangladesh')}</h1>
        <p className="mt-3 text-slate-600">
          {t('Patients outside your city book your doctors online, pay in advance and consult by video. When they need to come in, they are referred to you. You manage everything from one hospital panel.')}
        </p>
      </div>
      <div className="mt-10 grid gap-5 md:grid-cols-3">
        {models.map(([title, d, p]) => (
          <div key={title} className="card p-6 transition-transform duration-300 hover:-translate-y-1" data-reveal>
            <h2 className="font-semibold">{t(title)}</h2>
            <p className="mt-2 text-sm text-slate-600">{t(d)}</p>
            <p className="mt-4 text-sm font-medium text-brand-800">{t(p)}</p>
          </div>
        ))}
      </div>
      <div className="mt-12 grid gap-8 md:grid-cols-2">
        <div>
          <h2 className="text-xl font-semibold">{t('How joining works')}</h2>
          <ol className="mt-4 space-y-4 text-sm text-slate-700">
            {[
              'We check your trade licence and DGHS licence.',
              'We sign a written agreement covering commission, payout timing and patient data confidentiality.',
              'You get a hospital admin account and add your doctors. Each doctor’s BMDC registration is verified separately.',
              'Later, your hospital system can sync schedules with BHF through our API.',
            ].map((s, i) => (
              <li key={i} className="flex gap-3">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#0f766e] text-xs font-semibold text-white">{i + 1}</span>
                {t(s)}
              </li>
            ))}
          </ol>
        </div>
        <div className="card p-6">
          {sent ? (
            <div className="py-8 text-center">
              <Icon.check className="mx-auto h-8 w-8 text-brand-700" />
              <p className="mt-3 font-semibold">{t('Thanks, we will be in touch.')}</p>
              <p className="mt-1 text-sm text-slate-500">{t('(Demo: nothing was sent.)')}</p>
            </div>
          ) : (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault()
                setSent(true)
              }}
            >
              <h2 className="font-semibold">{t('Talk to our partnerships team')}</h2>
              <div><label className="label" htmlFor="hn">{t('Hospital name')}</label><input id="hn" required className="input" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="label" htmlFor="cp">{t('Contact person')}</label><input id="cp" required className="input" /></div>
                <div><label className="label" htmlFor="ph">{t('Phone')}</label><input id="ph" required pattern="01[3-9][0-9]{8}" placeholder="01XXXXXXXXX" className="input" /></div>
              </div>
              <div><label className="label" htmlFor="dc">{t('Number of doctors')}</label><input id="dc" type="number" min={1} className="input" /></div>
              <button className="btn-primary w-full">{t('Request a call')}</button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}

const controls = [
  ['Accounts', [
    'Email verification and password reset use single-use links that expire; only a hash of each link is stored, and a reset signs you out everywhere.',
    'Passwords hashed with bcrypt (cost 12); never stored or logged in plain text.',
    'Account locks for 15 minutes after 5 wrong passwords; sign-in is rate limited.',
    'Short-lived access tokens kept in memory, plus a rotating refresh token in an httpOnly cookie.',
    'Nobody can register as an admin or hospital admin; those accounts are created by admins.',
  ]],
  ['Who can see what', [
    'Every request is checked on the server for role and ownership, not just hidden in the UI.',
    'A doctor sees only their own patients; a hospital sees only its own doctors and appointments.',
    'Other people’s records answer “not found”, so their ids cannot be confirmed.',
    'Suspending a user cuts off access at once, even if they are signed in.',
  ]],
  ['Payments', [
    'The fee always comes from the database. A price sent by the browser is rejected.',
    'Gateway confirmations are trusted only with a valid HMAC signature and a matching amount.',
    'Each confirmation is processed once, so a replayed message cannot confirm twice.',
    'Money is held in escrow and released only after the consultation; cancellations are refunded.',
    'With SSLCommerz, every payment is confirmed by asking the gateway’s validation API from our server; the browser redirect and the notification body are never trusted on their own.',
  ]],
  ['Medical files', [
    'Uploads are checked by their real file signature (PDF, PNG, JPEG only), not their name, and limited to 5 MB.',
    'Every file is encrypted with AES-256-GCM before it is stored.',
    'Only the patient and the doctor of the linked appointment can open a file, and every opening is logged.',
  ]],
  ['Bookings and calls', [
    'A database unique index makes double-booking of a slot impossible.',
    'Unpaid slot holds expire after 10 minutes; each patient can hold at most 3.',
    'Video rooms have random, unguessable names, shown only to the two participants near the start time.',
  ]],
  ['Platform', [
    'Strict input validation on every endpoint blocks NoSQL injection and unexpected fields.',
    'Security headers (Helmet), a Content Security Policy, and a CORS allowlist.',
    'Errors never expose stack traces. Sensitive actions are written to an audit log.',
    'Doctors are hidden until an admin checks their BMDC number on the official register.',
  ]],
]

export function Security() {
  const { t } = useT()
  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <span className="badge bg-brand-50 text-brand-800"><Icon.lock className="h-3.5 w-3.5" /> {t('Security & privacy')}</span>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight">{t('How BHF protects patients, doctors and money')}</h1>
      <p className="mt-3 text-slate-600">
        {t('Health records and payments are high-value targets. These controls are built into the API in this project and covered by automated tests.')}
      </p>
      <div className="mt-8 space-y-5">
        {controls.map(([title, items]) => (
          <section key={title} className="card p-6" data-reveal>
            <h2 className="font-semibold">{t(title)}</h2>
            <ul className="mt-3 space-y-2 text-sm text-slate-700">
              {items.map((i) => (
                <li key={i} className="flex gap-2"><Icon.check className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />{t(i)}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="mt-8 text-sm text-slate-500">
        {t('This public site is a demo that runs in your browser with sample data and no real payments. Before handling real patient data, the platform would also need a legal review under Bangladesh’s Personal Data Protection Ordinance 2025.')}
      </p>
    </div>
  )
}

export function NotFound() {
  const { t } = useT()
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <p className="text-5xl font-semibold text-brand-700">404</p>
      <p className="mt-3 text-slate-600">{t('This page does not exist.')}</p>
      <Link to="/" className="btn-primary mt-6">{t('Go home')}</Link>
    </div>
  )
}

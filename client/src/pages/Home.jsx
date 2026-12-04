import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { SPECIALTIES } from '../api/demoData'
import DoctorCard from '../components/DoctorCard'
import { Icon, useAsync } from '../components/ui'
import { num, taka } from '../lib/format'
import { useT } from '../lib/i18n'
import { delay } from '../lib/reveal'

const steps = [
  { icon: Icon.search, title: 'Find the right doctor', text: 'Search by specialty, hospital or district. Every doctor’s BMDC registration is checked before they appear.' },
  { icon: Icon.calendar, title: 'Book and pay safely', text: 'Pick a free slot and pay with bKash, Nagad or card. Your money is held until the consultation happens.' },
  { icon: Icon.video, title: 'Consult by video', text: 'Join a private video call from your phone or laptop. Audio-only works on weak internet.' },
  { icon: Icon.file, title: 'Get a digital prescription', text: 'Download it as a PDF. Pharmacies can check it is genuine with its verification code.' },
]

const trust = [
  { icon: Icon.shield, title: 'Verified doctors only', text: 'Admins match each BMDC number with the official register before approval.' },
  { icon: Icon.wallet, title: 'Escrow payments', text: 'Fees are held by the platform and released to the doctor only after the consultation. Cancel in time and get a full refund.' },
  { icon: Icon.lock, title: 'Private by design', text: 'Encrypted connections, role-based access, and a log of who opened which record.' },
]

export default function Home() {
  const { t } = useT()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const { data } = useAsync(() => api.listDoctors({}), [])
  const featured = (data?.doctors || []).slice(0, 3)

  return (
    <>
      <section className="relative overflow-hidden bg-gradient-to-b from-brand-50 to-slate-50">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 md:grid-cols-2 md:py-24">
          <div>
            <span className="badge bg-surface text-brand-800 ring-1 ring-brand-200">
              <Icon.shield className="h-3.5 w-3.5" /> {t('BMDC-verified doctors')}
            </span>
            <h1 className="mt-4 text-4xl font-bold leading-tight tracking-tight md:text-5xl">{t('See a specialist from anywhere in Bangladesh')}</h1>
            <p className="mt-4 max-w-lg text-lg text-slate-600">
              {t('BHF connects patients with trusted doctors and partner hospitals. Book a slot, pay securely and consult by video, without travelling to Dhaka or waiting in a queue.')}
            </p>
            <form
              className="mt-8 flex max-w-lg gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                navigate(`/doctors${q ? `?q=${encodeURIComponent(q)}` : ''}`)
              }}
            >
              <div className="relative flex-1">
                <Icon.search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input className="input h-12 pl-9" placeholder={t('Doctor name or specialty')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('Search')} />
              </div>
              <button className="btn-primary h-12 px-6">{t('Search')}</button>
            </form>
            <div className="mt-4 flex flex-wrap gap-2">
              {SPECIALTIES.slice(0, 6).map((s) => (
                <Link key={s} to={`/doctors?specialty=${encodeURIComponent(s)}`} className="badge bg-surface px-3 py-1 text-slate-700 ring-1 ring-slate-200 transition hover:ring-brand-300">
                  {t(s)}
                </Link>
              ))}
            </div>
          </div>
          <div className="relative hidden md:block">
            <div className="pointer-events-none absolute -inset-6 -z-0 rounded-[2rem] bg-brand-200/30 blur-3xl" aria-hidden="true" />
            <div className="card relative animate-float p-6 shadow-lg">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-full bg-brand-100 text-brand-800">
                  <Icon.video />
                </div>
                <div>
                  <p className="font-semibold">{t('Video consultation')}</p>
                  <p className="text-sm text-slate-500">{t('Today, 7:30 PM · 15 min')}</p>
                </div>
                <span className="badge ml-auto bg-brand-50 text-brand-800">{t('Confirmed')}</span>
              </div>
              <div className="mt-6 grid grid-cols-3 gap-3 text-center text-sm">
                {[
                  [10, 'Specialties'],
                  [3, 'Partner hospitals'],
                  [8, 'Districts'],
                ].map(([n, l]) => (
                  <div key={l} className="rounded-xl bg-slate-50 p-4">
                    <p className="text-2xl font-semibold text-brand-800">{num(n)}</p>
                    <p className="text-slate-500">{t(l)}</p>
                  </div>
                ))}
              </div>
              <div className="mt-6 rounded-xl border border-slate-200 p-4 text-sm">
                <p className="flex items-center gap-2 font-medium">
                  <Icon.wallet className="h-4 w-4 text-brand-700" /> {t('{amount} held safely', { amount: taka(600) })}
                </p>
                <p className="mt-1 text-slate-500">{t('Released to the doctor after your consultation. Full refund if you cancel before it starts.')}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="text-2xl font-semibold tracking-tight" data-reveal>{t('How it works')}</h2>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <div key={s.title} className="card p-5 transition-transform duration-300 hover:-translate-y-1" data-reveal style={delay(i, 90)}>
              <div className="flex items-center gap-3">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-50 text-brand-700">
                  <s.icon />
                </span>
                <span className="text-sm font-medium text-slate-400">{t('Step {n}', { n: num(i + 1) })}</span>
              </div>
              <h3 className="mt-4 font-semibold">{t(s.title)}</h3>
              <p className="mt-1 text-sm text-slate-600">{t(s.text)}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-surface py-16">
        <div className="mx-auto max-w-6xl px-4">
          <div className="flex items-end justify-between gap-4">
            <h2 className="text-2xl font-semibold tracking-tight">{t('Available doctors')}</h2>
            <Link to="/doctors" className="text-sm font-semibold text-brand-700 hover:text-brand-800">
              {t('See all →')}
            </Link>
          </div>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {featured.map((d, i) => (
              <DoctorCard key={d.id} d={d} index={i} />
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="text-2xl font-semibold tracking-tight" data-reveal>{t('Built on trust')}</h2>
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {trust.map((x, i) => (
            <div key={x.title} className="card p-6 transition-transform duration-300 hover:-translate-y-1" data-reveal style={delay(i, 90)}>
              <x.icon className="h-6 w-6 text-brand-700" />
              <h3 className="mt-3 font-semibold">{t(x.title)}</h3>
              <p className="mt-1 text-sm text-slate-600">{t(x.text)}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-20">
        <div data-reveal className="flex flex-col items-start justify-between gap-6 rounded-2xl bg-[#115e59] p-8 text-white md:flex-row md:items-center md:p-10">
          <div>
            <h2 className="text-2xl font-semibold">{t('Run a hospital or clinic?')}</h2>
            <p className="mt-2 max-w-xl text-[#ccfbf1]">{t('List your doctors, reach patients outside your city, and manage online appointments from one panel.')}</p>
          </div>
          <Link to="/hospitals" className="btn bg-white text-[#115e59] hover:bg-[#f0fdfa]">
            {t('Partner with BHF')}
          </Link>
        </div>
      </section>
    </>
  )
}

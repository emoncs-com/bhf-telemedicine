import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { api, isDemo } from '../api'
import { resetDemo } from '../api/demo'
import { useAuth } from '../lib/auth'
import { ago } from '../lib/format'
import { useT } from '../lib/i18n'
import { useReveal } from '../lib/reveal'
import { useTheme } from '../lib/theme'
import { Icon } from './ui'

export function Logo() {
  const { t } = useT()
  return (
    <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#0f766e] text-white">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
          <path d="M9.5 3h5v6.5H21v5h-6.5V21h-5v-6.5H3v-5h6.5z" />
        </svg>
      </span>
      <span className="text-lg">BHF</span>
      <span className="hidden text-xs font-normal text-slate-500 sm:inline">{t('Health, from home')}</span>
    </Link>
  )
}

function DemoBanner() {
  const { t } = useT()
  if (!isDemo) return null
  return (
    <div className="no-print bg-amber-50 text-amber-900">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs sm:text-sm">
        <span>
          <strong>{t('Portfolio demo.')}</strong> {t('Sample doctors and data, stored only in your browser. No real payments are taken.')}
        </span>
        <span className="flex items-center gap-4">
          <Link to="/inbox" className="flex items-center gap-1 underline underline-offset-2 hover:text-amber-700">
            <Icon.mail className="h-4 w-4" /> {t('Demo inbox')}
          </Link>
          <button
            className="underline underline-offset-2 hover:text-amber-700"
            onClick={() => {
              resetDemo()
              window.location.hash = '#/'
              window.location.reload()
            }}
          >
            {t('Reset demo data')}
          </button>
        </span>
      </div>
    </div>
  )
}

const iconBtn = 'grid h-10 w-10 place-items-center rounded-lg border border-slate-300 bg-surface text-slate-700 transition hover:bg-slate-50'

function ThemeToggle() {
  const { dark, toggle } = useTheme()
  const { t } = useT()
  return (
    <button onClick={toggle} className={iconBtn} aria-label={dark ? t('Switch to light theme') : t('Switch to dark theme')} title={dark ? t('Light theme') : t('Dark theme')}>
      <span key={dark ? 'moon' : 'sun'} className="animate-page">
        {dark ? <Icon.sun className="h-4 w-4" /> : <Icon.moon className="h-4 w-4" />}
      </span>
    </button>
  )
}

function LangToggle() {
  const { lang, toggle } = useT()
  return (
    <button
      onClick={toggle}
      className={`${iconBtn} w-auto px-3 text-sm font-semibold`}
      aria-label={lang === 'bn' ? 'Switch to English' : 'বাংলায় দেখুন'}
      title={lang === 'bn' ? 'English' : 'বাংলা'}
    >
      {lang === 'bn' ? 'EN' : 'বাং'}
    </button>
  )
}

function NotificationBell() {
  const { t } = useT()
  const navigate = useNavigate()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const [data, setData] = useState({ notifications: [], unread: 0 })
  const ref = useRef(null)

  const load = () => api.listNotifications().then(setData).catch(() => {})
  useEffect(() => {
    load()
    const id = setInterval(load, 30000)
    return () => clearInterval(id)
  }, [location.pathname])

  useEffect(() => {
    if (!open) return undefined
    const close = (e) => {
      if (!ref.current?.contains(e.target)) setOpen(false)
    }
    const esc = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} className={`${iconBtn} relative`} aria-label={t('Notifications')} aria-expanded={open}>
        <Icon.bell className="h-4 w-4" />
        {data.unread > 0 && (
          <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">{data.unread > 9 ? '9+' : data.unread}</span>
        )}
      </button>
      {open && (
        <div className="card animate-page absolute right-0 z-40 mt-2 w-80 overflow-hidden p-0 shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <p className="font-semibold">{t('Notifications')}</p>
            {data.unread > 0 && (
              <button className="text-xs font-medium text-brand-700" onClick={() => api.markAllNotificationsRead().then(load)}>
                {t('Mark all as read')}
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {data.notifications.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-slate-500">{t('No notifications yet')}</p>
            ) : (
              data.notifications.map((n) => (
                <button
                  key={n.id}
                  className={`flex w-full gap-3 border-b border-slate-100 px-4 py-3 text-left transition hover:bg-slate-50 ${n.read ? '' : 'bg-brand-50/60'}`}
                  onClick={async () => {
                    setOpen(false)
                    if (!n.read) await api.markNotificationRead(n.id).catch(() => {})
                    load()
                    if (n.link) navigate(n.link)
                  }}
                >
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read ? 'bg-transparent' : 'bg-brand-600'}`} />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{t(n.title)}</span>
                    {n.body && <span className="mt-0.5 line-clamp-2 block text-xs text-slate-500">{n.body}</span>}
                    <span className="mt-1 block text-xs text-slate-400">{ago(n.createdAt)}</span>
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}

const navCls = ({ isActive }) => `rounded-md px-3 py-2 text-sm font-medium ${isActive ? 'text-brand-800' : 'text-slate-600 hover:text-slate-900'}`

export default function Layout() {
  const { user, logout } = useAuth()
  const { t } = useT()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const mainRef = useRef(null)
  useReveal(mainRef, location.pathname)

  const links = (
    <>
      <NavLink to="/doctors" className={navCls} onClick={() => setOpen(false)}>{t('Find a doctor')}</NavLink>
      <NavLink to="/hospitals" className={navCls} onClick={() => setOpen(false)}>{t('For hospitals')}</NavLink>
      <NavLink to="/verify" className={navCls} onClick={() => setOpen(false)}>{t('Verify prescription')}</NavLink>
      <NavLink to="/security" className={navCls} onClick={() => setOpen(false)}>{t('Security')}</NavLink>
    </>
  )
  const signOut = async () => {
    setOpen(false)
    await logout()
    navigate('/')
  }

  return (
    <div className="flex min-h-screen flex-col">
      <DemoBanner />
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-surface/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4">
          <Logo />
          <nav className="hidden items-center gap-1 lg:flex">{links}</nav>
          <div className="flex items-center gap-2">
            <LangToggle />
            <ThemeToggle />
            {user && <NotificationBell />}
            <div className="hidden items-center gap-2 md:flex">
              {user ? (
                <>
                  <Link to="/dashboard" className="btn-primary">{t('Dashboard')}</Link>
                  <button className={iconBtn} onClick={signOut} aria-label={t('Sign out')} title={t('Sign out')}>
                    <Icon.logout className="h-4 w-4" />
                  </button>
                </>
              ) : (
                <>
                  <Link to="/login" className="btn-secondary">{t('Sign in')}</Link>
                  <Link to="/register" className="btn-primary">{t('Create account')}</Link>
                </>
              )}
            </div>
            <button onClick={() => setOpen((o) => !o)} aria-label={t('Menu')} className="grid h-10 w-10 place-items-center lg:hidden">
              {open ? <Icon.x /> : <Icon.menu />}
            </button>
          </div>
        </div>
        {open && (
          <div className="animate-page border-t border-slate-200 bg-surface px-4 py-3 lg:hidden">
            <nav className="flex flex-col">{links}</nav>
            <div className="mt-3 flex gap-2 md:hidden">
              {user ? (
                <>
                  <Link to="/dashboard" className="btn-primary flex-1" onClick={() => setOpen(false)}>{t('Dashboard')}</Link>
                  <button className="btn-secondary" onClick={signOut}>{t('Sign out')}</button>
                </>
              ) : (
                <>
                  <Link to="/login" className="btn-secondary flex-1" onClick={() => setOpen(false)}>{t('Sign in')}</Link>
                  <Link to="/register" className="btn-primary flex-1" onClick={() => setOpen(false)}>{t('Create account')}</Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>
      <main className="flex-1" ref={mainRef}>
        <div key={location.pathname} className="animate-page">
          <Outlet />
        </div>
      </main>
      <footer className="no-print border-t border-slate-200 bg-surface">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-sm text-slate-600 md:grid-cols-4">
          <div className="md:col-span-2">
            <Logo />
            <p className="mt-3 max-w-sm">
              {t('Consult BMDC-verified doctors and partner hospitals across Bangladesh by video. Telemedicine is not for emergencies: call 999 or go to the nearest hospital.')}
            </p>
          </div>
          <div>
            <p className="font-semibold text-slate-900">{t('Platform')}</p>
            <ul className="mt-3 space-y-2">
              <li><Link to="/doctors" className="hover:text-slate-900">{t('Find a doctor')}</Link></li>
              <li><Link to="/hospitals" className="hover:text-slate-900">{t('Partner with us')}</Link></li>
              <li><Link to="/verify" className="hover:text-slate-900">{t('Verify a prescription')}</Link></li>
            </ul>
          </div>
          <div>
            <p className="font-semibold text-slate-900">{t('Trust')}</p>
            <ul className="mt-3 space-y-2">
              <li><Link to="/security" className="hover:text-slate-900">{t('Security & privacy')}</Link></li>
              <li><a href="https://github.com/emoncs-com" className="hover:text-slate-900" target="_blank" rel="noreferrer">{t('Built by Emon Mahmud')}</a></li>
            </ul>
          </div>
        </div>
      </footer>
    </div>
  )
}

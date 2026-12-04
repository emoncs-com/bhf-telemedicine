import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { isDemo } from '../api'
import { resetDemo } from '../api/demo'
import { useAuth } from '../lib/auth'
import { Icon } from './ui'

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-700 text-white">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
          <path d="M9.5 3h5v6.5H21v5h-6.5V21h-5v-6.5H3v-5h6.5z" />
        </svg>
      </span>
      <span className="text-lg">BHF</span>
      <span className="hidden text-xs font-normal text-slate-500 sm:inline">Health, from home</span>
    </Link>
  )
}

function DemoBanner() {
  if (!isDemo) return null
  return (
    <div className="no-print bg-amber-50 text-amber-900">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs sm:text-sm">
        <span>
          <strong>Portfolio demo.</strong> Sample doctors and data, stored only in your browser. No real payments are taken.
        </span>
        <button
          className="underline underline-offset-2 hover:text-amber-700"
          onClick={() => {
            resetDemo()
            window.location.hash = '#/'
            window.location.reload()
          }}
        >
          Reset demo data
        </button>
      </div>
    </div>
  )
}

const navCls = ({ isActive }) => `rounded-md px-3 py-2 text-sm font-medium ${isActive ? 'text-brand-800' : 'text-slate-600 hover:text-slate-900'}`

export default function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const links = (
    <>
      <NavLink to="/doctors" className={navCls} onClick={() => setOpen(false)}>
        Find a doctor
      </NavLink>
      <NavLink to="/hospitals" className={navCls} onClick={() => setOpen(false)}>
        For hospitals
      </NavLink>
      <NavLink to="/verify" className={navCls} onClick={() => setOpen(false)}>
        Verify prescription
      </NavLink>
      <NavLink to="/security" className={navCls} onClick={() => setOpen(false)}>
        Security
      </NavLink>
    </>
  )
  return (
    <div className="flex min-h-screen flex-col">
      <DemoBanner />
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Logo />
          <nav className="hidden items-center gap-1 md:flex">{links}</nav>
          <div className="hidden items-center gap-2 md:flex">
            {user ? (
              <>
                <Link to="/dashboard" className="btn-primary">
                  Dashboard
                </Link>
                <button
                  className="btn-secondary"
                  onClick={async () => {
                    await logout()
                    navigate('/')
                  }}
                  aria-label="Sign out"
                >
                  <Icon.logout className="h-4 w-4" />
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn-secondary">
                  Sign in
                </Link>
                <Link to="/register" className="btn-primary">
                  Create account
                </Link>
              </>
            )}
          </div>
          <button className="md:hidden" onClick={() => setOpen((o) => !o)} aria-label="Menu">
            {open ? <Icon.x /> : <Icon.menu />}
          </button>
        </div>
        {open && (
          <div className="border-t border-slate-200 bg-white px-4 py-3 md:hidden">
            <nav className="flex flex-col">{links}</nav>
            <div className="mt-3 flex gap-2">
              {user ? (
                <>
                  <Link to="/dashboard" className="btn-primary flex-1" onClick={() => setOpen(false)}>
                    Dashboard
                  </Link>
                  <button
                    className="btn-secondary"
                    onClick={async () => {
                      setOpen(false)
                      await logout()
                      navigate('/')
                    }}
                  >
                    Sign out
                  </button>
                </>
              ) : (
                <>
                  <Link to="/login" className="btn-secondary flex-1" onClick={() => setOpen(false)}>
                    Sign in
                  </Link>
                  <Link to="/register" className="btn-primary flex-1" onClick={() => setOpen(false)}>
                    Create account
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
      <footer className="no-print border-t border-slate-200 bg-white">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-sm text-slate-600 md:grid-cols-4">
          <div className="md:col-span-2">
            <Logo />
            <p className="mt-3 max-w-sm">
              Consult BMDC-verified doctors and partner hospitals across Bangladesh by video. Telemedicine is not for emergencies: call <strong>999</strong> or go to the nearest hospital.
            </p>
          </div>
          <div>
            <p className="font-semibold text-slate-900">Platform</p>
            <ul className="mt-3 space-y-2">
              <li><Link to="/doctors" className="hover:text-slate-900">Find a doctor</Link></li>
              <li><Link to="/hospitals" className="hover:text-slate-900">Partner with us</Link></li>
              <li><Link to="/verify" className="hover:text-slate-900">Verify a prescription</Link></li>
            </ul>
          </div>
          <div>
            <p className="font-semibold text-slate-900">Trust</p>
            <ul className="mt-3 space-y-2">
              <li><Link to="/security" className="hover:text-slate-900">Security &amp; privacy</Link></li>
              <li><a href="https://github.com/emoncs-com" className="hover:text-slate-900" target="_blank" rel="noreferrer">Built by Emon Mahmud</a></li>
            </ul>
          </div>
        </div>
      </footer>
    </div>
  )
}

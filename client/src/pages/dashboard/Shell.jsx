import { useState } from 'react'
import { api } from '../../api'
import { Icon } from '../../components/ui'
import { useAuth } from '../../lib/auth'
import { useT } from '../../lib/i18n'

export const ROLE_LABEL = { patient: 'Patient', doctor: 'Doctor', hospital_admin: 'Hospital admin', admin: 'Platform admin' }

function VerifyBanner() {
  const { user } = useAuth()
  const { t } = useT()
  const [sent, setSent] = useState(false)
  if (!user || user.emailVerified) return null
  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      <p className="flex items-start gap-2">
        <Icon.mail className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{t('Please verify your email ({email}). You need a verified email to book consultations.', { email: user.email })}</span>
      </p>
      <button
        className="font-semibold underline underline-offset-2 disabled:no-underline disabled:opacity-70"
        disabled={sent}
        onClick={async () => {
          await api.resendVerification().catch(() => {})
          setSent(true)
        }}
      >
        {sent ? t('Link sent. Check your inbox.') : t('Resend link')}
      </button>
    </div>
  )
}

export function DashShell({ title, subtitle, tabs, tab, setTab, children, actions }) {
  const { user } = useAuth()
  const { t } = useT()
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500">{t('{role} dashboard', { role: t(ROLE_LABEL[user.role]) })}</p>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-1 text-slate-600">{subtitle}</p>}
        </div>
        {actions}
      </div>
      <VerifyBanner />
      {tabs && (
        <div className="mt-6 flex gap-1 overflow-x-auto border-b border-slate-200">
          {tabs.map(([k, l]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${tab === k ? 'border-brand-700 text-brand-800' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
            >
              {l}
            </button>
          ))}
        </div>
      )}
      <div className="mt-6 animate-page" key={tab}>{children}</div>
    </div>
  )
}

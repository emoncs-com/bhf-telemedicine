import { useAuth } from '../../lib/auth'

export const ROLE_LABEL = { patient: 'Patient', doctor: 'Doctor', hospital_admin: 'Hospital admin', admin: 'Platform admin' }

export function DashShell({ title, subtitle, tabs, tab, setTab, children, actions }) {
  const { user } = useAuth()
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500">{ROLE_LABEL[user.role]} dashboard</p>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-1 text-slate-600">{subtitle}</p>}
        </div>
        {actions}
      </div>
      {tabs && (
        <div className="mt-6 flex gap-1 overflow-x-auto border-b border-slate-200">
          {tabs.map(([k, l]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium ${tab === k ? 'border-brand-700 text-brand-800' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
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

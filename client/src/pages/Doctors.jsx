import { useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { DISTRICTS, SPECIALTIES } from '../api/demoData'
import DoctorCard from '../components/DoctorCard'
import { Empty, ErrorNote, Spinner, useAsync } from '../components/ui'

export default function Doctors() {
  const [params, setParams] = useSearchParams()
  const specialty = params.get('specialty') || ''
  const district = params.get('district') || ''
  const q = params.get('q') || ''
  const { data, error, loading } = useAsync(() => api.listDoctors({ specialty, district, q }), [specialty, district, q])

  const set = (k, v) => {
    const next = new URLSearchParams(params)
    if (v) next.set(k, v)
    else next.delete(k)
    setParams(next, { replace: true })
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-3xl font-semibold tracking-tight">Find a doctor</h1>
      <p className="mt-1 text-slate-600">All doctors listed here have a verified BMDC registration.</p>
      <div className="card mt-6 grid gap-3 p-4 md:grid-cols-4">
        <input className="input md:col-span-2" placeholder="Search by name or specialty" defaultValue={q} onChange={(e) => set('q', e.target.value.trim())} aria-label="Search" />
        <select className="input" value={specialty} onChange={(e) => set('specialty', e.target.value)} aria-label="Specialty">
          <option value="">All specialties</option>
          {SPECIALTIES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select className="input" value={district} onChange={(e) => set('district', e.target.value)} aria-label="District">
          <option value="">All districts</option>
          {DISTRICTS.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>
      <div className="mt-6">
        <ErrorNote error={error} />
        {loading && !data ? (
          <Spinner />
        ) : data?.doctors.length ? (
          <>
            <p className="mb-4 text-sm text-slate-500">{data.doctors.length} doctors</p>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {data.doctors.map((d, i) => (
                <DoctorCard key={d.id} d={d} index={i} />
              ))}
            </div>
          </>
        ) : (
          <Empty title="No doctors match these filters">Try another specialty or district.</Empty>
        )}
      </div>
    </div>
  )
}

import { Link } from 'react-router-dom'
import { num, taka } from '../lib/format'
import { useT } from '../lib/i18n'
import { delay } from '../lib/reveal'
import { Avatar, Icon } from './ui'

export default function DoctorCard({ d, index = 0 }) {
  const { t } = useT()
  return (
    <div className="card flex flex-col p-5 transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-lg" data-reveal style={delay(index)}>
      <div className="flex gap-4">
        <Avatar name={d.name} size="h-14 w-14" />
        <div className="min-w-0">
          <h3 className="truncate font-semibold">{d.name}</h3>
          <p className="text-sm text-brand-700">{t(d.specialty)}</p>
          <p className="mt-0.5 truncate text-xs text-slate-500">{d.degrees}</p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2 text-xs">
        {d.verified && (
          <span className="badge bg-brand-50 text-brand-800">
            <Icon.shield className="h-3.5 w-3.5" /> {t('BMDC verified')}
          </span>
        )}
        <span className="badge bg-slate-100 text-slate-700">{t('{n} yrs experience', { n: num(d.experienceYears) })}</span>
        {d.rating?.count > 0 && (
          <span className="badge bg-amber-50 text-amber-800">
            <Icon.star className="h-3.5 w-3.5" /> {num(d.rating.average.toFixed(1))} ({num(d.rating.count)})
          </span>
        )}
      </div>
      <p className="mt-3 flex items-center gap-1 text-xs text-slate-500">
        <Icon.pin className="h-3.5 w-3.5" />
        {d.hospital ? `${d.hospital.name}, ` : ''}
        {t(d.district)}
      </p>
      <div className="mt-auto flex items-center justify-between pt-5">
        <p>
          <span className="text-lg font-semibold">{taka(d.feeBdt)}</span>
          <span className="text-xs text-slate-500"> / {t('consultation')}</span>
        </p>
        <Link to={`/doctors/${d.id}`} className="btn-primary">
          {t('Book')}
        </Link>
      </div>
    </div>
  )
}

import { useRef, useState } from 'react'
import { api } from '../api'
import { fmtDay, num } from '../lib/format'
import { useT } from '../lib/i18n'
import { Empty, ErrorNote, Icon, Spinner, useAsync } from './ui'

const size = (b) => (b > 1024 * 1024 ? `${num((b / 1024 / 1024).toFixed(1))} MB` : `${num(Math.max(1, Math.round(b / 1024)))} KB`)

async function download(f, setErr) {
  try {
    const { blob, name } = await api.downloadFile(f.id)
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = name || f.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  } catch (e) {
    setErr(e)
  }
}

// Patient: upload and manage files (optionally attached to one appointment).
// Doctor: read-only list of the files a patient attached to their appointment.
export default function Files({ appointmentId, canUpload = false, canDelete = false, emptyText }) {
  const { t } = useT()
  const q = useAsync(() => api.listFiles(appointmentId), [appointmentId])
  const input = useRef(null)
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const files = q.data?.files || []

  async function onPick(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setErr(null)
    setBusy(true)
    try {
      await api.uploadFile(file, appointmentId)
      q.reload()
    } catch (ex) {
      setErr(ex)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3">
      {canUpload && (
        <div className="flex flex-wrap items-center gap-3">
          <input ref={input} type="file" accept="application/pdf,image/png,image/jpeg" className="hidden" onChange={onPick} />
          <button className="btn-secondary" disabled={busy} onClick={() => input.current?.click()}>
            <Icon.upload className="h-4 w-4" /> {busy ? t('Uploading…') : t('Upload report')}
          </button>
          <span className="text-xs text-slate-500">{t('PDF, PNG or JPEG. Files are encrypted and only your doctor can open them.')}</span>
        </div>
      )}
      <ErrorNote error={err || q.error} />
      {q.loading && !q.data ? (
        <Spinner />
      ) : !files.length ? (
        <Empty title="No files yet">{emptyText}</Empty>
      ) : (
        <ul className="card divide-y divide-slate-100">
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-3 p-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700"><Icon.file className="h-4 w-4" /></span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{f.name}</p>
                <p className="text-xs text-slate-500">{size(f.size)} · {fmtDay(f.createdAt, { day: 'numeric', month: 'short' })}</p>
              </div>
              <button className="text-sm font-medium text-brand-700" onClick={() => download(f, setErr)}>{t('Download')}</button>
              {canDelete && (
                <button
                  className="text-slate-400 hover:text-red-600"
                  aria-label={t('Delete')}
                  onClick={async () => {
                    if (!window.confirm(t('Delete this file?'))) return
                    await api.deleteFile(f.id).catch(setErr)
                    q.reload()
                  }}
                >
                  <Icon.trash className="h-4 w-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

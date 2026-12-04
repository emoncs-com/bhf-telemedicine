import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api'
import { ErrorNote, Icon, Spinner, StatusBadge, useAsync } from '../components/ui'
import { useAuth } from '../lib/auth'
import { fmtDateTime } from '../lib/format'

const blankMed = { name: '', dose: '', frequency: '', duration: '', note: '' }

function PrescriptionForm({ appointmentId, onDone }) {
  const [diagnosis, setDiagnosis] = useState('')
  const [meds, setMeds] = useState([{ ...blankMed }])
  const [tests, setTests] = useState('')
  const [advice, setAdvice] = useState('')
  const [followUpDays, setFollowUp] = useState('')
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const setMed = (i, k, v) => setMeds((m) => m.map((x, j) => (j === i ? { ...x, [k]: v } : x)))

  async function submit(e) {
    e.preventDefault()
    setErr(null)
    setBusy(true)
    try {
      const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v !== undefined))
      const r = await api.createPrescription(
        clean({
          appointmentId,
          diagnosis: diagnosis.trim(),
          medicines: meds.filter((m) => m.name.trim()).map(clean),
          tests: tests.split(',').map((t) => t.trim()).filter(Boolean),
          advice: advice.trim(),
          followUpDays: followUpDays ? Number(followUpDays) : undefined,
        })
      )
      onDone(r.prescription)
    } catch (ex) {
      setErr(ex)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      <div>
        <label className="label" htmlFor="dx">Diagnosis</label>
        <input id="dx" className="input" maxLength={500} value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} />
      </div>
      <div>
        <p className="label">Medicines</p>
        <div className="space-y-2">
          {meds.map((m, i) => (
            <div key={i} className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 p-2">
              <input className="input col-span-2" placeholder="Medicine and strength, e.g. Paracetamol 500 mg" value={m.name} onChange={(e) => setMed(i, 'name', e.target.value)} />
              <input className="input" placeholder="Dose (1 tablet)" value={m.dose} onChange={(e) => setMed(i, 'dose', e.target.value)} />
              <input className="input" placeholder="When (1+0+1)" value={m.frequency} onChange={(e) => setMed(i, 'frequency', e.target.value)} />
              <input className="input" placeholder="Duration (5 days)" value={m.duration} onChange={(e) => setMed(i, 'duration', e.target.value)} />
              <input className="input" placeholder="Note (after food)" value={m.note} onChange={(e) => setMed(i, 'note', e.target.value)} />
            </div>
          ))}
        </div>
        {meds.length < 20 && (
          <button type="button" className="mt-2 text-sm font-medium text-brand-700" onClick={() => setMeds((m) => [...m, { ...blankMed }])}>
            + Add medicine
          </button>
        )}
      </div>
      <div>
        <label className="label" htmlFor="tests">Tests (comma separated)</label>
        <input id="tests" className="input" placeholder="CBC, Blood sugar (fasting)" value={tests} onChange={(e) => setTests(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="advice">Advice</label>
        <textarea id="advice" rows={3} maxLength={1000} className="input" value={advice} onChange={(e) => setAdvice(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="fu">Follow-up after (days)</label>
        <input id="fu" type="number" min={0} max={365} className="input w-32" value={followUpDays} onChange={(e) => setFollowUp(e.target.value)} />
      </div>
      <ErrorNote error={err} />
      <button className="btn-primary w-full" disabled={busy}>{busy ? 'Saving…' : 'Issue prescription'}</button>
    </form>
  )
}

export default function Consult() {
  const { id } = useParams()
  const { user } = useAuth()
  const appt = useAsync(() => api.getAppointment(id), [id])
  const rxList = useAsync(() => (['patient', 'doctor'].includes(user.role) ? api.listPrescriptions() : Promise.resolve({ prescriptions: [] })), [id])
  const [room, setRoom] = useState(null)
  const [joinErr, setJoinErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const [doneMsg, setDoneMsg] = useState(null)

  if (appt.loading && !appt.data) return <Spinner />
  if (appt.error) return <div className="mx-auto max-w-3xl px-4 py-10"><ErrorNote error={appt.error} /></div>
  const a = appt.data.appointment
  const rx = rxList.data?.prescriptions.find((p) => p.appointment === a.id)
  const isDoctor = user.role === 'doctor'

  async function join() {
    setJoinErr(null)
    try {
      const r = await api.joinAppointment(a.id)
      setRoom(r.roomUrl)
    } catch (e) {
      setJoinErr(e)
    }
  }

  async function complete() {
    if (!window.confirm('Mark this consultation as complete? The fee will be released to you.')) return
    setBusy(true)
    try {
      await api.completeAppointment(a.id)
      setDoneMsg('Consultation completed. The fee has been released to your account.')
      appt.reload()
    } catch (e) {
      setJoinErr(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <Link to="/dashboard" className="text-sm text-slate-500 hover:text-slate-800">← Dashboard</Link>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Consultation with {isDoctor ? a.patient.name : a.doctor.name}</h1>
        <StatusBadge status={a.status} />
      </div>
      <p className="mt-1 text-slate-600">{fmtDateTime(a.startAt)}{a.reason ? ` · ${a.reason}` : ''}</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <div className="card overflow-hidden">
            {room ? (
              <>
                <iframe
                  title="Video consultation"
                  src={`${room}#config.prejoinPageEnabled=true`}
                  allow="camera; microphone; display-capture; fullscreen; autoplay"
                  className="aspect-video w-full bg-[#0f172a]"
                  referrerPolicy="no-referrer"
                />
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 p-3 text-xs text-slate-500">
                  <span>Private room, only shared with you and {isDoctor ? 'the patient' : 'your doctor'}.</span>
                  <a href={room} target="_blank" rel="noreferrer" className="font-medium text-brand-700">Open in a new tab ↗</a>
                </div>
              </>
            ) : (
              <div className="grid aspect-video place-items-center bg-[#0f172a] p-6 text-center text-white">
                <div>
                  <Icon.video className="mx-auto h-10 w-10 text-brand-200" />
                  <p className="mt-3 font-medium">{a.status === 'confirmed' ? 'Ready when you are' : 'This call is closed'}</p>
                  {a.status === 'confirmed' && <p className="mt-1 text-sm text-[#cbd5e1]">Your browser will ask for camera and microphone access.</p>}
                  {a.status === 'confirmed' && (
                    <button className="btn mt-5 bg-white text-[#0f172a] hover:bg-[#f1f5f9]" onClick={join}>
                      Join video call
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
          <div className="mt-3"><ErrorNote error={joinErr} /></div>
          {doneMsg && <p className="mt-3 rounded-lg bg-brand-50 p-3 text-sm text-brand-800">{doneMsg}</p>}
          <p className="mt-3 text-xs text-slate-500">The demo uses the free public Jitsi server, which limits embedded calls to a few minutes. A live deployment would use a dedicated video service.</p>
        </div>

        <div className="space-y-4 lg:col-span-2">
          {isDoctor ? (
            <>
              <div className="card p-5">
                <h2 className="font-semibold">Prescription</h2>
                <div className="mt-4">
                  {rx ? (
                    <Link to={`/prescriptions/${rx.id}`} className="btn-secondary w-full"><Icon.file className="h-4 w-4" /> View issued prescription</Link>
                  ) : ['confirmed', 'completed'].includes(a.status) ? (
                    <PrescriptionForm appointmentId={a.id} onDone={() => rxList.reload()} />
                  ) : (
                    <p className="text-sm text-slate-500">Not available for this appointment.</p>
                  )}
                </div>
              </div>
              {a.status === 'confirmed' && (
                <button className="btn-secondary w-full" disabled={busy} onClick={complete}>
                  <Icon.check className="h-4 w-4" /> Mark consultation complete
                </button>
              )}
            </>
          ) : (
            <div className="card p-5">
              <h2 className="font-semibold">Before you start</h2>
              <ul className="mt-3 space-y-2 text-sm text-slate-600">
                <li>• Sit somewhere quiet with good light.</li>
                <li>• Keep old prescriptions and test reports nearby.</li>
                <li>• If your internet is weak, turn off your camera to keep the audio clear.</li>
              </ul>
              {rx && (
                <Link to={`/prescriptions/${rx.id}`} className="btn-primary mt-5 w-full"><Icon.file className="h-4 w-4" /> Your prescription is ready</Link>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// Demo backend that runs entirely in the browser (localStorage), for the live portfolio site.
// It follows the same rules as the real API in /server so the app behaves the same way:
// role checks, BMDC approval, slot locking, server-side prices, escrow and refunds.
import { buildSeed, DEMO_PASSWORD } from './demoData'
import { isOfferedSlot, slotsForDate } from '../lib/slots'
import { ApiError } from './error'

const KEY = 'bhf_demo_v1'
const SESSION = 'bhf_demo_session'
const COMMISSION = 15
const HOLD_MIN = 10

const delay = (ms = 220) => new Promise((r) => setTimeout(r, ms))

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
function code(len = 10) {
  const bytes = crypto.getRandomValues(new Uint8Array(len))
  return [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join('')
}
const id = (p) => `${p}-${crypto.randomUUID().slice(0, 8)}`

let db = null
function load() {
  if (db) return db
  try {
    const raw = localStorage.getItem(KEY)
    db = raw ? JSON.parse(raw) : null
  } catch {
    db = null
  }
  if (!db || db.version !== 1) {
    db = buildSeed()
    save()
  }
  return db
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(db))
  } catch {
    /* storage full or blocked: keep working in memory */
  }
}

export function resetDemo() {
  db = buildSeed()
  save()
  sessionStorage.removeItem(SESSION)
}

function currentUser() {
  const d = load()
  const uid = sessionStorage.getItem(SESSION)
  const u = d.users.find((x) => x.id === uid)
  return u && u.status === 'active' ? u : null
}
function requireUser(...roles) {
  const u = currentUser()
  if (!u) throw new ApiError('Please sign in', 'unauthorized', 401)
  if (roles.length && !roles.includes(u.role)) throw new ApiError('You are not allowed to do this', 'forbidden', 403)
  return u
}
function logAudit(action, targetType, targetId, meta) {
  const u = currentUser()
  load().audit.unshift({ at: new Date().toISOString(), actor: u?.name, role: u?.role, action, target: targetType, targetId, meta })
  load().audit = load().audit.slice(0, 300)
}

const safeUser = (u) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role, status: u.status, hospital: u.hospital || null })

function publicDoctor(p) {
  const d = load()
  const u = d.users.find((x) => x.id === p.user)
  const h = d.hospitals.find((x) => x.id === p.hospital)
  return {
    id: p.id,
    name: u?.name,
    specialty: p.specialty,
    degrees: p.degrees,
    experienceYears: p.experienceYears,
    bio: p.bio,
    district: p.district,
    languages: p.languages,
    feeBdt: p.feeBdt,
    slotMinutes: p.slotMinutes,
    bmdcNumber: p.bmdcNumber,
    verified: p.verification?.status === 'approved',
    hospital: h ? { id: h.id, name: h.name } : null,
    rating: p.rating,
  }
}

function apptView(a) {
  const d = load()
  const pu = d.users.find((x) => x.id === a.patient)
  const doc = d.doctors.find((x) => x.id === a.doctor)
  const du = doc && d.users.find((x) => x.id === doc.user)
  return {
    id: a.id,
    patient: { id: a.patient, name: pu?.name },
    doctor: { id: a.doctor, name: du?.name, specialty: doc?.specialty },
    startAt: a.startAt,
    endAt: a.endAt,
    status: a.status,
    feeBdt: a.feeBdt,
    holdExpiresAt: a.status === 'pending_payment' ? a.holdExpiresAt : undefined,
    reason: a.reason,
  }
}

function rxView(p) {
  const d = load()
  const doc = d.doctors.find((x) => x.id === p.doctor)
  const du = doc && d.users.find((x) => x.id === doc.user)
  const pu = d.users.find((x) => x.id === p.patient)
  return {
    ...p,
    patient: { name: pu?.name },
    doctor: { name: du?.name, bmdcNumber: doc?.bmdcNumber, specialty: doc?.specialty, degrees: doc?.degrees },
  }
}

const myDoctor = (u) => load().doctors.find((p) => p.user === u.id)

// Same access rule as the server: patient, the doctor, that hospital's admin, or a platform admin.
function apptFor(u, apptId) {
  const a = load().appointments.find((x) => x.id === apptId)
  if (!a) throw new ApiError('Appointment not found', 'not_found', 404)
  const isPatient = u.role === 'patient' && a.patient === u.id
  const isDoctor = u.role === 'doctor' && myDoctor(u)?.id === a.doctor
  const isHospital = u.role === 'hospital_admin' && a.hospital === u.hospital
  const isAdmin = u.role === 'admin'
  if (!isPatient && !isDoctor && !isHospital && !isAdmin) throw new ApiError('Appointment not found', 'not_found', 404)
  return { a, isPatient, isDoctor, isAdmin }
}

function expireHolds() {
  const now = Date.now()
  for (const a of load().appointments) {
    if (a.status === 'pending_payment' && new Date(a.holdExpiresAt).getTime() <= now) a.status = 'expired'
  }
}

function refund(apptId) {
  const p = load().payments.find((x) => x.appointment === apptId && x.status === 'held')
  if (!p) return null
  p.status = 'refunded'
  p.refundedAt = new Date().toISOString()
  return p
}

function release(a) {
  const p = load().payments.find((x) => x.appointment === a.id && x.status === 'held')
  if (!p) return null
  const h = load().hospitals.find((x) => x.id === a.hospital)
  const pct = h ? h.commissionPercent : COMMISSION
  p.commissionBdt = Math.round((p.amountBdt * pct) / 100)
  p.payoutBdt = p.amountBdt - p.commissionBdt
  p.status = 'released'
  p.releasedAt = new Date().toISOString()
  return p
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const demoApi = {
  mode: 'demo',

  async login(email, password) {
    await delay()
    const d = load()
    const u = d.users.find((x) => x.email === String(email).trim().toLowerCase())
    const ok = u && (u.passwordHash ? u.passwordHash === (await sha256(`${u.id}:${password}`)) : password === DEMO_PASSWORD)
    if (!ok) throw new ApiError('Email or password is incorrect', 'bad_credentials', 401)
    if (u.status !== 'active') throw new ApiError('This account is suspended', 'inactive', 401)
    sessionStorage.setItem(SESSION, u.id)
    return { user: safeUser(u) }
  },

  async register(body) {
    await delay()
    const d = load()
    const email = String(body.email || '').trim().toLowerCase()
    if (!['patient', 'doctor'].includes(body.role)) throw new ApiError('Invalid role', 'validation_error', 400)
    if (!body.name || body.name.trim().length < 2) throw new ApiError('Please enter your name', 'validation_error', 400)
    if (!EMAIL.test(email)) throw new ApiError('Please enter a valid email', 'validation_error', 400)
    if (!/^(?=.*[A-Za-z])(?=.*\d).{8,128}$/.test(body.password || '')) throw new ApiError('Password needs 8+ characters with a letter and a number', 'validation_error', 400)
    if (body.consent !== true) throw new ApiError('You must accept the terms and privacy policy', 'validation_error', 400)
    if (d.users.some((x) => x.email === email)) throw new ApiError('An account with this email already exists', 'conflict', 409)
    const uid = id('u')
    const user = { id: uid, name: body.name.trim(), email, phone: body.phone, role: body.role, status: 'active' }
    user.passwordHash = await sha256(`${uid}:${body.password}`)
    if (body.role === 'doctor') {
      const doc = body.doctor || {}
      if (!/^[A-Za-z]?-?\d{3,7}$/.test(doc.bmdcNumber || '')) throw new ApiError('Invalid BMDC number', 'validation_error', 400)
      if (d.doctors.some((p) => p.bmdcNumber === doc.bmdcNumber)) throw new ApiError('This BMDC number is already registered', 'conflict', 409)
      d.doctors.push({
        id: id('d'),
        user: uid,
        bmdcNumber: doc.bmdcNumber,
        specialty: doc.specialty,
        degrees: doc.degrees,
        district: doc.district,
        feeBdt: Number(doc.feeBdt),
        experienceYears: 0,
        slotMinutes: 15,
        availability: [],
        languages: ['Bangla', 'English'],
        rating: { average: 0, count: 0 },
        verification: { status: 'pending' },
        createdAt: new Date().toISOString(),
      })
    }
    d.users.push(user)
    sessionStorage.setItem(SESSION, uid)
    logAudit('auth.register', 'User', uid, { role: user.role })
    save()
    return { user: safeUser(user) }
  },

  async logout() {
    sessionStorage.removeItem(SESSION)
  },

  async me() {
    const u = currentUser()
    return { user: u ? safeUser(u) : null }
  },

  async listDoctors({ specialty, district, q } = {}) {
    await delay(150)
    const d = load()
    let list = d.doctors.filter((p) => p.verification.status === 'approved' && d.users.find((u) => u.id === p.user)?.status === 'active')
    if (specialty) list = list.filter((p) => p.specialty === specialty)
    if (district) list = list.filter((p) => p.district === district)
    let out = list.map(publicDoctor)
    if (q) {
      const s = q.toLowerCase()
      out = out.filter((p) => p.name.toLowerCase().includes(s) || p.specialty.toLowerCase().includes(s))
    }
    return { doctors: out }
  },

  async getDoctor(docId) {
    await delay(120)
    const p = load().doctors.find((x) => x.id === docId && x.verification.status === 'approved')
    if (!p) throw new ApiError('Doctor not found', 'not_found', 404)
    return { doctor: publicDoctor(p) }
  },

  async getSlots(docId, date) {
    await delay(120)
    expireHolds()
    const d = load()
    const p = d.doctors.find((x) => x.id === docId && x.verification.status === 'approved')
    if (!p) throw new ApiError('Doctor not found', 'not_found', 404)
    const taken = new Set(
      d.appointments.filter((a) => a.doctor === p.id && ['pending_payment', 'confirmed'].includes(a.status)).map((a) => new Date(a.startAt).getTime())
    )
    const minStart = Date.now() + 30 * 60000
    return { slots: slotsForDate(p, date).map((s) => ({ startAt: s.toISOString(), available: s.getTime() >= minStart && !taken.has(s.getTime()) })) }
  },

  async getMyDoctorProfile() {
    const u = requireUser('doctor')
    const p = myDoctor(u)
    return { profile: { ...publicDoctor(p), availability: p.availability, verification: p.verification } }
  },

  async updateMyDoctorProfile(patch) {
    await delay()
    const u = requireUser('doctor')
    const p = myDoctor(u)
    const allowed = ['bio', 'degrees', 'experienceYears', 'district', 'feeBdt', 'slotMinutes', 'availability']
    for (const k of Object.keys(patch)) if (!allowed.includes(k)) throw new ApiError(`${k} cannot be changed here`, 'validation_error', 400)
    if (patch.feeBdt !== undefined && (patch.feeBdt < 100 || patch.feeBdt > 20000)) throw new ApiError('Fee must be between ৳100 and ৳20,000', 'validation_error', 400)
    Object.assign(p, patch)
    save()
    return this.getMyDoctorProfile()
  },

  async book({ doctorId, startAt, reason }) {
    await delay()
    const u = requireUser('patient')
    expireHolds()
    const d = load()
    const p = d.doctors.find((x) => x.id === doctorId && x.verification.status === 'approved')
    if (!p) throw new ApiError('Doctor not found', 'not_found', 404)
    const start = new Date(startAt)
    if (!isOfferedSlot(p, start)) throw new ApiError('This time is not in the doctor’s schedule', 'invalid_slot', 400)
    if (start.getTime() < Date.now() + 30 * 60000) throw new ApiError('Please book at least 30 minutes ahead', 'too_soon', 400)
    const holds = d.appointments.filter((a) => a.patient === u.id && a.status === 'pending_payment').length
    if (holds >= 3) throw new ApiError('Finish or cancel your unpaid bookings first', 'too_many_holds', 409)
    if (d.appointments.some((a) => a.doctor === p.id && a.startAt === start.toISOString() && ['pending_payment', 'confirmed'].includes(a.status))) {
      throw new ApiError('Someone just booked this slot. Please pick another.', 'slot_taken', 409)
    }
    const a = {
      id: id('a'),
      patient: u.id,
      doctor: p.id,
      hospital: p.hospital,
      startAt: start.toISOString(),
      endAt: new Date(start.getTime() + p.slotMinutes * 60000).toISOString(),
      status: 'pending_payment',
      feeBdt: p.feeBdt,
      holdExpiresAt: new Date(Date.now() + HOLD_MIN * 60000).toISOString(),
      reason: reason?.slice(0, 500),
      roomId: `bhf-${crypto.randomUUID()}`,
      createdAt: new Date().toISOString(),
    }
    d.appointments.push(a)
    logAudit('appointment.book', 'Appointment', a.id)
    save()
    return { appointment: apptView(a) }
  },

  async listAppointments() {
    await delay(150)
    const u = requireUser()
    expireHolds()
    const d = load()
    let list = d.appointments
    if (u.role === 'patient') list = list.filter((a) => a.patient === u.id)
    else if (u.role === 'doctor') list = list.filter((a) => a.doctor === myDoctor(u)?.id)
    else if (u.role === 'hospital_admin') list = list.filter((a) => a.hospital === u.hospital)
    return { appointments: [...list].sort((x, y) => new Date(y.startAt) - new Date(x.startAt)).map(apptView) }
  },

  async getAppointment(apptId) {
    const u = requireUser()
    expireHolds()
    return { appointment: apptView(apptFor(u, apptId).a) }
  },

  async getAppointmentPayment(apptId) {
    const u = requireUser()
    const { a } = apptFor(u, apptId)
    const p = load().payments.find((x) => x.appointment === a.id)
    return { payment: p ? { status: p.status, amountBdt: p.amountBdt, gateway: p.gateway, paidAt: p.paidAt } : null }
  },

  async joinAppointment(apptId) {
    await delay(150)
    const u = requireUser()
    const { a, isPatient, isDoctor } = apptFor(u, apptId)
    if (!isPatient && !isDoctor) throw new ApiError('Only the patient and the doctor can join the call', 'forbidden', 403)
    if (a.status !== 'confirmed') throw new ApiError('This appointment is not confirmed', 'not_confirmed', 400)
    const now = Date.now()
    if (now < new Date(a.startAt).getTime() - 10 * 60000) throw new ApiError('The call opens 10 minutes before the start time', 'too_early', 400)
    if (now > new Date(a.endAt).getTime() + 60 * 60000) throw new ApiError('This call has ended', 'too_late', 400)
    logAudit('appointment.join', 'Appointment', a.id)
    save()
    return { roomUrl: `https://meet.jit.si/${a.roomId}` }
  },

  async cancelAppointment(apptId) {
    await delay()
    const u = requireUser()
    const { a, isPatient, isDoctor, isAdmin } = apptFor(u, apptId)
    if (!isPatient && !isDoctor && !isAdmin) throw new ApiError('You are not allowed to do this', 'forbidden', 403)
    if (!['pending_payment', 'confirmed'].includes(a.status)) throw new ApiError('This appointment cannot be cancelled', 'bad_request', 400)
    if (isPatient && new Date(a.startAt).getTime() <= Date.now()) throw new ApiError('It is too late to cancel this appointment', 'too_late', 400)
    a.status = 'cancelled'
    a.cancelledBy = u.role
    const refunded = Boolean(refund(a.id))
    logAudit('appointment.cancel', 'Appointment', a.id, { refunded })
    save()
    return { appointment: apptView(a), refunded }
  },

  async completeAppointment(apptId) {
    await delay()
    const u = requireUser('doctor')
    const { a, isDoctor } = apptFor(u, apptId)
    if (!isDoctor) throw new ApiError('You are not allowed to do this', 'forbidden', 403)
    if (a.status !== 'confirmed') throw new ApiError('Only confirmed appointments can be completed', 'bad_request', 400)
    if (Date.now() < new Date(a.startAt).getTime()) throw new ApiError('The appointment has not started yet', 'too_early', 400)
    a.status = 'completed'
    const p = release(a)
    logAudit('appointment.complete', 'Appointment', a.id, { payoutBdt: p?.payoutBdt })
    save()
    return { appointment: apptView(a) }
  },

  async initiatePayment({ appointmentId, gateway }) {
    await delay()
    const u = requireUser('patient')
    expireHolds()
    const d = load()
    const a = d.appointments.find((x) => x.id === appointmentId && x.patient === u.id)
    if (!a) throw new ApiError('Appointment not found', 'not_found', 404)
    if (a.status !== 'pending_payment') throw new ApiError('This appointment does not need payment', 'bad_request', 400)
    let p = d.payments.find((x) => x.appointment === a.id)
    if (p && p.status !== 'initiated') throw new ApiError('Payment already processed', 'conflict', 409)
    if (!p) {
      p = { id: id('p'), appointment: a.id, patient: u.id, amountBdt: a.feeBdt, gateway, status: 'initiated', merchantTxnId: `BHF${code(14)}`, createdAt: new Date().toISOString() }
      d.payments.push(p)
    }
    p.gateway = gateway
    logAudit('payment.initiate', 'Payment', p.id, { amountBdt: p.amountBdt, gateway })
    save()
    return { merchantTxnId: p.merchantTxnId, amountBdt: p.amountBdt, currency: 'BDT' }
  },

  // Stands in for the gateway's signed server-to-server confirmation.
  async testPay({ merchantTxnId, outcome = 'success' }) {
    await delay(900)
    const u = requireUser('patient')
    expireHolds()
    const d = load()
    const p = d.payments.find((x) => x.merchantTxnId === merchantTxnId && x.patient === u.id)
    if (!p) throw new ApiError('Unknown transaction', 'not_found', 404)
    if (p.status !== 'initiated') return { status: p.status, duplicate: true }
    if (outcome === 'failed') {
      p.status = 'failed'
      save()
      return { status: 'failed' }
    }
    const a = d.appointments.find((x) => x.id === p.appointment)
    p.status = 'held'
    p.paidAt = new Date().toISOString()
    p.gatewayTxnId = `TEST-${code(12)}`
    if (a.status !== 'pending_payment') {
      p.status = 'refunded'
      p.refundedAt = new Date().toISOString()
      save()
      return { status: 'refunded', refunded: true }
    }
    a.status = 'confirmed'
    delete a.holdExpiresAt
    logAudit('payment.held', 'Payment', p.id, { amountBdt: p.amountBdt })
    save()
    return { status: 'held' }
  },

  async createPrescription(body) {
    await delay()
    const u = requireUser('doctor')
    const { a, isDoctor } = apptFor(u, body.appointmentId)
    if (!isDoctor) throw new ApiError('Appointment not found', 'not_found', 404)
    if (!['confirmed', 'completed'].includes(a.status)) throw new ApiError('Only for confirmed appointments', 'bad_request', 400)
    if (Date.now() < new Date(a.startAt).getTime()) throw new ApiError('You can write the prescription once the consultation starts', 'too_early', 400)
    const d = load()
    if (d.prescriptions.some((x) => x.appointment === a.id)) throw new ApiError('A prescription already exists for this appointment', 'conflict', 409)
    const meds = (body.medicines || []).filter((m) => m.name?.trim()).slice(0, 20)
    const rx = {
      id: id('rx'),
      appointment: a.id,
      patient: a.patient,
      doctor: a.doctor,
      diagnosis: body.diagnosis?.slice(0, 500),
      medicines: meds,
      tests: (body.tests || []).filter(Boolean).slice(0, 20),
      advice: body.advice?.slice(0, 1000),
      followUpDays: body.followUpDays,
      verifyCode: code(10),
      createdAt: new Date().toISOString(),
    }
    d.prescriptions.push(rx)
    logAudit('prescription.create', 'Prescription', rx.id)
    save()
    return { prescription: rxView(rx) }
  },

  async listPrescriptions() {
    await delay(150)
    const u = requireUser('patient', 'doctor')
    const d = load()
    const list = u.role === 'patient' ? d.prescriptions.filter((x) => x.patient === u.id) : d.prescriptions.filter((x) => x.doctor === myDoctor(u)?.id)
    return { prescriptions: [...list].sort((x, y) => new Date(y.createdAt) - new Date(x.createdAt)).map(rxView) }
  },

  async getPrescription(rxId) {
    const u = requireUser()
    const rx = load().prescriptions.find((x) => x.id === rxId)
    const mine = rx && ((u.role === 'patient' && rx.patient === u.id) || (u.role === 'doctor' && myDoctor(u)?.id === rx.doctor))
    if (!mine) throw new ApiError('Prescription not found', 'not_found', 404)
    logAudit('prescription.view', 'Prescription', rx.id)
    save()
    return { prescription: rxView(rx) }
  },

  async verifyPrescription(c) {
    await delay(300)
    const value = String(c || '').toUpperCase().trim()
    const rx = /^[A-Z2-9]{10}$/.test(value) && load().prescriptions.find((x) => x.verifyCode === value)
    if (!rx) throw new ApiError('Prescription not found', 'not_found', 404)
    const v = rxView(rx)
    return {
      valid: true,
      issuedAt: rx.createdAt,
      patientInitials: (v.patient.name || '').split(/\s+/).map((w) => `${w[0]}.`).join(' '),
      doctor: { name: v.doctor.name, bmdcNumber: v.doctor.bmdcNumber, specialty: v.doctor.specialty },
      medicines: rx.medicines,
    }
  },

  async hospitalOverview() {
    await delay(150)
    const u = requireUser('hospital_admin')
    const d = load()
    const h = d.hospitals.find((x) => x.id === u.hospital)
    const appts = d.appointments.filter((a) => a.hospital === h.id)
    const ids = new Set(appts.map((a) => a.id))
    return {
      hospital: { id: h.id, name: h.name, district: h.district, commissionPercent: h.commissionPercent },
      doctors: d.doctors.filter((p) => p.hospital === h.id).map(publicDoctor),
      upcoming: appts.filter((a) => a.status === 'confirmed' && new Date(a.startAt) >= new Date()).length,
      completed: appts.filter((a) => a.status === 'completed').length,
      payoutBdt: d.payments.filter((p) => ids.has(p.appointment) && p.status === 'released').reduce((s, p) => s + p.payoutBdt, 0),
    }
  },

  async adminStats() {
    await delay(150)
    requireUser('admin')
    const d = load()
    const released = d.payments.filter((p) => p.status === 'released')
    return {
      patients: d.users.filter((u) => u.role === 'patient').length,
      doctors: d.doctors.filter((p) => p.verification.status === 'approved').length,
      pendingDoctors: d.doctors.filter((p) => p.verification.status === 'pending').length,
      hospitals: d.hospitals.length,
      appointments: d.appointments.length,
      completed: d.appointments.filter((a) => a.status === 'completed').length,
      grossBdt: released.reduce((s, p) => s + p.amountBdt, 0),
      commissionBdt: released.reduce((s, p) => s + p.commissionBdt, 0),
    }
  },

  async adminDoctors(status) {
    await delay(150)
    requireUser('admin')
    const d = load()
    const list = d.doctors.filter((p) => !status || p.verification.status === status)
    return {
      doctors: list.map((p) => {
        const u = d.users.find((x) => x.id === p.user)
        return { ...publicDoctor(p), email: u?.email, phone: u?.phone, verification: p.verification, createdAt: p.createdAt }
      }),
    }
  },

  async adminReview(docId, decision, note) {
    await delay()
    requireUser('admin')
    const p = load().doctors.find((x) => x.id === docId)
    if (!p) throw new ApiError('Doctor not found', 'not_found', 404)
    p.verification = { status: decision === 'approve' ? 'approved' : 'rejected', reviewedAt: new Date().toISOString(), note }
    if (decision === 'approve' && !p.availability.length) p.availability = [0, 1, 2, 3, 4, 6].map((day) => ({ day, start: '17:00', end: '21:00' }))
    logAudit(`doctor.${decision}`, 'DoctorProfile', p.id, { note })
    save()
    return { ok: true }
  },

  async adminUsers() {
    await delay(150)
    requireUser('admin')
    return { users: load().users.map(safeUser) }
  },

  async adminSetUserStatus(userId, status) {
    await delay()
    const me = requireUser('admin')
    if (userId === me.id) throw new ApiError('You cannot change your own status', 'bad_request', 400)
    const u = load().users.find((x) => x.id === userId)
    if (!u) throw new ApiError('User not found', 'not_found', 404)
    u.status = status
    logAudit(`user.${status}`, 'User', u.id)
    save()
    return { user: safeUser(u) }
  },

  async adminPayments() {
    await delay(150)
    requireUser('admin')
    const d = load()
    return {
      payments: [...d.payments]
        .sort((x, y) => new Date(y.createdAt) - new Date(x.createdAt))
        .map((p) => ({ ...p, patient: d.users.find((u) => u.id === p.patient)?.name })),
    }
  },

  async adminRefund(apptId, reason, noShow) {
    await delay()
    const u = requireUser('admin')
    const { a } = apptFor(u, apptId)
    if (!reason || reason.trim().length < 3) throw new ApiError('Please give a reason', 'validation_error', 400)
    if (!['confirmed', 'completed'].includes(a.status)) throw new ApiError('Nothing to refund for this appointment', 'bad_request', 400)
    const p = refund(a.id)
    if (!p) throw new ApiError('Payment is not held (already released or refunded)', 'conflict', 409)
    a.status = noShow ? 'no_show' : 'cancelled'
    logAudit('payment.refund', 'Payment', p.id, { reason })
    save()
    return { ok: true }
  },

  async adminAudit() {
    await delay(150)
    requireUser('admin')
    return { logs: load().audit }
  },
}

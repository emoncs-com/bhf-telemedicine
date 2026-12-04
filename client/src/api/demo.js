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
  if (!db || db.version !== 2) {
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

const safeUser = (u) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role, status: u.status, hospital: u.hospital || null, emailVerified: Boolean(u.emailVerified) })

const APP = () => `${location.origin}${location.pathname}`
const fmtWhen = (d) => new Date(d).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })

// In the demo, emails land in an in-browser inbox (Demo inbox page) instead of being sent.
function sendMail(to, subject, text) {
  const d = load()
  d.mail.unshift({ id: id('m'), to, subject, text, at: new Date().toISOString() })
  d.mail = d.mail.slice(0, 50)
}

function notify(userId, { type, title, body, link, email = false }) {
  if (!userId) return
  const d = load()
  d.notifications.unshift({ id: id('n'), user: userId, type, title, body, link, createdAt: new Date().toISOString() })
  d.notifications = d.notifications.slice(0, 200)
  const u = d.users.find((x) => x.id === userId)
  if (email && u) sendMail(u.email, `BHF: ${title}`, `Hello ${u.name},\n\n${body || title}\n\nBHF`)
}

const doctorUser = (doctorId) => load().doctors.find((p) => p.id === doctorId)?.user

function makeToken(u, field, minutes) {
  const token = code(24)
  u[field] = { token, expiresAt: Date.now() + minutes * 60000 }
  return token
}

function sendVerification(u) {
  const token = makeToken(u, 'emailVerify', 24 * 60)
  sendMail(u.email, 'Confirm your email for BHF', `Hello ${u.name},\n\nPlease confirm your email address:\n${APP()}#/verify-email?token=${token}\n\nThis link works for 24 hours.`)
}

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
    forMember: a.forMember || null,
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
    const user = { id: uid, name: body.name.trim(), email, phone: body.phone, role: body.role, status: 'active', emailVerified: false, family: [] }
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
    sendVerification(user)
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

  async book({ doctorId, startAt, reason, forMemberId }) {
    await delay()
    const u = requireUser('patient')
    if (!u.emailVerified) throw new ApiError('Please verify your email before booking', 'email_unverified', 400)
    let forMember
    if (forMemberId) {
      const m = u.family.find((x) => x.id === forMemberId)
      if (!m) throw new ApiError('Family member not found', 'not_found', 404)
      forMember = { name: m.name, relation: m.relation }
    }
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
      forMember,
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
    const prev = a.status
    a.status = 'cancelled'
    a.cancelledBy = u.role
    const wasConfirmed = prev === 'confirmed'
    const refunded = Boolean(refund(a.id))
    logAudit('appointment.cancel', 'Appointment', a.id, { refunded })
    if (!isPatient) notify(a.patient, { type: 'cancelled', title: 'Appointment cancelled', body: `Your consultation on ${fmtWhen(a.startAt)} was cancelled${refunded ? ' and your payment will be refunded in full' : ''}.`, link: '/dashboard', email: true })
    if (!isDoctor && wasConfirmed) notify(doctorUser(a.doctor), { type: 'cancelled', title: 'Appointment cancelled', body: `The consultation on ${fmtWhen(a.startAt)} was cancelled.`, link: '/dashboard' })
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
    notify(a.patient, { type: 'completed', title: 'Consultation completed', body: 'How was your consultation? You can now rate your doctor.', link: '/dashboard' })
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
    return { merchantTxnId: p.merchantTxnId, amountBdt: p.amountBdt, currency: 'BDT', redirectUrl: `#/test-gateway/${p.merchantTxnId}` }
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
    notify(u.id, { type: 'confirmed', title: 'Appointment confirmed', body: `Your video consultation is booked for ${fmtWhen(a.startAt)}. You can join from your dashboard 10 minutes before.`, link: '/dashboard', email: true })
    notify(doctorUser(a.doctor), { type: 'booking', title: 'New appointment', body: `A patient booked your ${fmtWhen(a.startAt)} slot.`, link: '/dashboard' })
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
    notify(a.patient, { type: 'prescription', title: 'Your prescription is ready', body: 'Open it from your dashboard to download or print it.', link: `/prescriptions/${rx.id}`, email: true })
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
    notify(p.user, decision === 'approve'
      ? { type: 'approved', title: 'Your profile is approved', body: 'Patients can now find and book you on BHF.', link: '/dashboard', email: true }
      : { type: 'rejected', title: 'Your profile was not approved', body: note || 'Please contact BHF support.', link: '/dashboard', email: true })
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
    notify(a.patient, { type: 'refund', title: 'Payment refunded', body: `Your payment of ৳${p.amountBdt} is being refunded. Reason: ${reason}`, link: '/dashboard', email: true })
    save()
    return { ok: true }
  },

  async adminAudit() {
    await delay(150)
    requireUser('admin')
    return { logs: load().audit }
  },

  // ---------- Version 2 ----------

  async verifyEmail(token) {
    await delay()
    const d = load()
    const u = d.users.find((x) => x.emailVerify?.token === token && x.emailVerify.expiresAt > Date.now())
    if (!u) throw new ApiError('This link is invalid or has expired', 'token_invalid', 400)
    u.emailVerified = true
    delete u.emailVerify
    save()
    return { ok: true, user: safeUser(u) }
  },

  async resendVerification() {
    await delay()
    const u = requireUser()
    if (u.emailVerified) return { ok: true, alreadyVerified: true }
    sendVerification(u)
    save()
    return { ok: true }
  },

  async forgotPassword(email) {
    await delay(400)
    const u = load().users.find((x) => x.email === String(email).trim().toLowerCase() && x.status === 'active')
    if (u) {
      const token = makeToken(u, 'passwordReset', 30)
      sendMail(u.email, 'Reset your BHF password', `Hello ${u.name},\n\nUse this link to choose a new password:\n${APP()}#/reset-password?token=${token}\n\nIt works once, for 30 minutes. If you did not ask for this, ignore this email.`)
      save()
    }
    // The real server never reveals whether an account exists. The demo says so, because
    // its visitors are trying it out and need to know which addresses have accounts.
    return { ok: true, demoSent: Boolean(u) }
  },

  async resetPassword(token, password) {
    await delay()
    if (!/^(?=.*[A-Za-z])(?=.*\d).{8,128}$/.test(password || '')) throw new ApiError('Password needs 8+ characters with a letter and a number', 'validation_error', 400)
    const d = load()
    const u = d.users.find((x) => x.passwordReset?.token === token && x.passwordReset.expiresAt > Date.now())
    if (!u) throw new ApiError('This link is invalid or has expired', 'token_invalid', 400)
    u.passwordHash = await sha256(`${u.id}:${password}`)
    u.emailVerified = true
    delete u.passwordReset
    if (sessionStorage.getItem(SESSION) === u.id) sessionStorage.removeItem(SESSION)
    notify(u.id, { type: 'security', title: 'Your password was changed', body: 'If this was not you, contact BHF support right away.', email: true })
    save()
    return { ok: true }
  },

  async demoInbox() {
    await delay(120)
    return { mail: load().mail }
  },

  async listFamily() {
    const u = requireUser('patient')
    return { members: u.family }
  },

  async addFamily(body) {
    await delay()
    const u = requireUser('patient')
    if (u.family.length >= 8) throw new ApiError('You can add up to 8 family members', 'bad_request', 400)
    if (!body.name || body.name.trim().length < 2) throw new ApiError('Please enter a name', 'validation_error', 400)
    const m = { id: id('f'), name: body.name.trim().slice(0, 80), relation: body.relation, birthYear: body.birthYear || undefined, gender: body.gender || undefined }
    u.family.push(m)
    save()
    return { member: m }
  },

  async removeFamily(memberId) {
    await delay()
    const u = requireUser('patient')
    u.family = u.family.filter((m) => m.id !== memberId)
    save()
    return { ok: true }
  },

  async listDoctorReviews(doctorId) {
    await delay(120)
    return { reviews: load().reviews.filter((r) => r.doctor === doctorId && !r.hidden).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 30) }
  },

  async myReviews() {
    const u = requireUser('patient')
    return { reviews: load().reviews.filter((r) => r.patient === u.id).map((r) => ({ appointment: r.appointment, rating: r.rating })) }
  },

  async createReview({ appointmentId, rating, comment }) {
    await delay()
    const u = requireUser('patient')
    const d = load()
    const a = d.appointments.find((x) => x.id === appointmentId && x.patient === u.id)
    if (!a) throw new ApiError('Appointment not found', 'not_found', 404)
    if (a.status !== 'completed') throw new ApiError('You can review a doctor after the consultation is completed', 'bad_request', 400)
    if (d.reviews.some((r) => r.appointment === a.id)) throw new ApiError('You have already reviewed this consultation', 'conflict', 409)
    if (!(rating >= 1 && rating <= 5)) throw new ApiError('Please choose 1 to 5 stars', 'validation_error', 400)
    const parts = u.name.split(/\s+/)
    d.reviews.push({ id: id('rv'), appointment: a.id, patient: u.id, doctor: a.doctor, author: parts.length > 1 ? `${parts[0]} ${parts.at(-1)[0]}.` : parts[0], rating, comment: comment?.trim().slice(0, 500), createdAt: new Date().toISOString() })
    const doc = d.doctors.find((p) => p.id === a.doctor)
    const total = doc.rating.average * doc.rating.count + rating
    doc.rating = { average: Math.round((total / (doc.rating.count + 1)) * 10) / 10, count: doc.rating.count + 1 }
    notify(doc.user, { type: 'review', title: `New ${rating}-star review`, body: comment?.slice(0, 140), link: '/dashboard' })
    save()
    return { ok: true }
  },

  async listNotifications() {
    const u = currentUser()
    if (!u) return { notifications: [], unread: 0 }
    const d = load()
    // Reminder for consultations starting within the hour, sent once.
    const now = Date.now()
    for (const a of d.appointments) {
      const mine = a.patient === u.id || doctorUser(a.doctor) === u.id
      const t = new Date(a.startAt).getTime()
      if (mine && a.status === 'confirmed' && t > now && t - now <= 3600e3 && !a.reminderSent) {
        a.reminderSent = true
        notify(a.patient, { type: 'reminder', title: 'Consultation starts soon', body: `Your video consultation starts at ${fmtWhen(a.startAt)}.`, link: '/dashboard', email: true })
        notify(doctorUser(a.doctor), { type: 'reminder', title: 'Consultation starts soon', body: `You have a consultation at ${fmtWhen(a.startAt)}.`, link: '/dashboard' })
        save()
      }
    }
    const list = d.notifications.filter((n) => n.user === u.id).slice(0, 50)
    return { notifications: list.map((n) => ({ ...n, read: Boolean(n.readAt) })), unread: list.filter((n) => !n.readAt).length }
  },

  async markNotificationRead(nid) {
    const u = requireUser()
    const n = load().notifications.find((x) => x.id === nid && x.user === u.id)
    if (n && !n.readAt) n.readAt = new Date().toISOString()
    save()
    return { ok: true }
  },

  async markAllNotificationsRead() {
    const u = requireUser()
    for (const n of load().notifications) if (n.user === u.id && !n.readAt) n.readAt = new Date().toISOString()
    save()
    return { ok: true }
  },

  // Files: the demo keeps small files (up to 1 MB) in browser storage. The real API encrypts them on the server.
  async uploadFile(file, appointmentId) {
    await delay(400)
    const u = requireUser('patient')
    const d = load()
    if (file.size > 1024 * 1024) throw new ApiError('In the demo, files must be 1 MB or smaller (the real server allows 5 MB)', 'file_too_large', 400)
    const head = new Uint8Array(await file.slice(0, 8).arrayBuffer())
    const isPdf = String.fromCharCode(...head.slice(0, 5)) === '%PDF-'
    const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47
    const isJpg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff
    const mime = isPdf ? 'application/pdf' : isPng ? 'image/png' : isJpg ? 'image/jpeg' : null
    if (!mime) throw new ApiError('Only PDF, PNG or JPEG files are allowed', 'bad_type', 400)
    if (appointmentId && !d.appointments.some((a) => a.id === appointmentId && a.patient === u.id)) throw new ApiError('Appointment not found', 'not_found', 404)
    if (d.files.filter((f) => f.owner === u.id).length >= 10) throw new ApiError('File limit reached. Delete old files first.', 'bad_request', 400)
    const dataUrl = await new Promise((res, rej) => {
      const fr = new FileReader()
      fr.onload = () => res(fr.result)
      fr.onerror = rej
      fr.readAsDataURL(file)
    })
    const f = { id: id('file'), owner: u.id, appointment: appointmentId || null, name: file.name.replace(/[/\\]/g, '_').slice(0, 120), mime, size: file.size, dataUrl, createdAt: new Date().toISOString() }
    d.files.unshift(f)
    try {
      localStorage.setItem(KEY, JSON.stringify(d))
    } catch {
      d.files.shift()
      throw new ApiError('Browser storage is full. Delete a file or reset the demo.', 'storage_full', 400)
    }
    const { dataUrl: _, ...meta } = f
    return { file: meta }
  },

  async listFiles(appointmentId) {
    await delay(120)
    const u = requireUser()
    const d = load()
    let list
    if (appointmentId) {
      const { isPatient, isDoctor } = apptFor(u, appointmentId)
      if (!isPatient && !isDoctor) throw new ApiError('Appointment not found', 'not_found', 404)
      list = d.files.filter((f) => f.appointment === appointmentId)
    } else list = d.files.filter((f) => f.owner === u.id)
    return { files: list.map(({ dataUrl: _, ...meta }) => meta) }
  },

  async downloadFile(fileId) {
    const u = requireUser()
    const d = load()
    const f = d.files.find((x) => x.id === fileId)
    let ok = f && f.owner === u.id
    if (f && !ok && u.role === 'doctor' && f.appointment) {
      const a = d.appointments.find((x) => x.id === f.appointment)
      ok = a && myDoctor(u)?.id === a.doctor
    }
    if (!ok) throw new ApiError('File not found', 'not_found', 404)
    logAudit('file.view', 'MedicalFile', f.id)
    save()
    const blob = await (await fetch(f.dataUrl)).blob()
    return { blob, name: f.name }
  },

  async deleteFile(fileId) {
    await delay()
    const u = requireUser('patient')
    const d = load()
    const before = d.files.length
    d.files = d.files.filter((f) => !(f.id === fileId && f.owner === u.id))
    if (d.files.length === before) throw new ApiError('File not found', 'not_found', 404)
    save()
    return { ok: true }
  },

  async testGatewayInfo(merchantTxnId) {
    const u = requireUser('patient')
    const d = load()
    const p = d.payments.find((x) => x.merchantTxnId === merchantTxnId && x.patient === u.id)
    if (!p) throw new ApiError('Unknown transaction', 'not_found', 404)
    return { amountBdt: p.amountBdt, gateway: p.gateway, status: p.status, appointmentId: p.appointment, merchantTxnId }
  },
}

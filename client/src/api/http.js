// Client for the real API in /server. Used when VITE_API_URL is set at build time.
// The access token lives only in memory (not localStorage), so injected scripts cannot steal it
// from storage; the refresh token is an httpOnly cookie the page cannot read at all.
import { ApiError } from './error'

const BASE = import.meta.env.VITE_API_URL?.replace(/\/$/, '')
let accessToken = null

async function call(path, { method = 'GET', body, retry = true } = {}) {
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (res.status === 401 && retry && path !== '/auth/refresh' && path !== '/auth/login') {
    if (await refresh()) return call(path, { method, body, retry: false })
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(data.error?.message || 'Request failed', data.error?.code, res.status)
  return data
}

async function refresh() {
  try {
    const res = await fetch(`${BASE}/api/auth/refresh`, { method: 'POST', credentials: 'include', headers: { 'X-Requested-With': 'bhf' } })
    if (!res.ok) return false
    accessToken = (await res.json()).accessToken
    return true
  } catch {
    return false
  }
}

const qs = (o) => {
  const p = new URLSearchParams()
  Object.entries(o || {}).forEach(([k, v]) => v && p.set(k, v))
  const s = p.toString()
  return s ? `?${s}` : ''
}

export const httpApi = {
  mode: 'live',
  async login(email, password) {
    const r = await call('/auth/login', { method: 'POST', body: { email, password } })
    accessToken = r.accessToken
    return r
  },
  async register(body) {
    const r = await call('/auth/register', { method: 'POST', body })
    accessToken = r.accessToken
    return r
  },
  async logout() {
    await call('/auth/logout', { method: 'POST' }).catch(() => {})
    accessToken = null
  },
  async me() {
    if (!accessToken && !(await refresh())) return { user: null }
    return call('/auth/me')
  },
  listDoctors: (f) => call(`/doctors${qs(f)}`),
  getDoctor: (id) => call(`/doctors/${id}`),
  getSlots: (id, date) => call(`/doctors/${id}/slots${qs({ date })}`),
  getMyDoctorProfile: () => call('/doctors/me/profile'),
  updateMyDoctorProfile: (patch) => call('/doctors/me/profile', { method: 'PATCH', body: patch }),
  book: (body) => call('/appointments', { method: 'POST', body }),
  listAppointments: () => call('/appointments'),
  getAppointment: (id) => call(`/appointments/${id}`),
  getAppointmentPayment: (id) => call(`/appointments/${id}/payment`),
  joinAppointment: (id) => call(`/appointments/${id}/join`),
  cancelAppointment: (id) => call(`/appointments/${id}/cancel`, { method: 'POST' }),
  completeAppointment: (id) => call(`/appointments/${id}/complete`, { method: 'POST' }),
  initiatePayment: (body) => call('/payments/initiate', { method: 'POST', body }),
  testPay: (body) => call('/payments/test-gateway/pay', { method: 'POST', body }),
  createPrescription: (body) => call('/prescriptions', { method: 'POST', body }),
  listPrescriptions: () => call('/prescriptions'),
  getPrescription: (id) => call(`/prescriptions/${id}`),
  verifyPrescription: (code) => call(`/prescriptions/verify/${encodeURIComponent(code)}`),
  hospitalOverview: () => call('/hospital/overview'),
  adminStats: () => call('/admin/stats'),
  adminDoctors: (status) => call(`/admin/doctors${qs({ status })}`),
  adminReview: (id, decision, note) => call(`/admin/doctors/${id}/review`, { method: 'POST', body: { decision, ...(note ? { note } : {}) } }),
  adminUsers: () => call('/admin/users'),
  adminSetUserStatus: (id, status) => call(`/admin/users/${id}/status`, { method: 'POST', body: { status } }),
  adminPayments: () => call('/admin/payments'),
  adminRefund: (id, reason, noShow) => call(`/admin/appointments/${id}/refund`, { method: 'POST', body: { reason, noShow: Boolean(noShow) } }),
  adminAudit: () => call('/admin/audit'),
  verifyEmail: (token) => call('/auth/verify-email', { method: 'POST', body: { token } }),
  resendVerification: () => call('/auth/resend-verification', { method: 'POST' }),
  forgotPassword: (email) => call('/auth/forgot-password', { method: 'POST', body: { email } }),
  resetPassword: (token, password) => call('/auth/reset-password', { method: 'POST', body: { token, password } }),
  listFamily: () => call('/family'),
  addFamily: (body) => call('/family', { method: 'POST', body }),
  removeFamily: (id) => call(`/family/${id}`, { method: 'DELETE' }),
  listDoctorReviews: (id) => call(`/reviews/doctor/${id}`),
  myReviews: () => call('/reviews/mine'),
  createReview: (body) => call('/reviews', { method: 'POST', body }),
  listNotifications: () => call('/notifications'),
  markNotificationRead: (id) => call(`/notifications/${id}/read`, { method: 'POST' }),
  markAllNotificationsRead: () => call('/notifications/read-all', { method: 'POST' }),
  listFiles: (appointmentId) => call(`/files${qs({ appointmentId })}`),
  deleteFile: (id) => call(`/files/${id}`, { method: 'DELETE' }),
  async uploadFile(file, appointmentId) {
    const fd = new FormData()
    fd.append('file', file)
    if (appointmentId) fd.append('appointmentId', appointmentId)
    const send = () =>
      fetch(`${BASE}/api/files`, { method: 'POST', credentials: 'include', headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}, body: fd })
    let res = await send()
    if (res.status === 401 && (await refresh())) res = await send()
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new ApiError(data.error?.message || 'Upload failed', data.error?.code, res.status)
    return data
  },
  async downloadFile(id) {
    const send = () => fetch(`${BASE}/api/files/${id}/download`, { credentials: 'include', headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {} })
    let res = await send()
    if (res.status === 401 && (await refresh())) res = await send()
    if (!res.ok) throw new ApiError('File not found', 'not_found', res.status)
    const name = decodeURIComponent((res.headers.get('content-disposition') || '').split("''")[1] || 'file')
    return { blob: await res.blob(), name }
  },
  demoInbox: async () => ({ mail: [] }),
  testGatewayInfo: async () => {
    throw new ApiError('Not available', 'not_found', 404)
  },
}

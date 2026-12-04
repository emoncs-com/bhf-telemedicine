// Sample data for the demo. All people and hospitals are fictional.
export const DEMO_PASSWORD = 'Demo@1234'

export const DEMO_ACCOUNTS = [
  { role: 'patient', email: 'patient@demo.bhf', label: 'Patient' },
  { role: 'doctor', email: 'doctor@demo.bhf', label: 'Doctor' },
  { role: 'hospital_admin', email: 'hospital@demo.bhf', label: 'Hospital' },
  { role: 'admin', email: 'admin@demo.bhf', label: 'Admin' },
]

export const SPECIALTIES = [
  'Medicine',
  'Cardiology',
  'Gynecology',
  'Pediatrics',
  'Dermatology',
  'Psychiatry',
  'Orthopedics',
  'ENT',
  'Neurology',
  'Diabetes & Endocrinology',
]

export const DISTRICTS = ['Dhaka', 'Chattogram', 'Sylhet', 'Rajshahi', 'Khulna', 'Barishal', 'Rangpur', 'Mymensingh']

export const HOSPITALS = [
  { id: 'h1', name: 'Padma Specialized Hospital', district: 'Dhaka', licenseNumber: 'DGHS-DEMO-1001', commissionPercent: 12, status: 'active', departments: ['Medicine', 'Cardiology', 'Pediatrics', 'Gynecology'] },
  { id: 'h2', name: 'Karnaphuli Medical Centre', district: 'Chattogram', licenseNumber: 'DGHS-DEMO-2002', commissionPercent: 12, status: 'active', departments: ['Orthopedics', 'Neurology', 'ENT'] },
  { id: 'h3', name: 'Surma Care Hospital', district: 'Sylhet', licenseNumber: 'DGHS-DEMO-3003', commissionPercent: 10, status: 'active', departments: ['Dermatology', 'Psychiatry'] },
]

const evenings = [0, 1, 2, 3, 4, 6].map((day) => ({ day, start: '17:00', end: '22:00' }))
const mornings = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, start: '09:00', end: '13:00' }))
const allDay = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, start: '08:00', end: '23:45' }))

// [name, specialty, degrees, years, district, fee, hospital, availability, rating, count, bio]
const DOCTORS = [
  ['Dr. Farhana Rahman', 'Medicine', 'MBBS, FCPS (Medicine)', 12, 'Dhaka', 600, 'h1', allDay, 4.8, 312, 'Fever, diabetes, blood pressure and general adult health. Clear advice in Bangla and English.'],
  ['Dr. Mahbub Alam', 'Cardiology', 'MBBS, MD (Cardiology)', 18, 'Dhaka', 1200, 'h1', evenings, 4.9, 540, 'Chest pain, heart rhythm problems and follow-up after heart procedures.'],
  ['Dr. Nusrat Jahan', 'Gynecology', 'MBBS, FCPS (Gynae & Obs)', 14, 'Dhaka', 900, 'h1', evenings, 4.8, 421, 'Pregnancy care, menstrual problems and women’s health.'],
  ['Dr. Tanvir Hasan', 'Pediatrics', 'MBBS, DCH, MD (Pediatrics)', 10, 'Dhaka', 700, 'h1', mornings, 4.7, 288, 'Child fever, growth, nutrition and vaccination questions.'],
  ['Dr. Sabrina Karim', 'Dermatology', 'MBBS, DDV', 9, 'Sylhet', 700, 'h3', allDay, 4.6, 199, 'Acne, eczema, hair loss and skin allergy.'],
  ['Dr. Arif Chowdhury', 'Orthopedics', 'MBBS, MS (Orthopedics)', 16, 'Chattogram', 1000, 'h2', evenings, 4.7, 233, 'Back pain, joint pain, sports injuries and fracture follow-up.'],
  ['Dr. Rumana Sultana', 'Psychiatry', 'MBBS, MD (Psychiatry)', 11, 'Sylhet', 1000, 'h3', evenings, 4.9, 176, 'Anxiety, depression, sleep problems and stress. Confidential consultations.'],
  ['Dr. Kamrul Islam', 'ENT', 'MBBS, DLO, MS (ENT)', 13, 'Chattogram', 800, 'h2', mornings, 4.6, 154, 'Ear, nose and throat problems, sinusitis and hearing issues.'],
  ['Dr. Shirin Akter', 'Neurology', 'MBBS, MD (Neurology)', 15, 'Chattogram', 1200, 'h2', evenings, 4.8, 207, 'Headache, migraine, stroke follow-up and nerve problems.'],
  ['Dr. Imran Hossain', 'Diabetes & Endocrinology', 'MBBS, MD (Endocrinology)', 12, 'Rajshahi', 900, null, allDay, 4.7, 265, 'Diabetes, thyroid and hormone problems, with diet guidance.'],
  ['Dr. Laila Begum', 'Medicine', 'MBBS, MCPS (Medicine)', 20, 'Khulna', 500, null, mornings, 4.6, 390, 'General medicine for all ages, with a focus on older patients.'],
  ['Dr. Rezaul Karim', 'Pediatrics', 'MBBS, FCPS (Pediatrics)', 8, 'Rangpur', 600, null, evenings, 4.5, 98, 'Newborn care, child cough and cold, and feeding problems.'],
]

const PENDING = [
  ['Dr. Sohel Rana', 'Cardiology', 'MBBS, D-Card', 6, 'Barishal', 800, 'A-71234'],
  ['Dr. Mithila Das', 'Dermatology', 'MBBS, DDV', 4, 'Mymensingh', 600, 'A-82345'],
]

export function buildSeed(now = new Date()) {
  const users = []
  const doctors = []
  DOCTORS.forEach((d, i) => {
    const uid = `u-doc-${i + 1}`
    users.push({ id: uid, name: d[0], email: i === 0 ? 'doctor@demo.bhf' : `doctor${i + 1}@demo.bhf`, role: 'doctor', status: 'active' })
    doctors.push({
      id: `d${i + 1}`,
      user: uid,
      specialty: d[1],
      degrees: d[2],
      experienceYears: d[3],
      district: d[4],
      feeBdt: d[5],
      hospital: d[6],
      availability: d[7],
      slotMinutes: 15,
      rating: { average: d[8], count: d[9] },
      bio: d[10],
      languages: ['Bangla', 'English'],
      bmdcNumber: `A-${30210 + i * 137}`,
      verification: { status: 'approved', reviewedAt: '2026-11-01T10:00:00.000Z' },
      createdAt: '2026-10-20T10:00:00.000Z',
    })
  })
  PENDING.forEach((d, i) => {
    const uid = `u-pend-${i + 1}`
    users.push({ id: uid, name: d[0], email: `new.doctor${i + 1}@demo.bhf`, phone: `0171100000${i}`, role: 'doctor', status: 'active' })
    doctors.push({
      id: `dp${i + 1}`,
      user: uid,
      specialty: d[1],
      degrees: d[2],
      experienceYears: d[3],
      district: d[4],
      feeBdt: d[5],
      hospital: null,
      availability: evenings,
      slotMinutes: 15,
      rating: { average: 0, count: 0 },
      bio: '',
      languages: ['Bangla', 'English'],
      bmdcNumber: d[6],
      verification: { status: 'pending' },
      createdAt: new Date(now.getTime() - (i + 1) * 3600e3).toISOString(),
    })
  })
  users.push({ id: 'u-pat-1', name: 'Rahim Uddin', email: 'patient@demo.bhf', phone: '01711000111', role: 'patient', status: 'active' })
  users.push({ id: 'u-pat-2', name: 'Sumaiya Akter', email: 'sumaiya@demo.bhf', role: 'patient', status: 'active' })
  users.push({ id: 'u-hosp-1', name: 'Padma Hospital Desk', email: 'hospital@demo.bhf', role: 'hospital_admin', hospital: 'h1', status: 'active' })
  users.push({ id: 'u-admin-1', name: 'BHF Admin', email: 'admin@demo.bhf', role: 'admin', status: 'active' })

  // One consultation happening right now so the video call can be tried straight away.
  const q = 15 * 60000
  const nowSlot = new Date(Math.floor(now.getTime() / q) * q)
  const tomorrow = new Date(nowSlot.getTime() + 24 * 3600e3)
  const lastWeek = new Date(nowSlot.getTime() - 6 * 24 * 3600e3)
  const room = () => `bhf-demo-${crypto.randomUUID()}`
  const appointments = [
    { id: 'a1', patient: 'u-pat-1', doctor: 'd1', hospital: 'h1', startAt: nowSlot.toISOString(), endAt: new Date(nowSlot.getTime() + q).toISOString(), status: 'confirmed', feeBdt: 600, reason: 'Fever and headache for 3 days', roomId: room(), createdAt: lastWeek.toISOString() },
    { id: 'a2', patient: 'u-pat-1', doctor: 'd2', hospital: 'h1', startAt: tomorrow.toISOString(), endAt: new Date(tomorrow.getTime() + q).toISOString(), status: 'confirmed', feeBdt: 1200, reason: 'Follow-up on ECG report', roomId: room(), createdAt: lastWeek.toISOString() },
    { id: 'a3', patient: 'u-pat-1', doctor: 'd1', hospital: 'h1', startAt: lastWeek.toISOString(), endAt: new Date(lastWeek.getTime() + q).toISOString(), status: 'completed', feeBdt: 600, reason: 'Blood pressure check', roomId: room(), createdAt: lastWeek.toISOString() },
    { id: 'a4', patient: 'u-pat-2', doctor: 'd1', hospital: 'h1', startAt: new Date(nowSlot.getTime() + 2 * q).toISOString(), endAt: new Date(nowSlot.getTime() + 3 * q).toISOString(), status: 'confirmed', feeBdt: 600, reason: 'Diabetes follow-up', roomId: room(), createdAt: lastWeek.toISOString() },
  ]
  const payments = [
    { id: 'p1', appointment: 'a1', patient: 'u-pat-1', amountBdt: 600, gateway: 'bkash', status: 'held', merchantTxnId: 'BHFDEMO0000001', createdAt: lastWeek.toISOString(), paidAt: lastWeek.toISOString() },
    { id: 'p2', appointment: 'a2', patient: 'u-pat-1', amountBdt: 1200, gateway: 'nagad', status: 'held', merchantTxnId: 'BHFDEMO0000002', createdAt: lastWeek.toISOString(), paidAt: lastWeek.toISOString() },
    { id: 'p3', appointment: 'a3', patient: 'u-pat-1', amountBdt: 600, gateway: 'sslcommerz', status: 'released', commissionBdt: 72, payoutBdt: 528, merchantTxnId: 'BHFDEMO0000003', createdAt: lastWeek.toISOString(), paidAt: lastWeek.toISOString(), releasedAt: lastWeek.toISOString() },
    { id: 'p4', appointment: 'a4', patient: 'u-pat-2', amountBdt: 600, gateway: 'bkash', status: 'held', merchantTxnId: 'BHFDEMO0000004', createdAt: lastWeek.toISOString(), paidAt: lastWeek.toISOString() },
  ]
  const prescriptions = [
    {
      id: 'rx1',
      appointment: 'a3',
      patient: 'u-pat-1',
      doctor: 'd1',
      diagnosis: 'Stage 1 hypertension',
      medicines: [
        { name: 'Amlodipine 5 mg', dose: '1 tablet', frequency: '0+0+1', duration: '30 days', note: 'After dinner' },
        { name: 'Omeprazole 20 mg', dose: '1 capsule', frequency: '1+0+0', duration: '14 days', note: 'Before breakfast' },
      ],
      tests: ['Lipid profile', 'Serum creatinine'],
      advice: 'Less salt, walk 30 minutes a day, check blood pressure every morning and write it down.',
      followUpDays: 30,
      verifyCode: 'BHF7K2M9QX',
      createdAt: lastWeek.toISOString(),
    },
  ]
  for (const u of users) u.emailVerified = true
  users.find((u) => u.id === 'u-pat-1').family = [{ id: 'f1', name: 'Amena Begum', relation: 'parent', birthYear: 1958, gender: 'female' }]
  for (const u of users) u.family = u.family || []

  const reviewTexts = [
    ['Sumaiya A.', 5, 'Listened patiently and explained everything in Bangla. Very helpful.'],
    ['Karim H.', 5, 'Saved me a trip to Dhaka. The prescription was ready right after the call.'],
    ['Nadia R.', 4, 'Good advice, the call started a few minutes late.'],
  ]
  const reviews = []
  ;['d1', 'd2', 'd3'].forEach((doc, di) => {
    reviewTexts.forEach(([author, rating, comment], i) => {
      reviews.push({ id: `rv-${doc}-${i}`, doctor: doc, author, rating: di === 1 && i === 2 ? 5 : rating, comment, createdAt: new Date(now.getTime() - (i + 2 + di) * 86400e3).toISOString() })
    })
  })
  reviews.push({ id: 'rv-a3', appointment: 'a3', patient: 'u-pat-1', doctor: 'd1', author: 'Rahim U.', rating: 5, comment: 'Clear and kind. Blood pressure is under control now.', createdAt: lastWeek.toISOString() })

  const notifications = [
    { id: 'n1', user: 'u-pat-1', type: 'confirmed', title: 'Appointment confirmed', body: 'Your video consultation with Dr. Farhana Rahman is booked.', link: '/dashboard', createdAt: new Date(now.getTime() - 2 * 3600e3).toISOString() },
    { id: 'n2', user: 'u-pat-1', type: 'prescription', title: 'Your prescription is ready', body: 'Open it from your dashboard to download or print it.', link: '/prescriptions/rx1', createdAt: lastWeek.toISOString(), readAt: lastWeek.toISOString() },
    { id: 'n3', user: 'u-doc-1', type: 'booking', title: 'New appointment', body: 'A patient booked your slot for today.', link: '/dashboard', createdAt: new Date(now.getTime() - 3600e3).toISOString() },
    { id: 'n4', user: 'u-admin-1', type: 'pending', title: '2 doctors waiting for review', body: 'Check their BMDC registration and approve or reject.', link: '/dashboard', createdAt: new Date(now.getTime() - 1800e3).toISOString() },
  ]

  return { version: 2, users, doctors, hospitals: HOSPITALS, appointments, payments, prescriptions, reviews, notifications, mail: [], files: [], audit: [] }
}

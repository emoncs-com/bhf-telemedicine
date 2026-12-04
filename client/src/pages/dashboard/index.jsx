import { useAuth } from '../../lib/auth'
import AdminDash from './AdminDash'
import DoctorDash from './DoctorDash'
import HospitalDash from './HospitalDash'
import PatientDash from './PatientDash'

export default function Dashboard() {
  const { user } = useAuth()
  if (user.role === 'doctor') return <DoctorDash />
  if (user.role === 'hospital_admin') return <HospitalDash />
  if (user.role === 'admin') return <AdminDash />
  return <PatientDash />
}

import { useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import Layout from './components/Layout'
import { RequireAuth } from './lib/auth'
import { ForgotPassword, Inbox, Login, Register, ResetPassword, VerifyEmail } from './pages/Auth'
import Checkout, { TestGateway } from './pages/Checkout'
import Consult from './pages/Consult'
import Dashboard from './pages/dashboard'
import DoctorDetail from './pages/DoctorDetail'
import Doctors from './pages/Doctors'
import Home from './pages/Home'
import { PrescriptionView, Verify } from './pages/Prescription'
import { Hospitals, NotFound, Security } from './pages/Static'

function ScrollTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

export default function App() {
  return (
    <>
      <ScrollTop />
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="doctors" element={<Doctors />} />
          <Route path="doctors/:id" element={<DoctorDetail />} />
          <Route path="hospitals" element={<Hospitals />} />
          <Route path="security" element={<Security />} />
          <Route path="verify" element={<Verify />} />
          <Route path="verify/:code" element={<Verify />} />
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
          <Route path="forgot-password" element={<ForgotPassword />} />
          <Route path="reset-password" element={<ResetPassword />} />
          <Route path="verify-email" element={<VerifyEmail />} />
          <Route path="inbox" element={<Inbox />} />
          <Route path="test-gateway/:txn" element={<RequireAuth roles={['patient']}><TestGateway /></RequireAuth>} />
          <Route path="dashboard" element={<RequireAuth><Dashboard /></RequireAuth>} />
          <Route path="pay/:id" element={<RequireAuth roles={['patient']}><Checkout /></RequireAuth>} />
          <Route path="consult/:id" element={<RequireAuth><Consult /></RequireAuth>} />
          <Route path="prescriptions/:id" element={<RequireAuth roles={['patient', 'doctor']}><PrescriptionView /></RequireAuth>} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </>
  )
}

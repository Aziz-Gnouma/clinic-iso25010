import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, RequireAuth, useAuth } from './auth/AuthContext';
import { Layout } from './components/Layout';
import { ConfirmProvider, ToastProvider } from './components/overlays';
import { AdminPagesRoutes } from './routes';
import { AppointmentsPage } from './pages/AppointmentsPage';
import { BookAppointmentPage } from './pages/BookAppointmentPage';
import { DashboardPage } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import { MedicalRecordPage } from './pages/MedicalRecordPage';
import { PatientDetailPage } from './pages/PatientDetailPage';
import { PatientsPage } from './pages/PatientsPage';
import { PrescriptionDetailPage, PrescriptionsPage } from './pages/PrescriptionsPage';
import '@fontsource-variable/inter';
import './styles.css';

function Home() {
  const { user } = useAuth();
  return <Navigate to={user?.role === 'PATIENT' ? '/appointments' : '/dashboard'} replace />;
}

const STAFF = ['ADMIN', 'RECEPTIONIST', 'DOCTOR'] as const;

function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth><Layout /></RequireAuth>}>
        <Route index element={<Home />} />
        <Route path="dashboard" element={<RequireAuth roles={[...STAFF]}><DashboardPage /></RequireAuth>} />
        <Route path="patients" element={<RequireAuth roles={[...STAFF]}><PatientsPage /></RequireAuth>} />
        <Route path="patients/:id" element={<RequireAuth roles={[...STAFF]}><PatientDetailPage /></RequireAuth>} />
        <Route path="patients/:id/record" element={<RequireAuth roles={['DOCTOR']}><MedicalRecordPage /></RequireAuth>} />
        <Route path="my-record" element={<RequireAuth roles={['PATIENT']}><MedicalRecordPage /></RequireAuth>} />
        <Route path="appointments" element={<AppointmentsPage />} />
        <Route path="appointments/new" element={<RequireAuth roles={['ADMIN', 'RECEPTIONIST', 'PATIENT']}><BookAppointmentPage /></RequireAuth>} />
        <Route path="prescriptions" element={<PrescriptionsPage />} />
        <Route path="prescriptions/:id" element={<PrescriptionDetailPage />} />
        {AdminPagesRoutes()}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <ConfirmProvider>
            <App />
          </ConfirmProvider>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);

import { Navigate, Route, Routes } from 'react-router-dom';
import { RequireAuth, Shell } from './components/Shell';
import { AuthLayout } from './pages/auth/AuthLayout';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { CheckEmailPage } from './pages/auth/CheckEmailPage';
import { VerifyEmailPage } from './pages/auth/VerifyEmailPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { DoctorsPage } from './pages/DoctorsPage';
import { DoctorPage } from './pages/doctor/DoctorPage';
import { ConsultationsPage } from './pages/ConsultationsPage';
import { ConsultationRoom } from './pages/room/ConsultationRoom';
import { AccountPage } from './pages/AccountPage';
import { UsersPage } from './pages/admin/UsersPage';
import { StatsPage } from './pages/admin/StatsPage';
import { NotFoundPage } from './pages/NotFoundPage';

export default function App() {
  return (
    <Routes>
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/check-email" element={<CheckEmailPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
      </Route>

      <Route element={<Shell />}>
        <Route index element={<Navigate to="/doctors" replace />} />
        <Route path="/doctors" element={<DoctorsPage />} />
        <Route path="/doctors/:id" element={<DoctorPage />} />
        <Route element={<RequireAuth />}>
          <Route path="/consultations" element={<ConsultationsPage />} />
          <Route path="/consultations/:id" element={<ConsultationRoom />} />
          <Route path="/account" element={<AccountPage />} />
        </Route>
        <Route element={<RequireAuth roles={['admin']} />}>
          <Route path="/admin/users" element={<UsersPage />} />
          <Route path="/admin/stats" element={<StatsPage />} />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

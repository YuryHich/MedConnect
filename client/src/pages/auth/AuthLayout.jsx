import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { Icon } from '../../components/Icon';
import { useAuth } from '../../context/AuthContext';

const GUEST_ONLY = ['/login', '/register', '/forgot-password', '/check-email'];

export function AuthLayout() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  if (user && GUEST_ONLY.includes(pathname)) return <Navigate to="/doctors" replace />;

  return (
    <div className="auth">
      <aside className="auth__aside">
        <Link to="/doctors" className="brand brand--light"><span className="brand__mark">M</span>MedConnect</Link>
        <div className="auth__pitch">
          <p className="eyebrow eyebrow--light">Онлайн-консультации</p>
          <h2>Врач на связи — без очередей и дороги</h2>
          <ul className="auth__points">
            <li><Icon name="stethoscope" /> Проверенные специалисты и честные отзывы</li>
            <li><Icon name="calendar" /> Запись в свободное окно по расписанию врача</li>
            <li><Icon name="chat" /> Чат и видео в личной комнате консультации</li>
          </ul>
        </div>
        <p className="auth__foot">Курсовой проект · ИТиВП · 2026</p>
      </aside>
      <section className="auth__main">
        <Link to="/doctors" className="auth__back"><Icon name="arrowLeft" size={16} /> Каталог врачей</Link>
        <div className="auth__card">
          <Outlet />
        </div>
      </section>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Icon } from './Icon';
import { Monogram } from './ui';
import { useAuth } from '../context/AuthContext';
import { ROLE_LABELS } from '../lib/format';

function NavItem({ to, icon, children, end }) {
  return (
    <NavLink to={to} end={end} className={({ isActive }) => `nav__link${isActive ? ' is-active' : ''}`}>
      <Icon name={icon} />
      <span>{children}</span>
    </NavLink>
  );
}

export function Shell() {
  const { user, isAdmin, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => setOpen(false), [location.pathname]);

  useEffect(() => {
    document.body.classList.toggle('no-scroll', open);
    return () => document.body.classList.remove('no-scroll');
  }, [open]);

  const logout = () => {
    navigate('/login');
    signOut();
  };

  return (
    <div className={`shell${open ? ' shell--nav-open' : ''}`}>
      <header className="topbar">
        <button type="button" className="icon-btn topbar__menu" onClick={() => setOpen(true)} aria-label="Открыть меню">
          <Icon name="menu" size={22} />
        </button>
        <Link to="/doctors" className="brand brand--compact"><span className="brand__mark">M</span>MedConnect</Link>
      </header>

      <div className="scrim" onClick={() => setOpen(false)} aria-hidden="true" />

      <aside className="sidebar" aria-label="Навигация">
        <div className="sidebar__head">
          <Link to="/doctors" className="brand"><span className="brand__mark">M</span>MedConnect</Link>
          <button type="button" className="icon-btn sidebar__close" onClick={() => setOpen(false)} aria-label="Закрыть меню">
            <Icon name="close" />
          </button>
        </div>

        <nav className="nav">
          <p className="nav__section">Пациенту</p>
          <NavItem to="/doctors" icon="stethoscope">Каталог врачей</NavItem>
          {user && <NavItem to="/consultations" icon="calendar">Консультации</NavItem>}
          {user?.doctorId && (
            <>
              <p className="nav__section">Врачу</p>
              <NavItem to={`/doctors/${user.doctorId}`} icon="edit">Моя карточка</NavItem>
            </>
          )}
          {isAdmin && (
            <>
              <p className="nav__section">Администрирование</p>
              <NavItem to="/admin/users" icon="users">Пользователи</NavItem>
              <NavItem to="/admin/stats" icon="chart">Статистика</NavItem>
            </>
          )}
        </nav>

        <div className="sidebar__foot">
          {user ? (
            <>
              <NavLink to="/account" className={({ isActive }) => `account-chip${isActive ? ' is-active' : ''}`}>
                <Monogram name={user.fullName || user.email} size="sm" />
                <span className="account-chip__text">
                  <strong>{user.fullName || user.email}</strong>
                  <small>{ROLE_LABELS[user.role]}</small>
                </span>
              </NavLink>
              <button type="button" className="nav__link nav__logout" onClick={logout}>
                <Icon name="logout" /><span>Выйти</span>
              </button>
            </>
          ) : (
            <div className="sidebar__guest">
              <Link to="/login" className="btn btn--light btn--block"><Icon name="login" /> Войти</Link>
              <Link to="/register" className="btn btn--outline-light btn--block">Регистрация</Link>
            </div>
          )}
        </div>
      </aside>

      <main className="main" id="main">
        <Outlet />
      </main>
    </div>
  );
}

export function RequireAuth({ roles, children }) {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/doctors" replace />;
  return children || <Outlet />;
}

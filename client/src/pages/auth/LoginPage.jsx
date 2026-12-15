import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { login, resendVerification } from '../../api';
import { Field, Notice } from '../../components/ui';
import { PasswordInput } from '../../components/PasswordInput';
import { useAuth } from '../../context/AuthContext';
import { useLimits } from '../../context/ConfigContext';
import { useToast } from '../../context/ToastContext';
import * as v from '../../lib/validation';

const DEMO = [
  { label: 'Администратор', email: 'admin@medconnect.by', password: 'Admin123!' },
  { label: 'Врач', email: 'doctor@medconnect.by', password: 'Doctor123!' },
  { label: 'Пациент', email: 'patient@medconnect.by', password: 'Patient123!' },
];

export function LoginPage() {
  const { signIn, sessionNote } = useAuth();
  const limits = useLimits();
  const notify = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState(null);
  const [busy, setBusy] = useState(false);

  const set = (field) => (event) => {
    setForm((prev) => ({ ...prev, [field]: event.target.value }));
    setErrors((prev) => ({ ...prev, [field]: null }));
  };

  const submit = async (event) => {
    event.preventDefault();
    const next = { email: v.email(form.email, limits), password: form.password ? null : 'Укажите пароль' };
    setErrors(next);
    if (v.hasErrors(next)) return;
    setBusy(true);
    setFailure(null);
    try {
      const session = await login({ email: form.email.trim(), password: form.password });
      signIn(session.token, session.user);
      notify(`Здравствуйте, ${session.user.fullName || session.user.email}`);
      navigate(location.state?.from || '/doctors', { replace: true });
    } catch (err) {
      setFailure(err);
      if (err.details) setErrors(err.details);
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    try {
      await resendVerification(form.email.trim());
      navigate(`/check-email?email=${encodeURIComponent(form.email.trim())}`);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <form className="form" onSubmit={submit} noValidate>
      <header className="form__header">
        <h1 className="form__title">Вход</h1>
        <p className="form__lead">Нет аккаунта? <Link to="/register">Зарегистрируйтесь</Link></p>
      </header>

      {sessionNote && !failure && <Notice tone="warning">{sessionNote}</Notice>}
      {failure && (
        <Notice tone="error">
          {failure.message}
          {failure.code === 'EMAIL_NOT_VERIFIED' && (
            <button type="button" className="link-btn" onClick={resend}>Отправить письмо ещё раз</button>
          )}
        </Notice>
      )}

      <Field label="Почта" htmlFor="login-email" error={errors.email}>
        <input id="login-email" className="input" type="email" autoComplete="email" value={form.email}
          onChange={set('email')} aria-invalid={Boolean(errors.email) || undefined} maxLength={limits.MAX_EMAIL} />
      </Field>
      <Field label="Пароль" htmlFor="login-password" error={errors.password}>
        <PasswordInput id="login-password" value={form.password} onChange={set('password')}
          invalid={Boolean(errors.password)} maxLength={limits.MAX_PASSWORD} />
      </Field>
      <div className="form__row-end">
        <Link to="/forgot-password" className="muted-link">Забыли пароль?</Link>
      </div>
      <button className="btn btn--primary btn--block btn--lg" disabled={busy}>{busy ? 'Входим…' : 'Войти'}</button>

      <details className="demo">
        <summary>Демо-доступ для проверки</summary>
        <div className="demo__list">
          {DEMO.map((account) => (
            <button key={account.email} type="button" className="demo__item"
              onClick={() => { setForm({ email: account.email, password: account.password }); setErrors({}); }}>
              <strong>{account.label}</strong>
              <span>{account.email}</span>
            </button>
          ))}
        </div>
      </details>
    </form>
  );
}

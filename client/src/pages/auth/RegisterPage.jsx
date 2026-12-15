import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { register } from '../../api';
import { Field, Notice } from '../../components/ui';
import { PasswordInput } from '../../components/PasswordInput';
import { useLimits } from '../../context/ConfigContext';
import * as v from '../../lib/validation';

export function RegisterPage() {
  const limits = useLimits();
  const navigate = useNavigate();
  const [form, setForm] = useState({ fullName: '', email: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState(null);
  const [busy, setBusy] = useState(false);

  const set = (field) => (event) => {
    setForm((prev) => ({ ...prev, [field]: event.target.value }));
    setErrors((prev) => ({ ...prev, [field]: null }));
  };

  const validate = () => ({
    fullName: v.personName(form.fullName, limits),
    email: v.email(form.email, limits),
    password: v.password(form.password, limits),
    confirm: form.confirm !== form.password ? 'Пароли не совпадают' : null,
  });

  const submit = async (event) => {
    event.preventDefault();
    const next = validate();
    setErrors(next);
    if (v.hasErrors(next)) return;
    setBusy(true);
    setFailure(null);
    try {
      const result = await register({
        fullName: form.fullName.replace(/\s+/g, ' ').trim(),
        email: form.email.trim(),
        password: form.password,
      });
      navigate(`/check-email?email=${encodeURIComponent(result.email)}`, { state: { mailSent: result.mailSent } });
    } catch (err) {
      setFailure(err);
      if (err.details) setErrors(err.details);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="form" onSubmit={submit} noValidate>
      <header className="form__header">
        <h1 className="form__title">Регистрация</h1>
        <p className="form__lead">Уже есть аккаунт? <Link to="/login">Войдите</Link></p>
      </header>

      {failure && (
        <Notice tone="error">
          {failure.message}
          {failure.code === 'EMAIL_UNVERIFIED' && (
            <Link className="link-btn" to={`/check-email?email=${encodeURIComponent(form.email.trim())}`}>Отправить письмо повторно</Link>
          )}
          {failure.code === 'EMAIL_TAKEN' && <Link className="link-btn" to="/forgot-password">Восстановить пароль</Link>}
        </Notice>
      )}

      <Field label="Имя и фамилия" htmlFor="reg-name" error={errors.fullName}>
        <input id="reg-name" className="input" autoComplete="name" value={form.fullName} onChange={set('fullName')}
          maxLength={limits.MAX_FULL_NAME} placeholder="Иван Петров" aria-invalid={Boolean(errors.fullName) || undefined} />
      </Field>
      <Field label="Почта" htmlFor="reg-email" error={errors.email} hint="На неё придёт ссылка для подтверждения">
        <input id="reg-email" className="input" type="email" autoComplete="email" value={form.email} onChange={set('email')}
          maxLength={limits.MAX_EMAIL} aria-invalid={Boolean(errors.email) || undefined} />
      </Field>
      <Field label="Пароль" htmlFor="reg-password" error={errors.password}
        hint={`От ${limits.MIN_PASSWORD} символов, буквы и цифры`}>
        <PasswordInput id="reg-password" autoComplete="new-password" value={form.password} onChange={set('password')}
          invalid={Boolean(errors.password)} maxLength={limits.MAX_PASSWORD} />
      </Field>
      <Field label="Пароль ещё раз" htmlFor="reg-confirm" error={errors.confirm}>
        <PasswordInput id="reg-confirm" autoComplete="new-password" value={form.confirm} onChange={set('confirm')}
          invalid={Boolean(errors.confirm)} maxLength={limits.MAX_PASSWORD} />
      </Field>
      <button className="btn btn--primary btn--block btn--lg" disabled={busy}>{busy ? 'Создаём аккаунт…' : 'Создать аккаунт'}</button>
      <p className="form__fine">Все новые аккаунты — пациенты. Роль врача выдаёт администратор.</p>
    </form>
  );
}

import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { resetPassword } from '../../api';
import { Field, Notice } from '../../components/ui';
import { PasswordInput } from '../../components/PasswordInput';
import { useAuth } from '../../context/AuthContext';
import { useLimits } from '../../context/ConfigContext';
import { useToast } from '../../context/ToastContext';
import * as v from '../../lib/validation';

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const limits = useLimits();
  const notify = useToast();
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    const next = {
      password: v.password(form.password, limits),
      confirm: form.confirm !== form.password ? 'Пароли не совпадают' : null,
    };
    setErrors(next);
    if (v.hasErrors(next)) return;
    setBusy(true);
    setFailure('');
    try {
      const result = await resetPassword({ token, password: form.password });
      if (user) signOut();
      notify(result.message);
      navigate('/login', { replace: true });
    } catch (err) {
      setFailure(err.message);
      if (err.details?.password) setErrors({ password: err.details.password });
    } finally {
      setBusy(false);
    }
  };

  if (!token) {
    return (
      <div className="form form--center">
        <h1 className="form__title">Нет кода в ссылке</h1>
        <p className="form__lead">Откройте ссылку из письма целиком или запросите новую.</p>
        <Link to="/forgot-password" className="btn btn--primary btn--block">Запросить ссылку</Link>
      </div>
    );
  }

  return (
    <form className="form" onSubmit={submit} noValidate>
      <header className="form__header">
        <h1 className="form__title">Новый пароль</h1>
        <p className="form__lead">После смены пароля все открытые сеансы завершатся.</p>
      </header>
      {failure && (
        <Notice tone="error">{failure} <Link className="link-btn" to="/forgot-password">Запросить новую ссылку</Link></Notice>
      )}
      <Field label="Новый пароль" htmlFor="reset-password" error={errors.password}
        hint={`От ${limits.MIN_PASSWORD} символов, буквы и цифры`}>
        <PasswordInput id="reset-password" autoComplete="new-password" value={form.password}
          onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} invalid={Boolean(errors.password)}
          maxLength={limits.MAX_PASSWORD} />
      </Field>
      <Field label="Ещё раз" htmlFor="reset-confirm" error={errors.confirm}>
        <PasswordInput id="reset-confirm" autoComplete="new-password" value={form.confirm}
          onChange={(e) => setForm((f) => ({ ...f, confirm: e.target.value }))} invalid={Boolean(errors.confirm)}
          maxLength={limits.MAX_PASSWORD} />
      </Field>
      <button className="btn btn--primary btn--block btn--lg" disabled={busy}>{busy ? 'Сохраняем…' : 'Сохранить пароль'}</button>
    </form>
  );
}

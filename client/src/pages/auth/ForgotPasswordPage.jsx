import { useState } from 'react';
import { Link } from 'react-router-dom';
import { forgotPassword } from '../../api';
import { Field, Notice } from '../../components/ui';
import { useLimits } from '../../context/ConfigContext';
import * as v from '../../lib/validation';

export function ForgotPasswordPage() {
  const limits = useLimits();
  const [email, setEmail] = useState('');
  const [error, setError] = useState(null);
  const [sent, setSent] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    const problem = v.email(email, limits);
    setError(problem);
    if (problem) return;
    setBusy(true);
    try {
      const result = await forgotPassword(email.trim());
      setSent(result.message);
    } catch (err) {
      setError(err.details?.email || err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="form" onSubmit={submit} noValidate>
      <header className="form__header">
        <h1 className="form__title">Восстановление пароля</h1>
        <p className="form__lead">Пришлём ссылку, по которой можно задать новый пароль.</p>
      </header>
      {sent && <Notice tone="success">{sent}. Ссылка действует ограниченное время.</Notice>}
      <Field label="Почта" htmlFor="forgot-email" error={error}>
        <input id="forgot-email" className="input" type="email" autoComplete="email" value={email}
          onChange={(event) => { setEmail(event.target.value); setError(null); }} maxLength={limits.MAX_EMAIL}
          aria-invalid={Boolean(error) || undefined} />
      </Field>
      <button className="btn btn--primary btn--block btn--lg" disabled={busy}>{busy ? 'Отправляем…' : 'Отправить ссылку'}</button>
      <p className="form__fine"><Link to="/login">Вспомнили пароль? Войти</Link></p>
    </form>
  );
}

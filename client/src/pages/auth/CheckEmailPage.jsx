import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { resendVerification } from '../../api';
import { Icon } from '../../components/Icon';
import { Field, Notice } from '../../components/ui';
import { useLimits } from '../../context/ConfigContext';
import { useToast } from '../../context/ToastContext';
import * as v from '../../lib/validation';

export function CheckEmailPage() {
  const [params] = useSearchParams();
  const location = useLocation();
  const limits = useLimits();
  const notify = useToast();
  const fromLink = params.get('email') || '';
  const [email, setEmail] = useState(fromLink);
  const [error, setError] = useState(null);
  const mailFailed = location.state?.mailSent === false;
  const [cooldown, setCooldown] = useState(fromLink && !mailFailed ? limits.MAIL_RESEND_SECONDS : 0);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const resend = async () => {
    const problem = v.email(email, limits);
    setError(problem);
    if (problem) return;
    try {
      const result = await resendVerification(email.trim());
      notify(result.message);
      setCooldown(limits.MAIL_RESEND_SECONDS);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="form form--center">
      <span className="hero-icon"><Icon name="mail" size={28} /></span>
      <h1 className="form__title">Проверьте почту</h1>
      {fromLink ? (
        <p className="form__lead">
          Мы отправили ссылку для подтверждения на <strong>{fromLink}</strong>. Откройте письмо от MedConnect API и перейдите по ссылке — после этого вход откроется.
        </p>
      ) : (
        <>
          <p className="form__lead">Укажите почту, на которую регистрировались, — пришлём новую ссылку.</p>
          <Field label="Почта" htmlFor="check-email" error={error}>
            <input id="check-email" className="input" type="email" value={email} maxLength={limits.MAX_EMAIL}
              onChange={(event) => { setEmail(event.target.value); setError(null); }} />
          </Field>
        </>
      )}
      {mailFailed && <Notice tone="warning">Письмо не удалось отправить сразу. Нажмите «Отправить ещё раз».</Notice>}
      <button type="button" className="btn btn--ghost btn--block" onClick={resend} disabled={cooldown > 0}>
        {cooldown > 0 ? `Отправить ещё раз через ${cooldown} с` : 'Отправить ещё раз'}
      </button>
      <p className="form__fine">Письма нет? Проверьте папку «Спам» или <Link to="/register">укажите другую почту</Link>.</p>
      <Link to="/login" className="btn btn--primary btn--block">Перейти ко входу</Link>
    </div>
  );
}

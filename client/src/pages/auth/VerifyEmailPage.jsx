import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { verifyEmail } from '../../api';
import { Icon } from '../../components/Icon';
import { Spinner } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const { signIn } = useAuth();
  const [state, setState] = useState({ status: 'loading' });
  const started = useRef(false);
  const token = params.get('token') || '';

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!token) {
      setState({ status: 'error', message: 'В ссылке нет кода подтверждения' });
      return;
    }
    verifyEmail(token)
      .then((result) => {
        signIn(result.token, result.user);
        setState({ status: 'done', name: result.user.fullName });
      })
      .catch((err) => setState({ status: 'error', message: err.message, code: err.code }));
  }, [token, signIn]);

  if (state.status === 'loading') return <Spinner label="Подтверждаем почту" />;

  if (state.status === 'done') {
    return (
      <div className="form form--center">
        <span className="hero-icon hero-icon--success"><Icon name="check" size={28} /></span>
        <h1 className="form__title">Почта подтверждена</h1>
        <p className="form__lead">{state.name}, аккаунт готов. Выберите врача и запишитесь на консультацию.</p>
        <Link to="/doctors" className="btn btn--primary btn--block btn--lg">Открыть каталог</Link>
      </div>
    );
  }

  return (
    <div className="form form--center">
      <span className="hero-icon hero-icon--error"><Icon name="alert" size={28} /></span>
      <h1 className="form__title">Ссылка не сработала</h1>
      <p className="form__lead">{state.message}</p>
      <Link to="/check-email" className="btn btn--primary btn--block">Отправить письмо заново</Link>
      <Link to="/login" className="btn btn--ghost btn--block">Ко входу</Link>
    </div>
  );
}

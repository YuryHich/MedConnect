import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { changePassword, deleteMe, updateMe } from '../api';
import { Icon } from '../components/Icon';
import { Field, Modal, Monogram, Notice, PageHeader } from '../components/ui';
import { PasswordInput } from '../components/PasswordInput';
import { useAuth } from '../context/AuthContext';
import { useLimits } from '../context/ConfigContext';
import { useToast } from '../context/ToastContext';
import { formatDate, ROLE_LABELS } from '../lib/format';
import * as v from '../lib/validation';

function ProfileForm() {
  const { user, setUser } = useAuth();
  const limits = useLimits();
  const notify = useToast();
  const [name, setName] = useState(user.fullName || '');
  const [error, setError] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    const problem = v.personName(name, limits);
    setError(problem);
    if (problem) return;
    setBusy(true);
    try {
      const fresh = await updateMe({ fullName: name.replace(/\s+/g, ' ').trim(), revision: user.revision });
      setUser(fresh);
      setNote('');
      notify('Имя сохранено');
    } catch (err) {
      if (err.code === 'STALE_REVISION' && err.current) {
        setUser(err.current);
        setNote(`Профиль только что изменён в другом окне: там «${err.current.fullName}». Ваш вариант остался в поле — сохраните ещё раз, чтобы применить его.`);
      } else setError(err.details?.fullName || err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="panel" onSubmit={submit} noValidate>
      <p className="panel__title">Профиль</p>
      {note && <Notice tone="warning" onClose={() => setNote('')}>{note}</Notice>}
      <Field label="Имя и фамилия" htmlFor="acc-name" error={error} hint="Так вас видят врачи и пациенты в записях и чате">
        <input id="acc-name" className="input" value={name} maxLength={limits.MAX_FULL_NAME}
          onChange={(e) => { setName(e.target.value); setError(null); }} />
      </Field>
      <Field label="Почта">
        <input className="input" value={user.email} readOnly disabled />
      </Field>
      <button className="btn btn--primary" disabled={busy || name.trim() === user.fullName}>{busy ? 'Сохраняем…' : 'Сохранить'}</button>
    </form>
  );
}

function PasswordForm() {
  const { signIn } = useAuth();
  const limits = useLimits();
  const notify = useToast();
  const empty = { currentPassword: '', newPassword: '', confirm: '' };
  const [form, setForm] = useState(empty);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const set = (field) => (e) => { setForm((f) => ({ ...f, [field]: e.target.value })); setErrors((x) => ({ ...x, [field]: null })); };

  const submit = async (event) => {
    event.preventDefault();
    const next = {
      currentPassword: form.currentPassword ? null : 'Укажите текущий пароль',
      newPassword: v.password(form.newPassword, limits),
      confirm: form.confirm !== form.newPassword ? 'Пароли не совпадают' : null,
    };
    setErrors(next);
    if (v.hasErrors(next)) return;
    setBusy(true);
    try {
      const result = await changePassword({ currentPassword: form.currentPassword, newPassword: form.newPassword });
      signIn(result.token, result.user);
      setForm(empty);
      notify('Пароль изменён, другие сеансы завершены');
    } catch (err) {
      setErrors(err.details || { currentPassword: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="panel" onSubmit={submit} noValidate>
      <p className="panel__title">Смена пароля</p>
      <Field label="Текущий пароль" htmlFor="pw-current" error={errors.currentPassword}>
        <PasswordInput id="pw-current" value={form.currentPassword} onChange={set('currentPassword')} maxLength={limits.MAX_PASSWORD} />
      </Field>
      <Field label="Новый пароль" htmlFor="pw-new" error={errors.newPassword}>
        <PasswordInput id="pw-new" autoComplete="new-password" value={form.newPassword} onChange={set('newPassword')} maxLength={limits.MAX_PASSWORD} />
      </Field>
      <Field label="Ещё раз" htmlFor="pw-confirm" error={errors.confirm}>
        <PasswordInput id="pw-confirm" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} maxLength={limits.MAX_PASSWORD} />
      </Field>
      <button className="btn btn--primary" disabled={busy}>{busy ? 'Сохраняем…' : 'Сменить пароль'}</button>
    </form>
  );
}

export function AccountPage() {
  const { user, signOut } = useAuth();
  const notify = useToast();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    if (!password) {
      setError('Введите пароль для подтверждения');
      return;
    }
    setBusy(true);
    try {
      await deleteMe(password);
      navigate('/doctors', { replace: true });
      signOut();
      notify('Аккаунт удалён');
    } catch (err) {
      setError(err.details?.password || err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <PageHeader eyebrow="Личный кабинет" title="Аккаунт" />

      <section className="account-hero">
        <Monogram name={user.fullName || user.email} size="lg" />
        <div>
          <p className="account-hero__name">{user.fullName}</p>
          <p className="muted">{user.email}</p>
        </div>
        <span className={`tag tag--role-${user.role}`}>{ROLE_LABELS[user.role]}</span>
        {user.createdAt && <span className="muted account-hero__since">с {formatDate(user.createdAt.slice(0, 10))}</span>}
      </section>

      {user.doctorId && (
        <Notice tone="info">
          Вы врач — карточка в каталоге привязана к аккаунту. <Link to={`/doctors/${user.doctorId}`}>Открыть и отредактировать</Link>
        </Notice>
      )}

      <div className="grid-2 grid-2--top">
        <ProfileForm />
        <PasswordForm />
      </div>

      <section className="panel panel--danger">
        <p className="panel__title">Удаление аккаунта</p>
        <p className="muted">
          Будущие записи отменятся, прошедшие останутся в истории врача без привязки к аккаунту.
          {user.role === 'doctor' && ' Карточка в каталоге будет скрыта.'}
          {user.role === 'admin' && ' Администратор может удалить себя, только если в системе есть другой администратор.'}
        </p>
        <div className="panel__actions">
          <button type="button" className="btn btn--ghost" onClick={() => { navigate('/login'); signOut(); }}>
            <Icon name="logout" size={16} /> Выйти
          </button>
          <button type="button" className="btn btn--danger-ghost" onClick={() => { setOpen(true); setError(''); setPassword(''); }}>
            <Icon name="trash" size={16} /> Удалить аккаунт
          </button>
        </div>
      </section>

      <Modal
        open={open}
        title="Удалить аккаунт навсегда?"
        size="sm"
        onClose={() => setOpen(false)}
        footer={(
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setOpen(false)}>Отмена</button>
            <button type="button" className="btn btn--danger" disabled={busy} onClick={remove}>{busy ? 'Удаляем…' : 'Удалить'}</button>
          </>
        )}
      >
        <p>Действие нельзя отменить. Для подтверждения введите пароль.</p>
        <Field label="Пароль" htmlFor="del-password" error={error}>
          <PasswordInput id="del-password" value={password} onChange={(e) => { setPassword(e.target.value); setError(''); }} />
        </Field>
      </Modal>
    </div>
  );
}

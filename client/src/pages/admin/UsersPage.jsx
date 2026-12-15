import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { changeUserRole, deleteUser, fetchUnlinkedDoctors, fetchUsers } from '../../api';
import { Icon } from '../../components/Icon';
import { Empty, Field, Modal, Monogram, Notice, PageHeader, Pager, Segmented, Spinner } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useLimits } from '../../context/ConfigContext';
import { useToast } from '../../context/ToastContext';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { formatDate, ROLE_LABELS } from '../../lib/format';

const LIMIT = 10;
const ROLE_FILTER = [
  { value: '', label: 'Все' },
  { value: 'patient', label: 'Пациенты' },
  { value: 'doctor', label: 'Врачи' },
  { value: 'admin', label: 'Админы' },
];
const SORTS = [
  { value: 'created:desc', label: 'Новые сначала' },
  { value: 'created:asc', label: 'Старые сначала' },
  { value: 'name:asc', label: 'По имени' },
  { value: 'email:asc', label: 'По почте' },
  { value: 'role:asc', label: 'По роли' },
];

export function UsersPage() {
  const { user: me, signOut } = useAuth();
  const limits = useLimits();
  const notify = useToast();
  const [search, setSearch] = useState('');
  const query = useDebouncedValue(search.trim(), 350);
  const [role, setRole] = useState('');
  const [sort, setSort] = useState(SORTS[0].value);
  const [offset, setOffset] = useState(0);
  const [result, setResult] = useState({ items: [], total: 0, admins: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [roleDialog, setRoleDialog] = useState(null);
  const [deleteDialog, setDeleteDialog] = useState(null);
  const [cards, setCards] = useState([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback((silent = false) => {
    const [field, order] = sort.split(':');
    if (!silent) setLoading(true);
    return fetchUsers({ search: query || undefined, role: role || undefined, sort: field, order, limit: LIMIT, offset })
      .then((data) => { setResult(data); setError(''); })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [query, role, sort, offset]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setOffset(0); }, [query, role, sort]);

  // Изменения других администраторов подтягиваются без перезагрузки страницы
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) load(true); }, 8000);
    return () => clearInterval(timer);
  }, [load]);

  const openRole = (target, nextRole) => {
    setRoleDialog({ target, role: nextRole, doctorId: '', stale: null, error: '' });
    if (nextRole === 'doctor') fetchUnlinkedDoctors().then(setCards).catch(() => setCards([]));
  };

  const applyRole = async () => {
    const { target, role: nextRole, doctorId, stale } = roleDialog;
    const revision = stale ? stale.revision : target.revision;
    setBusy(true);
    try {
      const updated = await changeUserRole(target.id, { role: nextRole, revision, ...(doctorId ? { doctorId } : {}) });
      setRoleDialog(null);
      if (updated.id === me.id) {
        signOut('Вы изменили собственную роль — войдите снова');
        return;
      }
      notify(`${updated.fullName || updated.email}: ${ROLE_LABELS[updated.role]}`);
      load(true);
    } catch (err) {
      if (err.code === 'STALE_REVISION' && err.current) {
        setRoleDialog((d) => ({ ...d, stale: err.current, error: '' }));
        load(true);
      } else {
        setRoleDialog((d) => ({ ...d, error: err.message }));
      }
    } finally {
      setBusy(false);
    }
  };

  const applyDelete = async () => {
    setBusy(true);
    try {
      await deleteUser(deleteDialog.id);
      if (deleteDialog.id === me.id) {
        signOut('Аккаунт удалён');
        return;
      }
      notify('Пользователь удалён');
      setDeleteDialog(null);
      load(true);
    } catch (err) {
      setDeleteDialog((d) => ({ ...d, error: err.message }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <PageHeader eyebrow="Администрирование" title="Пользователи"
        lead={`Все регистрируются пациентами. Роли врача и администратора выдаются здесь. Администраторов сейчас: ${result.admins}.`} />

      <div className="toolbar">
        <div className="search-box toolbar__search">
          <Icon name="search" />
          <input className="search-box__input" type="search" placeholder="Имя или почта" value={search}
            maxLength={limits.QUERY_MAX} onChange={(e) => setSearch(e.target.value)} aria-label="Поиск пользователей" />
        </div>
        <Segmented label="Роль" value={role} options={ROLE_FILTER} onChange={setRole} />
        <select className="input select input--sm" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Сортировка">
          {SORTS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>

      <div className="list-meta"><span>{loading ? 'Обновляем…' : `Найдено: ${result.total}`}</span></div>
      {error && <Empty icon="alert" title="Список не загрузился">{error}</Empty>}
      {!error && loading && result.items.length === 0 && <Spinner />}
      {!error && !loading && result.items.length === 0 && <Empty icon="users" title="Никого не нашли" />}

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr><th>Пользователь</th><th>Роль</th><th>Карточка</th><th>Создан</th><th aria-label="Действия" /></tr>
          </thead>
          <tbody>
            {result.items.map((item) => (
              <tr key={item.id}>
                <td data-label="Пользователь">
                  <div className="user-cell">
                    <Monogram name={item.fullName || item.email} size="sm" />
                    <div>
                      <strong>{item.fullName || '—'}{item.id === me.id && <span className="tag tag--accent">вы</span>}</strong>
                      <small className="muted">{item.email}{!item.emailVerified && ' · почта не подтверждена'}</small>
                    </div>
                  </div>
                </td>
                <td data-label="Роль">
                  <select className={`input select input--sm role-select role-select--${item.role}`} value={item.role}
                    onChange={(e) => openRole(item, e.target.value)} aria-label={`Роль ${item.email}`}>
                    {Object.entries(ROLE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </td>
                <td data-label="Карточка">
                  {item.doctorId ? <Link to={`/doctors/${item.doctorId}`}>Открыть</Link> : <span className="muted">—</span>}
                </td>
                <td data-label="Создан">{formatDate(item.createdAt.slice(0, 10), { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                <td className="table__actions">
                  <button type="button" className="icon-btn icon-btn--danger" onClick={() => setDeleteDialog({ ...item, error: '' })}
                    aria-label={`Удалить ${item.email}`}>
                    <Icon name="trash" size={16} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager total={result.total} limit={LIMIT} offset={offset} onChange={setOffset} />

      <Modal
        open={Boolean(roleDialog)}
        title="Смена роли"
        onClose={() => setRoleDialog(null)}
        footer={(
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setRoleDialog(null)}>Отмена</button>
            <button type="button" className="btn btn--primary" disabled={busy} onClick={applyRole}>
              {busy ? 'Сохраняем…' : roleDialog?.stale ? 'Всё равно применить' : 'Применить'}
            </button>
          </>
        )}
      >
        {roleDialog && (
          <>
            <p>
              <strong>{roleDialog.target.fullName || roleDialog.target.email}</strong>:{' '}
              {ROLE_LABELS[(roleDialog.stale || roleDialog.target).role]} → <strong>{ROLE_LABELS[roleDialog.role]}</strong>
            </p>
            {roleDialog.stale && (
              <Notice tone="warning">
                Пока вы выбирали, роль изменил другой администратор: сейчас «{ROLE_LABELS[roleDialog.stale.role]}».
                Нажмите «Всё равно применить», чтобы заменить её на «{ROLE_LABELS[roleDialog.role]}».
              </Notice>
            )}
            {roleDialog.target.id === me.id && <Notice tone="warning">Вы меняете свою роль: после этого потребуется войти заново.</Notice>}
            {roleDialog.role === 'doctor' && (
              <Field label="Карточка в каталоге" htmlFor="role-card"
                hint="Новая карточка создаётся с ФИО пользователя, остальное врач заполнит сам">
                <select id="role-card" className="input select" value={roleDialog.doctorId}
                  onChange={(e) => setRoleDialog((d) => ({ ...d, doctorId: e.target.value }))}>
                  <option value="">Создать новую (или вернуть прежнюю)</option>
                  {cards.map((card) => (
                    <option key={card.id} value={card.id}>{card.fullName} — {card.specialty}{card.isActive ? '' : ' (неактивна)'}</option>
                  ))}
                </select>
              </Field>
            )}
            {(roleDialog.stale || roleDialog.target).role === 'doctor' && roleDialog.role !== 'doctor' && (
              <p className="muted">Карточка врача скроется из каталога, его будущие консультации будут отменены.</p>
            )}
            {roleDialog.error && <Notice tone="error">{roleDialog.error}</Notice>}
          </>
        )}
      </Modal>

      <Modal
        open={Boolean(deleteDialog)}
        title="Удалить пользователя?"
        size="sm"
        onClose={() => setDeleteDialog(null)}
        footer={(
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setDeleteDialog(null)}>Отмена</button>
            <button type="button" className="btn btn--danger" disabled={busy} onClick={applyDelete}>{busy ? 'Удаляем…' : 'Удалить'}</button>
          </>
        )}
      >
        {deleteDialog && (
          <>
            <p><strong>{deleteDialog.fullName || deleteDialog.email}</strong> ({ROLE_LABELS[deleteDialog.role]}) будет удалён без возможности восстановления. Его будущие консультации отменятся.</p>
            {deleteDialog.id === me.id && <Notice tone="warning">Это ваш аккаунт.</Notice>}
            {deleteDialog.error && <Notice tone="error">{deleteDialog.error}</Notice>}
          </>
        )}
      </Modal>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { fetchConsultations } from '../api';
import { Icon } from '../components/Icon';
import { Empty, PageHeader, Pager, Segmented, Spinner, StatusBadge } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useLimits } from '../context/ConfigContext';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { formatDate, formatMoney, FORMAT_LABELS } from '../lib/format';

const LIMIT = 10;
const STATUS_OPTIONS = [
  { value: '', label: 'Все' },
  { value: 'planned', label: 'Назначены' },
  { value: 'completed', label: 'Проведены' },
  { value: 'cancelled', label: 'Отменены' },
];
const PERIOD_OPTIONS = [
  { value: '', label: 'Предстоящие' },
  { value: 'past', label: 'Прошедшие' },
  { value: 'all', label: 'Любая дата' },
];
const SORTS = [
  { value: 'date:asc', label: 'Дата: ближайшие сначала' },
  { value: 'date:desc', label: 'Дата: поздние сначала' },
  { value: 'status:asc', label: 'По статусу' },
  { value: 'price:desc', label: 'Сначала дороже' },
  { value: 'price:asc', label: 'Сначала дешевле' },
  { value: 'doctor:asc', label: 'По врачу' },
  { value: 'patient:asc', label: 'По пациенту' },
  { value: 'created:desc', label: 'Недавно созданные' },
];
const RELATION = { patient: 'Я пациент', doctor: 'Я врач', admin: 'Администрирование' };

export function ConsultationsPage() {
  const { user, isAdmin } = useAuth();
  const limits = useLimits();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') || '');
  const debounced = useDebouncedValue(search.trim(), 350);
  const status = params.get('status') || '';
  const period = params.get('period') || '';
  const format = params.get('format') || '';
  const scope = params.get('scope') || '';
  const sort = SORTS.some((s) => s.value === params.get('sort')) ? params.get('sort') : SORTS[0].value;
  const offset = Math.max(0, Number(params.get('offset')) || 0);
  const [result, setResult] = useState({ items: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const update = (patch) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
    if (!('offset' in patch)) next.delete('offset');
    setParams(next, { replace: true });
  };

  useEffect(() => {
    if ((params.get('q') || '') !== debounced) update({ q: debounced });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  useEffect(() => {
    const controller = new AbortController();
    const [field, order] = sort.split(':');
    setLoading(true);
    fetchConsultations({
      search: params.get('q') || undefined,
      status: status || undefined,
      period: period === 'all' ? undefined : period || 'upcoming',
      format: format || undefined,
      scope: scope || undefined,
      sort: field,
      order,
      limit: LIMIT,
      offset,
    }, controller.signal)
      .then((data) => { setResult(data); setError(''); })
      .catch((err) => { if (err.name !== 'CanceledError') setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [params, status, period, format, scope, sort, offset]);

  const scopes = [{ value: '', label: isAdmin ? 'Все записи' : 'Все мои' }];
  if (user.doctorId) scopes.push({ value: 'doctor', label: 'Я врач' });
  if (user.doctorId || isAdmin) scopes.push({ value: 'patient', label: 'Я пациент' });

  return (
    <div className="page">
      <PageHeader
        eyebrow={isAdmin ? 'Все записи клиники' : 'Личный кабинет'}
        title="Консультации"
        lead={user.doctorId ? 'Приёмы ваших пациентов и ваши собственные записи.' : 'Ваши записи к врачам: чат и видео в комнате консультации.'}
      >
        <Link to="/doctors" className="btn btn--primary"><Icon name="calendar" size={16} /> Записаться</Link>
      </PageHeader>

      <div className="toolbar">
        <div className="search-box toolbar__search">
          <Icon name="search" />
          <input className="search-box__input" type="search" placeholder="Пациент, врач или специализация" value={search}
            maxLength={limits.QUERY_MAX} onChange={(event) => setSearch(event.target.value)} aria-label="Поиск консультаций" />
        </div>
        {scopes.length > 1 && <Segmented label="Роль" value={scope} options={scopes} onChange={(value) => update({ scope: value })} />}
        <Segmented label="Статус" value={status} options={STATUS_OPTIONS} onChange={(value) => update({ status: value })} />
        <div className="toolbar__selects">
          <select className="input select input--sm" value={period} onChange={(e) => update({ period: e.target.value })} aria-label="Период">
            {PERIOD_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <select className="input select input--sm" value={format} onChange={(e) => update({ format: e.target.value })} aria-label="Формат">
            <option value="">Чат и видео</option>
            <option value="chat">Только чат</option>
            <option value="video">Только видео</option>
          </select>
          <select className="input select input--sm" value={sort} onChange={(e) => update({ sort: e.target.value })} aria-label="Сортировка">
            {SORTS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
      </div>

      <div className="list-meta"><span>{loading ? 'Обновляем…' : `Найдено: ${result.total}`}</span></div>

      {error && <Empty icon="alert" title="Список не загрузился">{error}</Empty>}
      {!error && loading && result.items.length === 0 && <Spinner />}
      {!error && !loading && result.items.length === 0 && (
        <Empty icon="calendar" title="Записей нет">
          {params.toString() ? 'Измените фильтры.' : <Link to="/doctors" className="btn btn--primary">Найти врача</Link>}
        </Empty>
      )}

      <ol className={`consult-rows${loading ? ' is-loading' : ''}`}>
        {result.items.map((item) => (
          <li key={item.id}>
            <Link to={`/consultations/${item.id}`} className={`consult-row consult-row--${item.status}`}>
              <div className="date-chip">
                <span className="date-chip__day">{formatDate(item.date, { day: 'numeric' })}</span>
                <span className="date-chip__month">{formatDate(item.date, { month: 'short' })}</span>
              </div>
              <div className="consult-row__main">
                <p className="consult-row__title">
                  {item.relation === 'patient' ? item.doctor?.fullName : item.patientName}
                  {item.relation === 'admin' && <span className="muted"> → {item.doctor?.fullName}</span>}
                </p>
                <p className="consult-row__meta">
                  <span><Icon name="clock" size={14} /> {item.startTime}–{item.endTime}</span>
                  <span><Icon name={item.format === 'video' ? 'video' : 'chat'} size={14} /> {FORMAT_LABELS[item.format]}</span>
                  <span>{item.relation === 'doctor' ? 'пациент' : item.doctor?.specialty}</span>
                  {scopes.length > 1 && <span className="tag tag--muted">{RELATION[item.relation]}</span>}
                </p>
              </div>
              <StatusBadge status={item.status} />
              <strong className="consult-row__price">{formatMoney(item.price)}</strong>
              <Icon name="arrowRight" className="consult-row__go" />
            </Link>
          </li>
        ))}
      </ol>

      <Pager total={result.total} limit={LIMIT} offset={offset} onChange={(next) => update({ offset: String(next) })} />
    </div>
  );
}

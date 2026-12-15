import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { fetchDoctors, fetchSpecialties } from '../api';
import { Icon } from '../components/Icon';
import { Empty, Monogram, PageHeader, Pager, Spinner, Stars } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useLimits } from '../context/ConfigContext';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { formatDay, formatMoney, reviewsWord, years } from '../lib/format';

const SORTS = [
  { value: 'rating:desc', label: 'Высокий рейтинг' },
  { value: 'reviews:desc', label: 'Больше отзывов' },
  { value: 'price:asc', label: 'Сначала дешевле' },
  { value: 'price:desc', label: 'Сначала дороже' },
  { value: 'experience:desc', label: 'Больше опыта' },
  { value: 'name:asc', label: 'По алфавиту' },
];
const LIMIT = 8;

export function DoctorsPage() {
  const { isAdmin } = useAuth();
  const limits = useLimits();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') || '');
  const debounced = useDebouncedValue(search.trim(), 350);
  const specialty = params.get('specialty') || '';
  const sort = SORTS.some((s) => s.value === params.get('sort')) ? params.get('sort') : SORTS[0].value;
  const offset = Math.max(0, Number(params.get('offset')) || 0);
  const inactive = isAdmin && params.get('inactive') === '1';

  const [specialties, setSpecialties] = useState([]);
  const [result, setResult] = useState({ items: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);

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
    fetchSpecialties().then(setSpecialties).catch(() => {});
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const [field, order] = sort.split(':');
    setLoading(true);
    fetchDoctors({
      search: params.get('q') || undefined,
      specialty: specialty || undefined,
      sort: field,
      order,
      limit: LIMIT,
      offset,
      includeInactive: inactive ? '1' : undefined,
    }, controller.signal)
      .then((data) => { setResult(data); setError(''); })
      .catch((err) => { if (err.name !== 'CanceledError') setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [params, specialty, sort, offset, inactive]);

  const totalDoctors = specialties.reduce((sum, item) => sum + item.count, 0);

  return (
    <div className="page">
      <PageHeader
        eyebrow="Каталог"
        title="Врачи онлайн"
        lead="Выберите специалиста, посмотрите расписание и отзывы, запишитесь в свободное окно."
      />

      <div className="catalog">
        <aside className={`catalog__filters${filtersOpen ? ' is-open' : ''}`} aria-label="Фильтры">
          <div className="search-box">
            <Icon name="search" />
            <input
              className="search-box__input"
              type="search"
              placeholder="Имя, специализация, город"
              value={search}
              maxLength={limits.QUERY_MAX}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Поиск врача"
            />
          </div>

          <button type="button" className="btn btn--ghost btn--sm catalog__filters-toggle" onClick={() => setFiltersOpen((o) => !o)}>
            <Icon name="filter" size={16} /> {filtersOpen ? 'Скрыть фильтры' : 'Фильтры и сортировка'}
          </button>

          <div className="catalog__filters-body">
            <p className="filter-title">Специализация</p>
            <ul className="facet">
              <li>
                <button type="button" className={!specialty ? 'is-active' : ''} onClick={() => update({ specialty: '' })}>
                  <span>Все направления</span><span className="facet__count">{totalDoctors || ''}</span>
                </button>
              </li>
              {specialties.map((item) => (
                <li key={item.specialty}>
                  <button type="button" className={specialty === item.specialty ? 'is-active' : ''}
                    onClick={() => update({ specialty: item.specialty })}>
                    <span>{item.specialty}</span><span className="facet__count">{item.count}</span>
                  </button>
                </li>
              ))}
            </ul>

            <label className="filter-title" htmlFor="doctor-sort">Порядок</label>
            <select id="doctor-sort" className="input select" value={sort} onChange={(event) => update({ sort: event.target.value })}>
              {SORTS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>

            {isAdmin && (
              <label className="check">
                <input type="checkbox" checked={inactive} onChange={(event) => update({ inactive: event.target.checked ? '1' : '' })} />
                <span>Показывать неактивные карточки</span>
              </label>
            )}
          </div>
        </aside>

        <section className="catalog__list" aria-live="polite">
          <div className="list-meta">
            <span>{loading ? 'Обновляем…' : `Найдено: ${result.total}`}</span>
            {(params.get('q') || specialty) && (
              <button type="button" className="link-btn" onClick={() => { setSearch(''); setParams({}, { replace: true }); }}>
                Сбросить фильтры
              </button>
            )}
          </div>

          {error && <Empty icon="alert" title="Каталог не загрузился">{error}</Empty>}
          {!error && loading && result.items.length === 0 && <Spinner />}
          {!error && !loading && result.items.length === 0 && (
            <Empty title="Никого не нашли">Измените запрос или выберите другую специализацию.</Empty>
          )}

          <ol className={`doctor-rows${loading ? ' is-loading' : ''}`}>
            {result.items.map((doctor) => (
              <li key={doctor.id}>
                <Link to={`/doctors/${doctor.id}`} className={`doctor-row${doctor.isActive ? '' : ' is-inactive'}`}>
                  <Monogram name={doctor.fullName} />
                  <div className="doctor-row__main">
                    <p className="doctor-row__name">{doctor.fullName}</p>
                    <p className="doctor-row__meta">
                      <span>{doctor.specialty}</span>
                      {doctor.city && <span><Icon name="pin" size={14} /> {doctor.city}</span>}
                      <span>Стаж {years(doctor.experienceYears)}</span>
                      {!doctor.isActive && <span className="tag tag--muted">не принимает</span>}
                    </p>
                  </div>
                  <div className="doctor-row__rating">
                    <Stars value={doctor.rating} />
                    <small>{reviewsWord(doctor.reviewsCount)}</small>
                  </div>
                  <div className="doctor-row__next">
                    <small>Ближайший приём</small>
                    <span>{doctor.nextWorkingDay ? formatDay(doctor.nextWorkingDay) : '—'}</span>
                  </div>
                  <div className="doctor-row__price">
                    <strong>{formatMoney(doctor.pricePerHour)}</strong>
                    <small>за час</small>
                  </div>
                  <Icon name="arrowRight" className="doctor-row__go" />
                </Link>
              </li>
            ))}
          </ol>

          <Pager total={result.total} limit={LIMIT} offset={offset} onChange={(next) => update({ offset: String(next) })} />
        </section>
      </div>
    </div>
  );
}

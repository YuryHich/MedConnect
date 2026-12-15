import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchStats } from '../../api';
import { Icon } from '../../components/Icon';
import { Empty, PageHeader, Spinner, Stars } from '../../components/ui';
import { formatDate, formatDateTime, formatMoney, ROLE_LABELS, STATUS_LABELS } from '../../lib/format';

const sum = (obj) => Object.values(obj || {}).reduce((acc, n) => acc + n, 0);
const pct = (part, total) => (total ? Math.round((part / total) * 100) : 0);

function Kpi({ label, value, note }) {
  return (
    <div className="kpi">
      <span className="kpi__label">{label}</span>
      <strong className="kpi__value">{value}</strong>
      {note && <span className="kpi__note">{note}</span>}
    </div>
  );
}

function Bars({ items, labelKey, valueKey, format = (n) => n }) {
  const max = Math.max(1, ...items.map((item) => item[valueKey]));
  return (
    <ul className="hbars">
      {items.map((item) => (
        <li key={item[labelKey]}>
          <span className="hbars__label">{item[labelKey]}</span>
          <span className="hbars__track"><span className="hbars__fill" style={{ width: `${(item[valueKey] / max) * 100}%` }} /></span>
          <span className="hbars__value">{format(item[valueKey])}</span>
        </li>
      ))}
    </ul>
  );
}

export function StatsPage() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  const load = () => fetchStats().then((data) => { setStats(data); setError(''); }).catch((err) => setError(err.message));
  useEffect(() => { load(); }, []);

  if (error) return <div className="page"><Empty icon="alert" title="Статистика не загрузилась">{error}</Empty></div>;
  if (!stats) return <div className="page"><Spinner /></div>;

  const usersTotal = sum(stats.users);
  const statusTotal = sum(stats.consultations.byStatus);
  const maxDay = Math.max(1, ...stats.bookingsByDay.map((d) => d.count));
  const ratingRows = [5, 4, 3, 2, 1].map((n) => ({ label: `${n} ★`, count: stats.reviews.distribution[n] || 0 }));

  return (
    <div className="page page--wide">
      <PageHeader eyebrow="Администрирование" title="Статистика" lead={`Данные на ${formatDateTime(stats.generatedAt)}`}>
        <button type="button" className="btn btn--ghost" onClick={load}><Icon name="refresh" size={16} /> Обновить</button>
      </PageHeader>

      <div className="kpis">
        <Kpi label="Пользователи" value={usersTotal}
          note={Object.entries(stats.users).map(([role, n]) => `${ROLE_LABELS[role]}: ${n}`).join(' · ')} />
        <Kpi label="Врачи в каталоге" value={stats.doctors.active}
          note={stats.doctors.inactive ? `ещё ${stats.doctors.inactive} неактивных` : 'все активны'} />
        <Kpi label="Записи в этом месяце" value={stats.month.total}
          note={`проведено ${stats.month.completed} · с ${formatDate(stats.month.from, { day: 'numeric', month: 'long' })}`} />
        <Kpi label="Выручка месяца" value={formatMoney(stats.month.revenue)} note="по проведённым консультациям" />
        <Kpi label="Средний рейтинг" value={stats.doctors.avgRating ? stats.doctors.avgRating.toFixed(2) : '—'}
          note={`${stats.reviews.total} отзывов в MongoDB`} />
        <Kpi label="Сообщений в чатах" value={stats.reviews.messages} note="история хранится в MongoDB" />
      </div>

      <div className="stats-grid">
        <section className="panel stats-grid__wide">
          <p className="panel__title">Новые записи за 14 дней</p>
          <div className="vbars" role="img" aria-label="Количество новых записей по дням">
            {stats.bookingsByDay.map((day) => (
              <div key={day.day} className="vbars__col" title={`${formatDate(day.day)}: ${day.count}`}>
                <span className="vbars__value">{day.count || ''}</span>
                <span className="vbars__bar" style={{ height: `${(day.count / maxDay) * 100}%` }} />
                <span className="vbars__label">{formatDate(day.day, { day: 'numeric' })}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="panel">
          <p className="panel__title">Консультации по статусам</p>
          <div className="stack-bar">
            {['planned', 'completed', 'cancelled'].map((status) => (
              <span key={status} className={`stack-bar__part stack-bar__part--${status}`}
                style={{ width: `${pct(stats.consultations.byStatus[status] || 0, statusTotal)}%` }} />
            ))}
          </div>
          <ul className="legend">
            {['planned', 'completed', 'cancelled'].map((status) => (
              <li key={status}>
                <span className={`legend__dot legend__dot--${status}`} />
                {STATUS_LABELS[status]} <strong>{stats.consultations.byStatus[status] || 0}</strong>
                <span className="muted">{pct(stats.consultations.byStatus[status] || 0, statusTotal)}%</span>
              </li>
            ))}
          </ul>
          <p className="muted">Видео: {stats.consultations.byFormat.video || 0} · Чат: {stats.consultations.byFormat.chat || 0}</p>
        </section>

        <section className="panel">
          <p className="panel__title">Востребованные направления</p>
          {stats.specialties.length ? <Bars items={stats.specialties} labelKey="specialty" valueKey="count" /> : <p className="muted">Записей нет</p>}
        </section>

        <section className="panel">
          <p className="panel__title">Оценки в отзывах</p>
          {stats.reviews.available ? <Bars items={ratingRows} labelKey="label" valueKey="count" /> : <p className="muted">MongoDB недоступна</p>}
        </section>

        <section className="panel">
          <p className="panel__title">Врачи с наибольшим числом записей</p>
          <ol className="top-list">
            {stats.topDoctors.map((doctor) => (
              <li key={doctor.id}>
                <Link to={`/doctors/${doctor.id}`}>{doctor.fullName}</Link>
                <small className="muted">{doctor.specialty}</small>
                <Stars value={doctor.rating} />
                <strong>{doctor.count}</strong>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}

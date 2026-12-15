import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { fetchDoctor } from '../../api';
import { Icon } from '../../components/Icon';
import { Empty, Monogram, Spinner, Stars } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { formatMoney, reviewsWord, years } from '../../lib/format';
import { BookingPanel } from './BookingPanel';
import { DoctorEditor } from './DoctorEditor';
import { ReviewsSection } from './ReviewsSection';
import { ScheduleTable } from './ScheduleTable';
import { WeatherWidget } from './WeatherWidget';

export function DoctorPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [doctor, setDoctor] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(false);

  const load = useCallback(() => fetchDoctor(id)
    .then((data) => { setDoctor(data); setError(null); })
    .catch((err) => setError(err)), [id]);

  useEffect(() => {
    setDoctor(null);
    setEditing(false);
    load();
  }, [load, user?.id]);

  if (error) {
    return (
      <div className="page">
        <Empty icon="alert" title={error.status === 404 ? 'Врач не найден' : 'Не удалось загрузить карточку'}>
          <p>{error.message}</p>
          <Link to="/doctors" className="btn btn--ghost">К каталогу</Link>
        </Empty>
      </div>
    );
  }
  if (!doctor) return <div className="page"><Spinner /></div>;

  const isOwn = user?.doctorId === doctor.id;

  return (
    <div className="page page--wide">
      <Link to="/doctors" className="back-link"><Icon name="arrowLeft" size={16} /> Каталог</Link>

      <section className="doctor-hero">
        <Monogram name={doctor.fullName} size="xl" />
        <div className="doctor-hero__text">
          <p className="eyebrow">{doctor.specialty}{doctor.city ? ` · ${doctor.city}` : ''}</p>
          <h1 className="page-title">{doctor.fullName}</h1>
          <div className="doctor-hero__badges">
            {isOwn && <span className="tag tag--accent">Это ваша карточка</span>}
            {!doctor.isActive && <span className="tag tag--muted">Сейчас не принимает</span>}
          </div>
        </div>
        {doctor.canEdit && !editing && (
          <button type="button" className="btn btn--ghost doctor-hero__edit" onClick={() => setEditing(true)}>
            <Icon name="edit" size={16} /> Редактировать
          </button>
        )}
      </section>

      <dl className="facts">
        <div><dt>Рейтинг</dt><dd><Stars value={doctor.rating} /></dd></div>
        <div><dt>Отзывы</dt><dd>{reviewsWord(doctor.reviewsCount)}</dd></div>
        <div><dt>Стаж</dt><dd>{years(doctor.experienceYears)}</dd></div>
        <div><dt>Стоимость</dt><dd>{formatMoney(doctor.pricePerHour)} <small>/ час</small></dd></div>
      </dl>

      <div className="doctor-layout">
        <div className="doctor-layout__main">
          {editing ? (
            <DoctorEditor
              doctor={doctor}
              onSaved={(saved) => { setDoctor(saved); setEditing(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
              onCancel={() => { setEditing(false); load(); }}
            />
          ) : (
            <>
              <section className="section">
                <h2 className="section__title">О враче</h2>
                {doctor.about
                  ? <p className="prose">{doctor.about}</p>
                  : <p className="muted">Врач пока не рассказал о себе.</p>}
              </section>
              <section className="section">
                <h2 className="section__title">Часы приёма</h2>
                <ScheduleTable schedule={doctor.schedule} />
              </section>
            </>
          )}
          <ReviewsSection doctor={doctor} onRatingChange={(rating, reviewsCount) => setDoctor((d) => ({ ...d, rating, reviewsCount }))} />
        </div>

        <aside className="doctor-layout__side">
          <BookingPanel doctor={doctor} />
          <WeatherWidget doctorId={doctor.id} city={doctor.city} />
        </aside>
      </div>
    </div>
  );
}

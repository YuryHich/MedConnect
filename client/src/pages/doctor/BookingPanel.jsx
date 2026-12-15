import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { bookConsultation, fetchHolidays, fetchSlots } from '../../api';
import { Icon } from '../../components/Icon';
import { Notice, Segmented } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useConfig } from '../../context/ConfigContext';
import { useToast } from '../../context/ToastContext';
import { addMinutes, formatDate, formatMoney, todayIso } from '../../lib/format';

const FORMATS = [{ value: 'chat', label: 'Чат' }, { value: 'video', label: 'Видео' }];

export function BookingPanel({ doctor }) {
  const { user } = useAuth();
  const { limits, booking } = useConfig();
  const notify = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const range = booking || { min: todayIso(), max: todayIso() };
  const [date, setDate] = useState(doctor.nextWorkingDay || range.min);
  const [day, setDay] = useState(null);
  const [loading, setLoading] = useState(false);
  const [start, setStart] = useState('');
  const [duration, setDuration] = useState(limits.SLOT_MINUTES);
  const [format, setFormat] = useState('video');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [holidays, setHolidays] = useState([]);
  const [reload, setReload] = useState(0);

  const durations = useMemo(() => {
    const list = [];
    for (let m = limits.SLOT_MINUTES; m <= limits.MAX_CONSULTATION_MINUTES && list.length < 3; m += limits.SLOT_MINUTES) list.push(m);
    return list;
  }, [limits]);

  useEffect(() => {
    const years = [...new Set([range.min.slice(0, 4), range.max.slice(0, 4)])];
    Promise.all(years.map((y) => fetchHolidays(y).catch(() => ({ items: [] }))))
      .then((lists) => setHolidays(lists.flatMap((l) => l.items).filter((h) => h.date >= range.min && h.date <= range.max)));
  }, [range.min, range.max]);

  useEffect(() => {
    if (!date || !doctor.isActive) return undefined;
    const controller = new AbortController();
    setLoading(true);
    setStart('');
    fetchSlots(doctor.id, date, controller.signal)
      .then((data) => { setDay(data); setError(null); })
      .catch((err) => { if (err.name !== 'CanceledError') setError(err); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [doctor.id, doctor.isActive, date, reload]);

  // Начало подходит, если все слоты на выбранную длительность свободны
  const fits = (slotStart) => {
    if (!day) return false;
    const steps = duration / limits.SLOT_MINUTES;
    const index = day.slots.findIndex((s) => s.startTime === slotStart);
    if (index < 0) return false;
    for (let i = 0; i < steps; i += 1) {
      const slot = day.slots[index + i];
      if (!slot || !slot.free) return false;
      if (i > 0 && slot.startTime !== day.slots[index + i - 1].endTime) return false;
    }
    return true;
  };

  useEffect(() => {
    if (start && !fits(start)) setStart('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duration]);

  const price = Math.round(doctor.pricePerHour * duration / 60 * 100) / 100;

  if (!doctor.isActive) {
    return <section className="panel booking"><p className="panel__title">Запись</p><p className="muted">Врач сейчас не принимает.</p></section>;
  }
  if (user?.doctorId === doctor.id) {
    return (
      <section className="panel booking">
        <p className="panel__title">Запись к вам</p>
        <p className="muted">Пациенты видят здесь свободные окна по вашему расписанию. Свои консультации — в разделе «Консультации».</p>
        <Link to="/consultations?scope=doctor" className="btn btn--ghost btn--block">Мои приёмы</Link>
      </section>
    );
  }

  const submit = async () => {
    if (!start) return;
    setBusy(true);
    setError(null);
    try {
      const created = await bookConsultation({
        doctorId: doctor.id, date, startTime: start, endTime: addMinutes(start, duration), format,
      });
      notify(`Вы записаны: ${formatDate(created.date)}, ${created.startTime}`);
      navigate(`/consultations/${created.id}`);
    } catch (err) {
      setError(err);
      if (err.code === 'SLOT_TAKEN') setReload((n) => n + 1);
    } finally {
      setBusy(false);
    }
  };

  const freeCount = day?.slots.filter((s) => s.free).length || 0;

  return (
    <section className="panel booking" id="booking">
      <header className="panel__head">
        <span className="panel__title"><Icon name="calendar" size={16} /> Запись на консультацию</span>
      </header>

      <label className="field__label" htmlFor="booking-date">Дата</label>
      <input id="booking-date" className="input" type="date" value={date} min={range.min} max={range.max}
        onChange={(event) => setDate(event.target.value)} />

      <div className="booking__day">
        {loading && <p className="muted">Смотрим расписание…</p>}
        {!loading && day?.holiday && <Notice tone="warning">Праздник: {day.holiday}. Запись в этот день закрыта.</Notice>}
        {!loading && day && !day.holiday && !day.window && <p className="muted">В этот день врач не принимает.</p>}
        {!loading && day?.window && !day.holiday && (
          <>
            <p className="booking__window">Приём {day.window} · свободно {freeCount}</p>
            {freeCount === 0 && <p className="muted">Свободных окон нет — выберите другой день.</p>}
            <div className="slots" role="listbox" aria-label="Время начала">
              {day.slots.map((slot) => {
                const ok = fits(slot.startTime);
                return (
                  <button key={slot.startTime} type="button" role="option" aria-selected={start === slot.startTime}
                    className={`slot${start === slot.startTime ? ' is-selected' : ''}`} disabled={!ok}
                    onClick={() => setStart(slot.startTime)}>
                    {slot.startTime}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      <div className="booking__row">
        <div>
          <span className="field__label">Длительность</span>
          <Segmented label="Длительность" value={duration} onChange={setDuration}
            options={durations.map((m) => ({ value: m, label: `${m} мин` }))} />
        </div>
        <div>
          <span className="field__label">Формат</span>
          <Segmented label="Формат" value={format} onChange={setFormat} options={FORMATS} />
        </div>
      </div>

      {error && <Notice tone="error">{error.message}</Notice>}

      <div className="booking__total">
        <span>{start ? `${formatDate(date, { day: 'numeric', month: 'long' })}, ${start}–${addMinutes(start, duration)}` : 'Выберите время'}</span>
        <strong>{formatMoney(price)}</strong>
      </div>

      {user ? (
        <button type="button" className="btn btn--primary btn--block btn--lg" disabled={!start || busy} onClick={submit}>
          {busy ? 'Записываем…' : 'Записаться'}
        </button>
      ) : (
        <Link to="/login" state={{ from: location.pathname }} className="btn btn--primary btn--block btn--lg">
          Войдите, чтобы записаться
        </Link>
      )}

      {holidays.length > 0 && (
        <details className="holidays">
          <summary>Праздничные дни — запись закрыта ({holidays.length})</summary>
          <ul>
            {holidays.slice(0, 6).map((h) => <li key={h.date}><span>{formatDate(h.date, { day: 'numeric', month: 'short' })}</span> {h.name}</li>)}
          </ul>
          <small className="muted">Источник: Nager.Date</small>
        </details>
      )}
    </section>
  );
}

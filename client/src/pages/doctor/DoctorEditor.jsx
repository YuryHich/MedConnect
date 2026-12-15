import { useMemo, useState } from 'react';
import { fetchDoctor, updateDoctor } from '../../api';
import { Icon } from '../../components/Icon';
import { Field, Notice } from '../../components/ui';
import { useLimits } from '../../context/ConfigContext';
import { useToast } from '../../context/ToastContext';
import { useRevisionSync } from '../../hooks/useRevisionSync';
import { WEEKDAYS } from '../../lib/format';
import * as v from '../../lib/validation';

const FIELDS = ['fullName', 'specialty', 'experienceYears', 'pricePerHour', 'city', 'about', 'schedule'];
const LABELS = {
  fullName: 'ФИО', specialty: 'специализация', experienceYears: 'стаж', pricePerHour: 'стоимость',
  city: 'город', about: 'описание', schedule: 'расписание',
};

const toForm = (doctor) => ({
  fullName: doctor.fullName,
  specialty: doctor.specialty,
  experienceYears: String(doctor.experienceYears),
  pricePerHour: String(doctor.pricePerHour),
  city: doctor.city || '',
  about: doctor.about || '',
  schedule: doctor.schedule,
});

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Правка карточки с оптимистической блокировкой. «Тронутые» поля — те, что
 * отличаются от последней известной версии с сервера (base). Когда приходит
 * более новая версия (фоновая проверка или ответ 409), нетронутые поля
 * заменяются серверными, а введённое пользователем остаётся в форме.
 */
export function DoctorEditor({ doctor, onSaved, onCancel }) {
  const limits = useLimits();
  const notify = useToast();
  const [base, setBase] = useState(doctor);
  const [form, setForm] = useState(() => toForm(doctor));
  const [errors, setErrors] = useState({});
  const [sync, setSync] = useState(null);
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);

  const baseForm = useMemo(() => toForm(base), [base]);
  const touched = FIELDS.filter((field) => !same(form[field], baseForm[field]));

  const applyRemote = (remote, reason) => {
    const remoteForm = toForm(remote);
    const changed = FIELDS.filter((field) => !same(remoteForm[field], baseForm[field]));
    const conflicts = changed.filter((field) => touched.includes(field) && !same(form[field], remoteForm[field]));
    setForm((prev) => {
      const next = { ...prev };
      FIELDS.forEach((field) => { if (!touched.includes(field)) next[field] = remoteForm[field]; });
      return next;
    });
    setBase(remote);
    setSync({ reason, changed, conflicts, remote: remoteForm });
  };

  useRevisionSync({
    enabled: true,
    load: () => fetchDoctor(doctor.id),
    revision: base.revision,
    intervalMs: limits.SYNC_POLL_MS,
    onNewer: (remote) => applyRemote(remote, 'poll'),
  });

  const set = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: null }));
  };

  const setDay = (key, entry) => set('schedule', { ...form.schedule, [key]: entry });

  const validate = () => ({
    fullName: v.personName(form.fullName, limits),
    specialty: v.specialty(form.specialty, limits),
    experienceYears: v.integer(form.experienceYears, limits.MIN_EXPERIENCE, limits.MAX_EXPERIENCE, 'стаж'),
    pricePerHour: v.price(form.pricePerHour, limits),
    city: v.city(form.city, limits),
    about: v.text(form.about, limits.MAX_ABOUT, 'описание'),
    schedule: v.schedule(form.schedule, limits),
  });

  const save = async (event) => {
    event.preventDefault();
    if (touched.length === 0) {
      notify('Изменений нет', 'info');
      return;
    }
    const next = validate();
    setErrors(next);
    if (v.hasErrors(next)) return;
    const payload = { revision: base.revision };
    touched.forEach((field) => { payload[field] = form[field]; });
    setBusy(true);
    setFailure('');
    try {
      const saved = await updateDoctor(doctor.id, payload);
      notify('Карточка сохранена');
      onSaved(saved);
    } catch (err) {
      if (err.code === 'STALE_REVISION' && err.current) applyRemote(err.current, 'conflict');
      else {
        setFailure(err.message);
        if (err.details) setErrors(err.details);
      }
    } finally {
      setBusy(false);
    }
  };

  const remoteHint = (field) => {
    if (!sync?.conflicts.includes(field)) return null;
    const value = field === 'schedule' ? 'другое расписание' : sync.remote[field] || 'пусто';
    return `На сервере сейчас: ${value}`;
  };

  return (
    <form className="section editor" onSubmit={save} noValidate>
      <header className="editor__head">
        <h2 className="section__title">Редактирование карточки</h2>
        <span className="muted">Версия {base.revision}</span>
      </header>

      {sync && (
        <Notice tone="warning" onClose={() => setSync(null)}>
          <strong>{sync.reason === 'conflict' ? 'Сохранение остановлено.' : 'Карточку только что изменил другой пользователь.'}</strong>{' '}
          {sync.changed.length > 0 && <>Изменено: {sync.changed.map((f) => LABELS[f]).join(', ')}. </>}
          Ваши правки остались в форме{sync.conflicts.length > 0 ? ', совпадающие поля подсвечены' : ''}, остальные поля обновлены.
          {' '}Проверьте и сохраните ещё раз — тогда ваша версия заменит серверную.
        </Notice>
      )}
      {failure && <Notice tone="error">{failure}</Notice>}

      <div className="grid-2">
        <Field label="ФИО" htmlFor="ed-name" error={errors.fullName || remoteHint('fullName')}>
          <input id="ed-name" className={`input${touched.includes('fullName') ? ' is-touched' : ''}`} value={form.fullName}
            maxLength={limits.MAX_FULL_NAME} onChange={(e) => set('fullName', e.target.value)} />
        </Field>
        <Field label="Специализация" htmlFor="ed-spec" error={errors.specialty || remoteHint('specialty')}>
          <input id="ed-spec" className={`input${touched.includes('specialty') ? ' is-touched' : ''}`} value={form.specialty}
            maxLength={limits.MAX_SPECIALTY} onChange={(e) => set('specialty', e.target.value)} />
        </Field>
        <Field label="Стаж, лет" htmlFor="ed-exp" error={errors.experienceYears || remoteHint('experienceYears')}>
          <input id="ed-exp" className={`input${touched.includes('experienceYears') ? ' is-touched' : ''}`} inputMode="numeric"
            value={form.experienceYears} onChange={(e) => set('experienceYears', e.target.value.replace(/[^\d]/g, ''))} maxLength={3} />
        </Field>
        <Field label="Стоимость часа, BYN" htmlFor="ed-price" error={errors.pricePerHour || remoteHint('pricePerHour')}>
          <input id="ed-price" className={`input${touched.includes('pricePerHour') ? ' is-touched' : ''}`} inputMode="decimal"
            value={form.pricePerHour} onChange={(e) => set('pricePerHour', e.target.value.replace(/[^\d.,]/g, ''))} maxLength={9} />
        </Field>
        <Field label="Город" htmlFor="ed-city" error={errors.city || remoteHint('city')} hint="По нему показывается погода">
          <input id="ed-city" className={`input${touched.includes('city') ? ' is-touched' : ''}`} value={form.city}
            maxLength={limits.MAX_CITY} onChange={(e) => set('city', e.target.value)} />
        </Field>
      </div>

      <Field label="О враче" htmlFor="ed-about" error={errors.about || remoteHint('about')}
        counter={`${form.about.length}/${limits.MAX_ABOUT}`}>
        <textarea id="ed-about" className={`input textarea${touched.includes('about') ? ' is-touched' : ''}`} rows={5}
          maxLength={limits.MAX_ABOUT} value={form.about} onChange={(e) => set('about', e.target.value)} />
      </Field>

      <Field label="Часы приёма" error={errors.schedule || remoteHint('schedule')}>
        <ul className={`schedule-editor${touched.includes('schedule') ? ' is-touched' : ''}`}>
          {WEEKDAYS.map((day) => {
            const entry = form.schedule?.[day.key];
            return (
              <li key={day.key}>
                <label className="check">
                  <input type="checkbox" checked={Boolean(entry)}
                    onChange={(e) => setDay(day.key, e.target.checked ? { from: '09:00', to: '17:00' } : null)} />
                  <span>{day.label}</span>
                </label>
                {entry ? (
                  <span className="schedule-editor__times">
                    <input type="time" className="input input--sm" step={300} value={entry.from} aria-label={`${day.label}: начало`}
                      onChange={(e) => setDay(day.key, { ...entry, from: e.target.value })} />
                    <span>—</span>
                    <input type="time" className="input input--sm" step={300} value={entry.to} aria-label={`${day.label}: конец`}
                      onChange={(e) => setDay(day.key, { ...entry, to: e.target.value })} />
                  </span>
                ) : <span className="muted">выходной</span>}
              </li>
            );
          })}
        </ul>
      </Field>

      <div className="editor__actions">
        <span className="muted">{touched.length ? `Изменено полей: ${touched.length}` : 'Изменений нет'}</span>
        <button type="button" className="btn btn--ghost" onClick={onCancel}>Отмена</button>
        <button className="btn btn--primary" disabled={busy}><Icon name="check" size={16} /> {busy ? 'Сохраняем…' : 'Сохранить'}</button>
      </div>
    </form>
  );
}

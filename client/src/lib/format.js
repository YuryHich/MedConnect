// Подписи, форматирование дат, денег и погоды.
export const ROLE_LABELS = { patient: 'Пациент', doctor: 'Врач', admin: 'Администратор' };
export const STATUS_LABELS = { planned: 'Назначена', completed: 'Проведена', cancelled: 'Отменена' };
export const FORMAT_LABELS = { chat: 'Чат', video: 'Видео' };
export const WEEKDAYS = [
  { key: 'mon', short: 'Пн', label: 'Понедельник' },
  { key: 'tue', short: 'Вт', label: 'Вторник' },
  { key: 'wed', short: 'Ср', label: 'Среда' },
  { key: 'thu', short: 'Чт', label: 'Четверг' },
  { key: 'fri', short: 'Пт', label: 'Пятница' },
  { key: 'sat', short: 'Сб', label: 'Суббота' },
  { key: 'sun', short: 'Вс', label: 'Воскресенье' },
];

const parseIso = (iso) => new Date(`${iso}T00:00:00`);

export function formatDate(iso, options = { day: 'numeric', month: 'long', year: 'numeric' }) {
  if (!iso) return '—';
  return parseIso(iso).toLocaleDateString('ru-RU', options);
}

export const formatDay = (iso) => formatDate(iso, { weekday: 'short', day: 'numeric', month: 'short' });

export function formatDateTime(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export const formatTime = (value) => new Date(value).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

export function formatMoney(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  return `${number.toLocaleString('ru-RU', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} BYN`;
}

export function plural(n, one, few, many) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export const years = (n) => `${n} ${plural(n, 'год', 'года', 'лет')}`;
export const reviewsWord = (n) => `${n} ${plural(n, 'отзыв', 'отзыва', 'отзывов')}`;

export function initials(name) {
  return String(name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

export function todayIso() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now - offset).toISOString().slice(0, 10);
}

export function minutesBetween(start, end) {
  const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  return toMin(end) - toMin(start);
}

export function addMinutes(time, minutes) {
  const total = Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) + minutes;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

const WEATHER = [
  [[0], 'Ясно'],
  [[1, 2], 'Переменная облачность'],
  [[3], 'Пасмурно'],
  [[45, 48], 'Туман'],
  [[51, 53, 55, 56, 57], 'Морось'],
  [[61, 63, 65, 66, 67], 'Дождь'],
  [[71, 73, 75, 77], 'Снег'],
  [[80, 81, 82], 'Ливень'],
  [[85, 86], 'Снегопад'],
  [[95, 96, 99], 'Гроза'],
];

export const weatherLabel = (code) => WEATHER.find(([codes]) => codes.includes(code))?.[1] || '—';

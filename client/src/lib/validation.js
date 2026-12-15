// Клиентские проверки повторяют server/lib/validate.js, чтобы ошибки были видны
// до отправки. Лимиты приходят с сервера (GET /api/config/validation).
const NAME_RE = /^[A-Za-zА-Яа-яЁёІіЎў'’.-]+(?:\s+[A-Za-zА-Яа-яЁёІіЎў'’.-]+){1,4}$/;
const SPECIALTY_RE = /^[A-Za-zА-Яа-яЁёІіЎў0-9\s-]+$/;
const CITY_RE = /^[A-Za-zА-Яа-яЁёІіЎў]+(?:[\s-][A-Za-zА-Яа-яЁёІіЎў]+)*$/;
const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[A-Za-z]{2,}$/;
const INTEGER_RE = /^(0|[1-9]\d*)$/;
const PRICE_RE = /^(0|[1-9]\d*)(?:\.\d{1,2})?$/;
const URL_RE = /https?:\/\/|www\./i;

const collapse = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();

function unsafe(value, label) {
  if (/[<>]/.test(value)) return `${label}: без символов < и >`;
  if (URL_RE.test(value)) return `${label}: без ссылок`;
  return null;
}

export function email(value, limits) {
  const text = String(value ?? '').trim();
  if (!text) return 'Укажите почту';
  if (text.length > limits.MAX_EMAIL) return `Не длиннее ${limits.MAX_EMAIL} символов`;
  return EMAIL_RE.test(text) ? null : 'Формат name@example.com';
}

export function password(value, limits) {
  if (!value) return 'Укажите пароль';
  if (value.length < limits.MIN_PASSWORD) return `Не короче ${limits.MIN_PASSWORD} символов`;
  if (value.length > limits.MAX_PASSWORD) return `Не длиннее ${limits.MAX_PASSWORD} символов`;
  if (/\s/.test(value)) return 'Без пробелов';
  if (!/[A-Za-zА-Яа-яЁё]/.test(value) || !/\d/.test(value)) return 'Нужны буква и цифра';
  return null;
}

export function personName(value, limits) {
  const text = collapse(value);
  if (!text) return 'Укажите имя и фамилию';
  if (text.length > limits.MAX_FULL_NAME) return `Не длиннее ${limits.MAX_FULL_NAME} символов`;
  return unsafe(text, 'ФИО') || (NAME_RE.test(text) ? null : 'Имя и фамилия буквами через пробел');
}

export function specialty(value, limits) {
  const text = collapse(value);
  if (!text) return 'Укажите специализацию';
  if (text.length < 2) return 'Слишком коротко';
  if (text.length > limits.MAX_SPECIALTY) return `Не длиннее ${limits.MAX_SPECIALTY} символов`;
  return unsafe(text, 'Специализация') || (SPECIALTY_RE.test(text) ? null : 'Буквы, цифры, пробел и дефис');
}

export function city(value, limits) {
  const text = collapse(value);
  if (!text) return null;
  if (text.length > limits.MAX_CITY) return `Не длиннее ${limits.MAX_CITY} символов`;
  return CITY_RE.test(text) && text.length >= 2 ? null : 'Только буквы, пробел и дефис';
}

export function integer(value, min, max, label) {
  const text = String(value ?? '').trim();
  if (!text) return `Укажите ${label}`;
  if (!INTEGER_RE.test(text)) return 'Целое число без ведущих нулей';
  const n = Number(text);
  return n < min || n > max ? `От ${min} до ${max}` : null;
}

export function price(value, limits) {
  const text = String(value ?? '').trim().replace(',', '.');
  if (!text) return 'Укажите стоимость';
  if (!PRICE_RE.test(text)) return 'Число без ведущих нулей, до 2 знаков после точки';
  const n = Number(text);
  return n < limits.MIN_PRICE || n > limits.MAX_PRICE ? `От ${limits.MIN_PRICE} до ${limits.MAX_PRICE} BYN` : null;
}

export function text(value, max, label, required = false) {
  const t = String(value ?? '').trim();
  if (!t) return required ? `Укажите ${label}` : null;
  if (t.length > max) return `Не длиннее ${max} символов`;
  return unsafe(t, label[0].toUpperCase() + label.slice(1));
}

export function schedule(value, limits) {
  const days = Object.entries(value || {}).filter(([, entry]) => entry);
  if (!days.length) return 'Нужен хотя бы один рабочий день';
  for (const [, entry] of days) {
    if (!/^\d{2}:\d{2}$/.test(entry.from) || !/^\d{2}:\d{2}$/.test(entry.to)) return 'Время в формате ЧЧ:ММ';
    const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
    if (toMin(entry.to) - toMin(entry.from) < limits.MIN_WORKDAY_MINUTES) {
      return `Окно не короче ${limits.MIN_WORKDAY_MINUTES} минут, конец позже начала`;
    }
  }
  return null;
}

export const hasErrors = (errors) => Object.values(errors).some(Boolean);

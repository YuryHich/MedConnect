// Серверная валидация всех форм MedConnect. Клиент повторяет эти проверки
// для подсказок, но решение всегда принимается здесь.
// Каждый парсер возвращает { value } или { error }.
const { getLimits } = require('../config/limits');
const { validationError } = require('./errors');
const { WEEKDAYS, toMinutes } = require('./time');

const NAME_RE = /^[A-Za-zА-Яа-яЁёІіЎў'’.-]+(?:\s+[A-Za-zА-Яа-яЁёІіЎў'’.-]+){1,4}$/;
const SPECIALTY_RE = /^[A-Za-zА-Яа-яЁёІіЎў0-9\s-]+$/;
const CITY_RE = /^[A-Za-zА-Яа-яЁёІіЎў]+(?:[\s-][A-Za-zА-Яа-яЁёІіЎў]+)*$/;
const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[A-Za-z]{2,}$/;
const INTEGER_RE = /^(0|[1-9]\d*)$/;
const PRICE_RE = /^(0|[1-9]\d*)(?:\.\d{1,2})?$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CONTROL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const LINE_CONTROL_RE = /[\u0000-\u001F\u007F]/;
const HTML_RE = /[<>]/;
const URL_RE = /https?:\/\/|www\./i;
const LETTER_RE = /[A-Za-zА-Яа-яЁёІіЎў]/g;

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function shapeError(raw, label) {
  if (raw === undefined || raw === null) return null;
  if (Array.isArray(raw)) return `Поле «${label}» передано несколько раз`;
  if (typeof raw === 'object') return `Поле «${label}» имеет некорректный формат`;
  if (typeof raw === 'boolean') return `Поле «${label}» не может быть логическим значением`;
  if (typeof raw !== 'string' && typeof raw !== 'number') return `Поле «${label}» имеет некорректный тип`;
  return null;
}

function asText(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw)) return String(raw);
  return typeof raw === 'string' ? raw : '';
}

const collapse = (value) => value.replace(/\s+/g, ' ').trim();
const capitalize = (text) => text[0].toUpperCase() + text.slice(1);
const letters = (value) => (value.match(LETTER_RE) || []).length;

function safety(value, label, { multiline = false } = {}) {
  if ((multiline ? CONTROL_RE : LINE_CONTROL_RE).test(value)) return `Поле «${label}» содержит служебные символы`;
  if (HTML_RE.test(value)) return `Поле «${label}» не должно содержать символы < и >`;
  if (URL_RE.test(value)) return `Поле «${label}» не должно содержать ссылки`;
  return null;
}

function parseEmail(raw) {
  const err = shapeError(raw, 'почта');
  if (err) return { error: err };
  const value = asText(raw).trim().toLowerCase();
  if (!value) return { error: 'Укажите почту' };
  const { MAX_EMAIL } = getLimits();
  if (value.length > MAX_EMAIL) return { error: `Почта не длиннее ${MAX_EMAIL} символов` };
  if (!EMAIL_RE.test(value)) return { error: 'Почта должна быть в формате name@example.com' };
  return { value };
}

function parsePassword(raw) {
  if (typeof raw !== 'string' || !raw) return { error: 'Укажите пароль' };
  const { MIN_PASSWORD, MAX_PASSWORD } = getLimits();
  if (raw.length < MIN_PASSWORD) return { error: `Пароль не короче ${MIN_PASSWORD} символов` };
  if (raw.length > MAX_PASSWORD) return { error: `Пароль не длиннее ${MAX_PASSWORD} символов` };
  if (/\s/.test(raw)) return { error: 'Пароль не должен содержать пробелы' };
  if (!/[A-Za-zА-Яа-яЁё]/.test(raw) || !/\d/.test(raw)) {
    return { error: 'Пароль должен содержать хотя бы одну букву и одну цифру' };
  }
  return { value: raw };
}

function parsePersonName(raw, label = 'ФИО') {
  const err = shapeError(raw, label);
  if (err) return { error: err };
  const value = collapse(asText(raw));
  if (!value) return { error: `Укажите ${label}` };
  const { MAX_FULL_NAME } = getLimits();
  if (value.length > MAX_FULL_NAME) return { error: `${label} не длиннее ${MAX_FULL_NAME} символов` };
  const unsafe = safety(value, label);
  if (unsafe) return { error: unsafe };
  if (letters(value) < 3 || !NAME_RE.test(value)) {
    return { error: `${label}: имя и фамилия буквами через пробел, можно отчество, дефис и апостроф` };
  }
  return { value };
}

function parseSpecialty(raw) {
  const err = shapeError(raw, 'специализация');
  if (err) return { error: err };
  const value = collapse(asText(raw));
  if (!value) return { error: 'Укажите специализацию' };
  const { MAX_SPECIALTY } = getLimits();
  if (value.length < 2) return { error: 'Специализация слишком короткая' };
  if (value.length > MAX_SPECIALTY) return { error: `Специализация не длиннее ${MAX_SPECIALTY} символов` };
  const unsafe = safety(value, 'специализация');
  if (unsafe) return { error: unsafe };
  if (letters(value) < 2 || !SPECIALTY_RE.test(value)) {
    return { error: 'Специализация: буквы, цифры, пробел и дефис' };
  }
  return { value };
}

function parseCity(raw) {
  const err = shapeError(raw, 'город');
  if (err) return { error: err };
  const value = collapse(asText(raw));
  if (!value) return { value: null };
  const { MAX_CITY } = getLimits();
  if (value.length > MAX_CITY) return { error: `Город не длиннее ${MAX_CITY} символов` };
  if (value.length < 2 || !CITY_RE.test(value)) return { error: 'Город: только буквы, пробел и дефис' };
  return { value };
}

function parseText(raw, { label, required = false, max }) {
  const err = shapeError(raw, label);
  if (err) return { error: err };
  const value = asText(raw).replace(/\r\n/g, '\n').trim();
  if (!value) return required ? { error: `Укажите ${label}` } : { value: '' };
  if (value.length > max) return { error: `${capitalize(label)} не длиннее ${max} символов` };
  const unsafe = safety(value, label, { multiline: true });
  if (unsafe) return { error: unsafe };
  return { value };
}

function parseInteger(raw, label, min, max) {
  const err = shapeError(raw, label);
  if (err) return { error: err };
  const text = asText(raw).trim();
  if (!text) return { error: `Укажите ${label}` };
  if (!INTEGER_RE.test(text)) return { error: `${capitalize(label)}: целое число без ведущих нулей` };
  const value = Number(text);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    return { error: `${capitalize(label)}: от ${min} до ${max}` };
  }
  return { value };
}

function parsePrice(raw, label = 'стоимость часа') {
  const err = shapeError(raw, label);
  if (err) return { error: err };
  const text = asText(raw).trim().replace(',', '.');
  if (!text) return { error: `Укажите ${label}` };
  const { MIN_PRICE, MAX_PRICE } = getLimits();
  if (!PRICE_RE.test(text)) return { error: `${capitalize(label)}: число без ведущих нулей, до двух знаков после точки` };
  const value = Number(text);
  if (value < MIN_PRICE || value > MAX_PRICE) {
    return { error: `${capitalize(label)}: от ${MIN_PRICE} до ${MAX_PRICE} BYN` };
  }
  return { value };
}

function parseDate(raw, label = 'дата') {
  const err = shapeError(raw, label);
  if (err) return { error: err };
  const value = asText(raw).trim();
  if (!value) return { error: `Укажите ${label}` };
  if (!DATE_RE.test(value)) return { error: `${capitalize(label)}: формат ГГГГ-ММ-ДД` };
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    return { error: `${capitalize(label)}: такого дня нет в календаре` };
  }
  return { value };
}

function parseTime(raw, label) {
  const err = shapeError(raw, label);
  if (err) return { error: err };
  const value = asText(raw).trim();
  if (!value) return { error: `Укажите ${label}` };
  if (toMinutes(value) === null) return { error: `${capitalize(label)}: формат ЧЧ:ММ` };
  return { value };
}

function parseEnum(raw, label, allowed) {
  const err = shapeError(raw, label);
  if (err) return { error: err };
  const value = asText(raw).trim();
  if (!value) return { error: `Укажите ${label}` };
  if (!allowed.includes(value)) return { error: `${capitalize(label)}: допустимо ${allowed.join(', ')}` };
  return { value };
}

function parseId(raw) {
  const { MAX_ID } = getLimits();
  const text = asText(raw).trim();
  if (!/^[1-9]\d{0,8}$/.test(text)) return null;
  const id = Number(text);
  return id <= MAX_ID ? id : null;
}

// Расписание: { mon: { from: '09:00', to: '17:00' } | null, ... } для всех семи дней
function parseSchedule(raw) {
  if (!isPlainObject(raw)) return { error: 'Расписание должно быть объектом по дням недели' };
  const extra = Object.keys(raw).filter((key) => !WEEKDAYS.includes(key));
  if (extra.length) return { error: `Расписание: неизвестные дни ${extra.join(', ')}` };
  const { MIN_WORKDAY_MINUTES } = getLimits();
  const value = {};
  for (const day of WEEKDAYS) {
    const entry = raw[day];
    if (entry === undefined || entry === null) {
      value[day] = null;
      continue;
    }
    if (!isPlainObject(entry) || Object.keys(entry).some((k) => k !== 'from' && k !== 'to')) {
      return { error: 'Расписание: у рабочего дня только поля from и to' };
    }
    const from = toMinutes(entry.from);
    const to = toMinutes(entry.to);
    if (from === null || to === null) return { error: 'Расписание: время в формате ЧЧ:ММ' };
    if (to - from < MIN_WORKDAY_MINUTES) {
      return { error: `Расписание: рабочее окно не короче ${MIN_WORKDAY_MINUTES} минут, конец позже начала` };
    }
    value[day] = { from: entry.from, to: entry.to };
  }
  if (!WEEKDAYS.some((day) => value[day])) return { error: 'Расписание: нужен хотя бы один рабочий день' };
  return { value };
}

/**
 * Проверяет тело запроса по спецификации { поле: парсер }.
 * partial = true — проверяются только переданные поля, но хотя бы одно.
 * Лишние поля (кроме allowExtra) — ошибка. Возвращает очищенные значения или бросает 400.
 */
function validateBody(input, spec, { partial = false, allowExtra = [] } = {}) {
  if (!isPlainObject(input)) throw validationError({ _: 'Тело запроса должно быть JSON-объектом' });
  const details = {};
  const values = {};
  const extra = Object.keys(input).filter((key) => !(key in spec) && !allowExtra.includes(key));
  if (extra.length) details._ = `Недопустимые поля: ${extra.join(', ')}`;

  const fields = partial ? Object.keys(spec).filter((key) => key in input) : Object.keys(spec);
  if (partial && fields.length === 0 && !details._) details._ = 'Нет полей для сохранения';
  fields.forEach((field) => {
    const result = spec[field](input[field]);
    if (result.error) details[field] = result.error;
    else values[field] = result.value;
  });
  if (Object.keys(details).length) throw validationError(details);
  return values;
}

module.exports = {
  isPlainObject,
  parseEmail,
  parsePassword,
  parsePersonName,
  parseSpecialty,
  parseCity,
  parseText,
  parseInteger,
  parsePrice,
  parseDate,
  parseTime,
  parseEnum,
  parseId,
  parseSchedule,
  validateBody,
};

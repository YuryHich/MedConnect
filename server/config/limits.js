// Загрузка числовых лимитов из config/validation.txt.
// Файл перечитывается только при изменении времени модификации.
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, 'validation.txt');

const DEFAULTS = Object.freeze({
  MAX_EMAIL: 254,
  MIN_PASSWORD: 8,
  MAX_PASSWORD: 72,
  MAX_FULL_NAME: 120,
  MAX_SPECIALTY: 80,
  MAX_ABOUT: 2000,
  MAX_CITY: 60,
  MIN_EXPERIENCE: 0,
  MAX_EXPERIENCE: 70,
  MIN_PRICE: 0,
  MAX_PRICE: 10000,
  MIN_RATING: 1,
  MAX_RATING: 5,
  MAX_COMMENT: 1000,
  MAX_CHAT_MESSAGE: 1000,
  BOOKING_DAYS_AHEAD: 90,
  SLOT_MINUTES: 30,
  MIN_CONSULTATION_MINUTES: 15,
  MAX_CONSULTATION_MINUTES: 120,
  MIN_WORKDAY_MINUTES: 30,
  VERIFY_TOKEN_HOURS: 24,
  RESET_TOKEN_MINUTES: 60,
  MAIL_RESEND_SECONDS: 60,
  LIMIT_MAX: 50,
  QUERY_MAX: 80,
  BODY_LIMIT_KB: 32,
  AUTH_RATE_WINDOW_MS: 600000,
  AUTH_RATE_MAX: 30,
  SYNC_POLL_MS: 4000,
  MAX_ID: 999999999,
});

let cached = { ...DEFAULTS };
let cachedMtime = 0;

function parse(text) {
  const result = { ...DEFAULTS };
  text.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const match = /^([A-Z_]+)\s*=\s*(-?\d+)$/.exec(trimmed);
    if (!match) {
      console.warn(`validation.txt: строка пропущена «${trimmed}»`);
      return;
    }
    const [, key, raw] = match;
    if (!(key in DEFAULTS)) {
      console.warn(`validation.txt: неизвестный ключ ${key}`);
      return;
    }
    result[key] = Number(raw);
  });
  return Object.freeze(result);
}

function getLimits() {
  try {
    const { mtimeMs } = fs.statSync(FILE);
    if (mtimeMs !== cachedMtime) {
      cached = parse(fs.readFileSync(FILE, 'utf8'));
      cachedMtime = mtimeMs;
    }
  } catch (err) {
    if (cachedMtime !== -1) {
      console.warn('validation.txt недоступен, используются значения по умолчанию:', err.message);
      cached = DEFAULTS;
      cachedMtime = -1;
    }
  }
  return cached;
}

module.exports = { getLimits, DEFAULTS };

// Простой ограничитель частоты в памяти процесса для форм входа, регистрации и писем.
const { getLimits } = require('../config/limits');
const { httpError } = require('../lib/errors');

const buckets = new Map();

function authRateLimit(req, res, next) {
  const { AUTH_RATE_WINDOW_MS, AUTH_RATE_MAX } = getLimits();
  const key = `${req.ip}|${req.baseUrl}${req.path}`;
  const now = Date.now();
  const recent = (buckets.get(key) || []).filter((ts) => now - ts < AUTH_RATE_WINDOW_MS);
  if (recent.length >= AUTH_RATE_MAX) {
    buckets.set(key, recent);
    const retry = Math.ceil((AUTH_RATE_WINDOW_MS - (now - recent[0])) / 1000);
    res.set('Retry-After', String(retry));
    return next(httpError(429, `Слишком много попыток. Повторите через ${Math.ceil(retry / 60)} мин.`, {
      code: 'RATE_LIMIT',
    }));
  }
  recent.push(now);
  buckets.set(key, recent);
  return next();
}

setInterval(() => {
  const { AUTH_RATE_WINDOW_MS } = getLimits();
  const now = Date.now();
  for (const [key, list] of buckets) {
    if (!list.some((ts) => now - ts < AUTH_RATE_WINDOW_MS)) buckets.delete(key);
  }
}, 60000).unref();

module.exports = { authRateLimit };

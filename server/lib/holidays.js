// Государственные праздники Беларуси из Nager.Date (без ключа API).
// При недоступности сервиса запись не блокируется, в лог пишется предупреждение.
const BASE_URL = process.env.HOLIDAYS_API_URL || 'https://date.nager.at/api/v3';
const COUNTRY = 'BY';
const TTL_MS = 12 * 3600 * 1000;
const RETRY_MS = 10 * 60 * 1000;

const cache = new Map();

async function fetchYear(year) {
  const response = await fetch(`${BASE_URL}/PublicHolidays/${year}/${COUNTRY}`, {
    signal: AbortSignal.timeout(4000),
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const list = await response.json();
  if (!Array.isArray(list)) throw new Error('unexpected payload');
  return list
    .filter((item) => typeof item?.date === 'string')
    .map((item) => ({ date: item.date, name: item.localName || item.name }));
}

async function holidaysFor(year) {
  const cached = cache.get(year);
  if (cached && cached.expires > Date.now()) return cached;
  try {
    const items = await fetchYear(year);
    const entry = { items, available: true, expires: Date.now() + TTL_MS };
    cache.set(year, entry);
    return entry;
  } catch (err) {
    console.warn(`[holidays] Nager.Date недоступен (${year}): ${err.message}`);
    const entry = { items: cached?.items || [], available: Boolean(cached?.items), expires: Date.now() + RETRY_MS };
    cache.set(year, entry);
    return entry;
  }
}

async function findHoliday(isoDate) {
  const { items } = await holidaysFor(Number(isoDate.slice(0, 4)));
  return items.find((item) => item.date === isoDate) || null;
}

module.exports = { holidaysFor, findHoliday };

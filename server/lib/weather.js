// Погода в городе врача через Open-Meteo (геокодинг + прогноз, без ключа API).
const GEO_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const TTL_MS = 30 * 60 * 1000;

const cache = new Map();

async function getJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(5000), headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

async function load(city) {
  const geo = await getJson(`${GEO_URL}?${new URLSearchParams({ name: city, count: '1', language: 'ru', format: 'json' })}`);
  const place = geo?.results?.[0];
  if (!place) return null;
  const params = new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    current: 'temperature_2m,weather_code,wind_speed_10m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min',
    forecast_days: '3',
    timezone: 'auto',
  });
  const data = await getJson(`${FORECAST_URL}?${params}`);
  return {
    city: place.name,
    country: place.country || null,
    current: {
      temperature: data?.current?.temperature_2m ?? null,
      code: data?.current?.weather_code ?? null,
      wind: data?.current?.wind_speed_10m ?? null,
    },
    daily: (data?.daily?.time || []).map((date, index) => ({
      date,
      code: data.daily.weather_code?.[index] ?? null,
      max: data.daily.temperature_2m_max?.[index] ?? null,
      min: data.daily.temperature_2m_min?.[index] ?? null,
    })),
  };
}

async function weatherFor(city) {
  const key = city.toLowerCase();
  const cached = cache.get(key);
  if (cached && cached.expires > Date.now()) return cached.value;
  try {
    const value = await load(city);
    cache.set(key, { value, expires: Date.now() + TTL_MS });
    return value;
  } catch (err) {
    console.warn(`[weather] Open-Meteo недоступен для «${city}»: ${err.message}`);
    return null;
  }
}

module.exports = { weatherFor };

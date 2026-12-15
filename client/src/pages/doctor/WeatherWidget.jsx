import { useEffect, useState } from 'react';
import { fetchWeather } from '../../api';
import { Icon } from '../../components/Icon';
import { formatDay, weatherLabel } from '../../lib/format';

// Погода в городе врача (Open-Meteo через backend). Без города или при сбое блок скрыт.
export function WeatherWidget({ doctorId, city }) {
  const [weather, setWeather] = useState(null);

  useEffect(() => {
    setWeather(null);
    if (!city) return;
    fetchWeather(doctorId).then((data) => setWeather(data.available ? data : null)).catch(() => {});
  }, [doctorId, city]);

  if (!weather) return null;
  const round = (n) => (n === null || n === undefined ? '—' : Math.round(n));

  return (
    <section className="panel weather">
      <header className="panel__head">
        <span className="panel__title"><Icon name="sun" size={16} /> Погода · {weather.city}</span>
        <small className="muted">Open-Meteo</small>
      </header>
      <div className="weather__now">
        <span className="weather__temp">{round(weather.current.temperature)}°</span>
        <span>
          {weatherLabel(weather.current.code)}
          <small className="muted"> · ветер {round(weather.current.wind)} км/ч</small>
        </span>
      </div>
      <ul className="weather__days">
        {weather.daily.map((day) => (
          <li key={day.date}>
            <span>{formatDay(day.date)}</span>
            <span className="muted">{weatherLabel(day.code)}</span>
            <strong>{round(day.min)}…{round(day.max)}°</strong>
          </li>
        ))}
      </ul>
    </section>
  );
}

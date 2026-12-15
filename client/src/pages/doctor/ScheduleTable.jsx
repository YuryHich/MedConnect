import { WEEKDAYS } from '../../lib/format';

export function ScheduleTable({ schedule }) {
  const today = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date().getDay()];
  return (
    <ul className="schedule">
      {WEEKDAYS.map((day) => {
        const entry = schedule?.[day.key];
        return (
          <li key={day.key} className={`${entry ? '' : 'is-off'}${day.key === today ? ' is-today' : ''}`}>
            <span className="schedule__day">{day.short}</span>
            <span className="schedule__hours">
              {entry
                ? <><span>{entry.from}</span><span className="schedule__dash">–</span><span>{entry.to}</span></>
                : <><span className="schedule__off-short" aria-hidden="true">—</span><span className="schedule__off-long">выходной</span></>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

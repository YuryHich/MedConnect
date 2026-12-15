// Правила записи на консультацию: окно записи, расписание врача, праздники,
// пересечения с другими записями врача и самого пациента.
const { Op } = require('sequelize');
const { Consultation } = require('../models');
const { getLimits } = require('../config/limits');
const { httpError } = require('./errors');
const { findHoliday } = require('./holidays');
const { nowLocal, addDays, weekdayKey, toMinutes, fromMinutes } = require('./time');

const bookingError = (message, field) => httpError(400, message, {
  code: 'BOOKING_RULE',
  details: field ? { [field]: message } : undefined,
});

function windowFor(doctor, date) {
  const entry = doctor.schedule?.[weekdayKey(date)];
  if (!entry) return null;
  return { from: toMinutes(entry.from), to: toMinutes(entry.to), label: `${entry.from}–${entry.to}` };
}

function bookingRange() {
  const { BOOKING_DAYS_AHEAD } = getLimits();
  const today = nowLocal().date;
  return { min: today, max: addDays(today, BOOKING_DAYS_AHEAD) };
}

function busyQuery(where, date, startTime, endTime) {
  return {
    ...where,
    date,
    status: 'planned',
    startTime: { [Op.lt]: endTime },
    endTime: { [Op.gt]: startTime },
  };
}

async function daySchedule(doctor, date) {
  const { SLOT_MINUTES } = getLimits();
  const range = bookingRange();
  const now = nowLocal();
  const holiday = await findHoliday(date);
  const win = windowFor(doctor, date);
  const busy = await Consultation.findAll({
    where: { doctorId: doctor.id, date, status: 'planned' },
    attributes: ['startTime', 'endTime'],
    order: [['startTime', 'ASC']],
  });
  const result = {
    date,
    range,
    holiday: holiday ? holiday.name : null,
    window: win ? win.label : null,
    busy: busy.map((row) => ({ startTime: row.startTime, endTime: row.endTime })),
    slots: [],
  };
  if (!win || holiday || date < range.min || date > range.max) return result;
  for (let start = win.from; start + SLOT_MINUTES <= win.to; start += SLOT_MINUTES) {
    const end = start + SLOT_MINUTES;
    const past = date === now.date && start <= now.minutes;
    const taken = result.busy.some((b) => toMinutes(b.startTime) < end && toMinutes(b.endTime) > start);
    result.slots.push({ startTime: fromMinutes(start), endTime: fromMinutes(end), free: !past && !taken });
  }
  return result;
}

function nextWorkingDay(doctor) {
  const now = nowLocal();
  for (let i = 0; i < 14; i += 1) {
    const date = addDays(now.date, i);
    const win = windowFor(doctor, date);
    if (win && (i > 0 || now.minutes + getLimits().SLOT_MINUTES <= win.to)) return date;
  }
  return null;
}

/**
 * Проверка вызывается внутри транзакции, где строка врача уже заблокирована:
 * две одновременные записи на один слот выполняются по очереди.
 */
async function assertBookable({ doctor, user, date, startTime, endTime, transaction }) {
  const { MIN_CONSULTATION_MINUTES, MAX_CONSULTATION_MINUTES } = getLimits();
  if (!doctor || !doctor.isActive) throw httpError(404, 'Врач не найден или не принимает');
  if (user.doctorId === doctor.id) throw bookingError('Нельзя записаться на консультацию к самому себе', 'doctorId');

  const range = bookingRange();
  if (date < range.min) throw bookingError('Нельзя записаться на прошедший день', 'date');
  if (date > range.max) throw bookingError(`Запись открыта до ${range.max}`, 'date');

  const start = toMinutes(startTime);
  const end = toMinutes(endTime);
  if (start % 5 || end % 5) throw bookingError('Время указывается с шагом 5 минут', 'startTime');
  const duration = end - start;
  if (duration < MIN_CONSULTATION_MINUTES || duration > MAX_CONSULTATION_MINUTES) {
    throw bookingError(`Длительность консультации от ${MIN_CONSULTATION_MINUTES} до ${MAX_CONSULTATION_MINUTES} минут`, 'endTime');
  }
  const now = nowLocal();
  if (date === now.date && start <= now.minutes) throw bookingError('Это время сегодня уже прошло', 'startTime');

  const win = windowFor(doctor, date);
  if (!win) throw bookingError('В этот день врач не принимает', 'date');
  if (start < win.from || end > win.to) throw bookingError(`Врач принимает в этот день ${win.label}`, 'startTime');

  const holiday = await findHoliday(date);
  if (holiday) throw bookingError(`${date} — государственный праздник (${holiday.name}), запись закрыта`, 'date');

  const doctorBusy = await Consultation.findOne({
    where: busyQuery({ doctorId: doctor.id }, date, startTime, endTime),
    transaction,
  });
  if (doctorBusy) {
    throw httpError(409, `Время пересекается с другой записью ${doctorBusy.startTime}–${doctorBusy.endTime}`, {
      code: 'SLOT_TAKEN',
      details: { startTime: 'Это время уже занято' },
    });
  }
  const ownBusy = await Consultation.findOne({
    where: busyQuery({ userId: user.id }, date, startTime, endTime),
    transaction,
  });
  if (ownBusy) {
    throw httpError(409, `У вас уже есть запись на ${ownBusy.startTime}–${ownBusy.endTime} в этот день`, {
      code: 'OWN_OVERLAP',
      details: { startTime: 'Пересекается с вашей другой записью' },
    });
  }
  return duration;
}

module.exports = { daySchedule, assertBookable, nextWorkingDay, bookingRange };

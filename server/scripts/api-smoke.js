// Проверка ключевых правил API на демо-данных: роли, конфликт версий (409),
// последний администратор, запись по расписанию, валидация.
// Запуск: API_URL=http://localhost:3000/api node scripts/api-smoke.js
// Скрипт создаёт тестовые записи и пользователей и в конце удаляет пользователей.
require('dotenv').config();
const { sequelize, User, Doctor } = require('../models');
const { createMailToken } = require('../lib/tokens');

const API = (process.env.API_URL || `http://localhost:${process.env.PORT || 3000}/api`).replace(/\/$/, '');
let failures = 0;

async function call(method, path, { token, body } = {}) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  return { status: response.status, data };
}

function check(name, condition, extra) {
  if (condition) console.log(`  ok   ${name}`);
  else {
    failures += 1;
    console.log(`  FAIL ${name}`, extra === undefined ? '' : JSON.stringify(extra));
  }
}

const login = async (email, password) => (await call('POST', '/auth/login', { body: { email, password } })).data;

// Пользователь создаётся напрямую в базе, чтобы тест не слал письма на несуществующие адреса;
// сама регистрация через API проверяется с SMOKE_REGISTER_EMAIL=<ваш ящик>
async function createVerifiedUser(email, fullName) {
  const password = 'Smoke12345';
  await User.destroy({ where: { email } });
  await User.create({ email, fullName, role: 'patient', passwordHash: await User.hashPassword(password) });
  const denied = await call('POST', '/auth/login', { body: { email, password } });
  check('вход без подтверждения -> 403 EMAIL_NOT_VERIFIED', denied.data?.code === 'EMAIL_NOT_VERIFIED', denied);
  const { token, hash } = createMailToken();
  await User.update(
    { verifyTokenHash: hash, verifyTokenExpiresAt: new Date(Date.now() + 60000) },
    { where: { email } }
  );
  const verified = await call('POST', '/auth/verify-email', { body: { token } });
  check('подтверждение почты выдаёт сеанс', Boolean(verified.data?.token), verified);
  return verified.data;
}

function nextDate(schedule, weekdayNames) {
  const date = new Date();
  for (let i = 1; i < 30; i += 1) {
    date.setUTCDate(date.getUTCDate() + 1);
    const key = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][date.getUTCDay()];
    if (schedule[key] && weekdayNames.includes(key)) return date.toISOString().slice(0, 10);
  }
  return null;
}

async function main() {
  console.log(`API: ${API}`);
  const admin = await login('admin@medconnect.by', 'Admin123!');
  const doctor = await login('doctor@medconnect.by', 'Doctor123!');
  const patient = await login('patient@medconnect.by', 'Patient123!');
  check('вход трёх демо-ролей', admin?.token && doctor?.token && patient?.token);
  check('у демо-врача есть карточка', Boolean(doctor?.user?.doctorId), doctor?.user);

  console.log('валидация');
  const badReg = await call('POST', '/auth/register', { body: { email: 'bad', password: '1', fullName: '<b>' } });
  check('регистрация с мусором -> 400 и ошибки по полям', badReg.status === 400 && badReg.data?.details?.email
    && badReg.data?.details?.password && badReg.data?.details?.fullName, badReg.data);
  const extra = await call('POST', '/auth/register', { body: { email: 'a@b.by', password: 'abc12345', fullName: 'Иван Иванов', role: 'admin' } });
  check('регистрация с полем role -> 400', extra.status === 400, extra.data);
  const badJson = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{oops' });
  check('битый JSON -> 400', badJson.status === 400);
  if (process.env.SMOKE_REGISTER_EMAIL) {
    const email = process.env.SMOKE_REGISTER_EMAIL.toLowerCase();
    await User.destroy({ where: { email } });
    const reg = await call('POST', '/auth/register', { body: { email, password: 'Smoke12345', fullName: 'Проверка Регистрации' } });
    check(`регистрация через API и письмо на ${email}`, reg.status === 201 && reg.data.mailSent, reg.data);
    await User.destroy({ where: { email } });
  }

  console.log('права');
  const doctorId = doctor.user.doctorId;
  const users = await call('GET', '/users', { token: patient.token });
  check('пациент не видит список пользователей -> 403', users.status === 403);
  const stats = await call('GET', '/stats', { token: doctor.token });
  check('врач не видит статистику -> 403', stats.status === 403);
  const card = await call('GET', `/doctors/${doctorId}`, { token: doctor.token });
  check('врач может править свою карточку', card.data?.canEdit === true);
  const foreign = await call('PATCH', `/doctors/${doctorId}`, { token: patient.token, body: { revision: card.data.revision, about: 'x' } });
  check('пациент не правит карточку -> 403', foreign.status === 403);

  console.log('конфликт версий карточки');
  const rev = card.data.revision;
  const first = await call('PATCH', `/doctors/${doctorId}`, { token: doctor.token, body: { revision: rev, about: `Правка врача ${Date.now()}` } });
  check('первое сохранение -> 200', first.status === 200, first.data);
  const stale = await call('PATCH', `/doctors/${doctorId}`, { token: admin.token, body: { revision: rev, pricePerHour: 99 } });
  check('второе со старой версией -> 409 STALE_REVISION', stale.status === 409 && stale.data?.code === 'STALE_REVISION', stale.data);
  check('в 409 пришла свежая карточка', stale.data?.current?.revision === rev + 1 && stale.data?.current?.about === first.data.about);
  const retry = await call('PATCH', `/doctors/${doctorId}`, { token: admin.token, body: { revision: stale.data.current.revision, pricePerHour: first.data.pricePerHour } });
  check('повтор с новой версией -> 200', retry.status === 200, retry.data);
  const badCard = await call('PATCH', `/doctors/${doctorId}`, { token: admin.token, body: { revision: retry.data.revision, experienceYears: '007', schedule: { mon: { from: '18:00', to: '09:00' } } } });
  check('стаж с ведущими нулями и обратное окно -> 400', badCard.status === 400 && badCard.data?.details?.experienceYears && badCard.data?.details?.schedule, badCard.data);

  console.log('запись на консультацию');
  const target = (await call('GET', '/doctors?search=Дубовик')).data.items[0];
  const date = nextDate(target.schedule, ['tue', 'wed', 'thu']);
  const slots = await call('GET', `/doctors/${target.id}/slots?date=${date}`);
  const free = slots.data.slots.filter((slot) => slot.free);
  check('есть свободные слоты или день — праздник', free.length > 0 || Boolean(slots.data.holiday), slots.data);
  if (free.length) {
    const slot = free[free.length - 1];
    const booking = { doctorId: target.id, date, startTime: slot.startTime, endTime: slot.endTime, format: 'chat' };
    const made = await call('POST', '/consultations', { token: patient.token, body: booking });
    check('запись в свободный слот -> 201', made.status === 201, made.data);
    const twice = await call('POST', '/consultations', { token: doctor.token, body: booking });
    check('повтор на тот же слот -> 409 SLOT_TAKEN', twice.data?.code === 'SLOT_TAKEN', twice.data);
    const outside = await call('POST', '/consultations', { token: patient.token, body: { ...booking, startTime: '22:00', endTime: '22:30' } });
    check('вне расписания -> 400', outside.status === 400, outside.data);
    const self = await call('POST', '/consultations', { token: doctor.token, body: { ...booking, doctorId } });
    check('врач к себе -> 400', self.status === 400, self.data);
    const past = await call('POST', '/consultations', { token: patient.token, body: { ...booking, date: '2020-01-01' } });
    check('прошедшая дата -> 400', past.status === 400, past.data);

    const id = made.data.id;
    const foreignStatus = await call('PATCH', `/consultations/${id}/status`, { token: doctor.token, body: { status: 'completed', revision: 0 } });
    check('врач чужой записи не меняет статус -> 403', foreignStatus.status === 403, foreignStatus.data);
    const adminDone = await call('PATCH', `/consultations/${id}/status`, { token: admin.token, body: { status: 'completed', revision: 0 } });
    check('админ отмечает проведённой -> 200', adminDone.status === 200, adminDone.data);
    const patientCancel = await call('PATCH', `/consultations/${id}/status`, { token: patient.token, body: { status: 'cancelled', revision: 0 } });
    check('пациент со старой версией -> 409', patientCancel.status === 409, patientCancel.data);
    const messages = await call('GET', `/messages?consultationId=${id}`, { token: doctor.token });
    check('врач чужой записи не читает чат -> 403', messages.status === 403);
  }

  console.log('роли и последний администратор');
  const doc2 = await createVerifiedUser('smoke.doctor@medconnect.test', 'Пётр Смоков');
  const list = await call('GET', '/users?search=smoke.doctor', { token: admin.token });
  const target2 = list.data.items[0];
  const grant = await call('PATCH', `/users/${target2.id}/role`, { token: admin.token, body: { role: 'doctor', revision: target2.revision } });
  check('выдача роли врача создаёт карточку', grant.status === 200 && grant.data.doctorId, grant.data);
  const staleGrant = await call('PATCH', `/users/${target2.id}/role`, { token: admin.token, body: { role: 'admin', revision: target2.revision } });
  check('смена роли со старой версией -> 409', staleGrant.data?.code === 'STALE_REVISION', staleGrant.data);
  const oldToken = await call('GET', '/auth/me', { token: doc2.token });
  check('после смены роли старый токен отозван -> 401', oldToken.status === 401);
  const adminId = admin.user.id;
  const adminUser = (await call('GET', `/users/${adminId}`, { token: admin.token })).data;
  const demote = await call('PATCH', `/users/${adminId}/role`, { token: admin.token, body: { role: 'patient', revision: adminUser.revision } });
  check('единственного админа нельзя разжаловать -> 409 LAST_ADMIN', demote.data?.code === 'LAST_ADMIN', demote.data);
  const delAdmin = await call('DELETE', `/users/${adminId}`, { token: admin.token });
  check('единственного админа нельзя удалить -> 409 LAST_ADMIN', delAdmin.data?.code === 'LAST_ADMIN', delAdmin.data);
  const removed = await call('DELETE', `/users/${target2.id}`, { token: admin.token });
  check('админ удаляет пользователя -> 200', removed.status === 200, removed.data);
  const cardAfter = await call('GET', `/doctors/${grant.data.doctorId}`);
  check('карточка удалённого врача скрыта из каталога', cardAfter.status === 404);
  await Doctor.destroy({ where: { id: grant.data.doctorId } });

  console.log('отзывы');
  const reviewer = await createVerifiedUser('smoke.patient@medconnect.test', 'Ольга Тестова');
  const review = await call('POST', `/doctors/${target.id}/reviews`, { token: reviewer.token, body: { rating: 4, comment: 'Проверка отзыва' } });
  check('отзыв -> 201 и новый рейтинг', review.status === 201 && typeof review.data.rating === 'number', review.data);
  const again = await call('POST', `/doctors/${target.id}/reviews`, { token: reviewer.token, body: { rating: 5, comment: 'Ещё один' } });
  check('второй отзыв -> 409', again.data?.code === 'REVIEW_EXISTS', again.data);
  const selfDelete = await call('DELETE', '/auth/me', { token: reviewer.token, body: { password: 'Smoke12345' } });
  check('пациент удаляет свой аккаунт', selfDelete.status === 200, selfDelete.data);
  const del = await call('DELETE', `/doctors/${target.id}/reviews/${review.data.review.id}`, { token: admin.token });
  check('админ удаляет отзыв', del.status === 200, del.data);

  await sequelize.close();
  console.log(failures ? `\nПровалено проверок: ${failures}` : '\nВсе проверки пройдены');
  process.exit(failures ? 1 : 0);
}

main().catch(async (err) => {
  console.error(err);
  await sequelize.close().catch(() => {});
  process.exit(1);
});

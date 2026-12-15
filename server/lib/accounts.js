// Операции над учётными записями, которые затрагивают несколько таблиц:
// выдача и снятие ролей, удаление аккаунта, правило «хотя бы один администратор».
const { Op, QueryTypes } = require('sequelize');
const { sequelize, User, Doctor, Consultation } = require('../models');
const DoctorProfile = require('../mongo/models/DoctorProfile');
const { httpError } = require('./errors');
const { nowLocal } = require('./time');
const { parsePersonName } = require('./validate');

const DEFAULT_SPECIALTY = 'Врач общей практики';
const DEFAULT_PRICE = 50;

// Строки всех администраторов блокируются в одном порядке, поэтому два
// администратора не могут одновременно разжаловать или удалить друг друга
async function lockAdmins(transaction) {
  const rows = await sequelize.query(
    'SELECT id FROM "Users" WHERE role = \'admin\' ORDER BY id FOR UPDATE',
    { transaction, type: QueryTypes.SELECT }
  );
  return rows.map((row) => row.id);
}

async function userView(id, transaction) {
  const user = await User.findByPk(id, { transaction, include: [{ association: 'doctorCard', required: false }] });
  return user ? user.toPublicJSON() : null;
}

async function cancelFuture(where, transaction) {
  const [count] = await Consultation.update(
    { status: 'cancelled', revision: sequelize.literal('"revision" + 1') },
    { where: { ...where, status: 'planned', date: { [Op.gte]: nowLocal().date } }, transaction }
  );
  return count;
}

async function detachCard(user, transaction) {
  const card = await Doctor.findOne({ where: { userId: user.id }, transaction, lock: transaction.LOCK.UPDATE });
  if (!card) return 0;
  await card.update({ isActive: false, revision: card.revision + 1 }, { transaction });
  return cancelFuture({ doctorId: card.id }, transaction);
}

async function attachCard(user, doctorId, transaction) {
  const own = await Doctor.findOne({ where: { userId: user.id }, transaction, lock: transaction.LOCK.UPDATE });
  if (own) {
    await own.update({ isActive: true, revision: own.revision + 1 }, { transaction });
    return own;
  }
  if (doctorId) {
    const card = await Doctor.findByPk(doctorId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!card) throw httpError(404, 'Выбранная карточка врача не найдена');
    if (card.userId) throw httpError(409, 'Эта карточка уже привязана к другой учётной записи', { code: 'CARD_TAKEN' });
    await card.update({ userId: user.id, isActive: true, revision: card.revision + 1 }, { transaction });
    return card;
  }
  const name = parsePersonName(user.fullName || '');
  return Doctor.create({
    fullName: name.value || user.fullName || user.email.split('@')[0],
    specialty: DEFAULT_SPECIALTY,
    experienceYears: 0,
    pricePerHour: DEFAULT_PRICE,
    userId: user.id,
    isActive: true,
  }, { transaction });
}

async function changeRole(actor, targetId, { role, revision, doctorId }) {
  let card = null;
  const result = await sequelize.transaction(async (transaction) => {
    const adminIds = await lockAdmins(transaction);
    if (!adminIds.includes(actor.id)) throw httpError(403, 'Вы больше не администратор', { code: 'FORBIDDEN' });

    const target = await User.findByPk(targetId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!target) throw httpError(404, 'Пользователь не найден или уже удалён');
    if (target.revision !== revision) {
      throw httpError(409, 'Роль этого пользователя только что изменил другой администратор', {
        code: 'STALE_REVISION',
        current: await userView(target.id, transaction),
      });
    }
    if (target.role === role && !(role === 'doctor' && doctorId)) {
      throw httpError(400, 'У пользователя уже эта роль', { code: 'SAME_ROLE' });
    }
    if (target.role === 'admin' && role !== 'admin' && adminIds.length <= 1) {
      throw httpError(409, 'Это единственный администратор: сначала назначьте другого', { code: 'LAST_ADMIN' });
    }
    if (target.role === 'doctor' && role !== 'doctor') await detachCard(target, transaction);
    if (role === 'doctor') card = await attachCard(target, doctorId, transaction);

    await target.update({
      role,
      revision: target.revision + 1,
      tokenVersion: target.tokenVersion + 1,
    }, { transaction });
    return userView(target.id, transaction);
  });
  if (card) {
    DoctorProfile.ensureFor(card.id).catch((err) => console.warn('Mongo profile not created:', err.message));
  }
  return result;
}

async function deleteAccount(actor, targetId) {
  return sequelize.transaction(async (transaction) => {
    const adminIds = await lockAdmins(transaction);
    const self = actor.id === targetId;
    if (!self && !adminIds.includes(actor.id)) throw httpError(403, 'Недостаточно прав', { code: 'FORBIDDEN' });

    const target = await User.findByPk(targetId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!target) throw httpError(404, 'Пользователь не найден или уже удалён');
    if (target.role === 'admin' && adminIds.length <= 1) {
      throw httpError(409, 'Нельзя удалить единственного администратора: сначала назначьте другого', {
        code: 'LAST_ADMIN',
      });
    }
    let cancelled = 0;
    if (target.role === 'doctor') cancelled += await detachCard(target, transaction);
    cancelled += await cancelFuture({ userId: target.id }, transaction);
    await target.destroy({ transaction });
    return { id: targetId, cancelledConsultations: cancelled };
  });
}

module.exports = { changeRole, deleteAccount, userView };

// Консультации: запись пациентом, список по роли, смена статуса с защитой
// от одновременных правок (revision).
const express = require('express');
const { Op, Sequelize } = require('sequelize');
const { sequelize, Consultation, Doctor, User } = require('../models');
const { authenticate } = require('../middleware/auth');
const { httpError } = require('../lib/errors');
const { validateBody, parseId, parseDate, parseTime, parseEnum } = require('../lib/validate');
const { takeRevision, updateWithRevision } = require('../lib/revision');
const { listParams } = require('../lib/query');
const { assertBookable } = require('../lib/booking');
const { relationTo } = require('../lib/access');
const { nowLocal, toMinutes } = require('../lib/time');
const { ROOM } = require('../sockets/rooms');

const router = express.Router();
router.use(authenticate);

const INCLUDE = [
  { model: Doctor, as: 'doctor', attributes: ['id', 'fullName', 'specialty', 'pricePerHour', 'city', 'userId'] },
  { model: User, as: 'patient', attributes: ['id', 'email', 'fullName'] },
];

const SORTS = {
  date: [['date'], ['startTime']],
  status: [['status']],
  price: [['price']],
  doctor: [[{ model: Doctor, as: 'doctor' }, 'fullName']],
  patient: [['patientName']],
  created: [['createdAt']],
};

function allowedStatuses(relation, consultation) {
  if (consultation.status !== 'planned') return [];
  if (relation === 'admin' || relation === 'doctor') return ['completed', 'cancelled'];
  if (relation === 'patient') {
    const now = nowLocal();
    const started = consultation.date < now.date
      || (consultation.date === now.date && toMinutes(consultation.startTime) <= now.minutes);
    return started ? [] : ['cancelled'];
  }
  return [];
}

function view(consultation, user) {
  const relation = relationTo(user, consultation);
  const effective = user.role === 'admin' ? 'admin' : relation;
  return {
    id: consultation.id,
    doctorId: consultation.doctorId,
    userId: consultation.userId,
    patientName: consultation.patientName,
    patientEmail: effective === 'patient' ? null : consultation.patient?.email || null,
    date: consultation.date,
    startTime: consultation.startTime,
    endTime: consultation.endTime,
    format: consultation.format,
    status: consultation.status,
    price: consultation.price,
    revision: consultation.revision,
    createdAt: consultation.createdAt,
    updatedAt: consultation.updatedAt,
    doctor: consultation.doctor ? {
      id: consultation.doctor.id,
      fullName: consultation.doctor.fullName,
      specialty: consultation.doctor.specialty,
      city: consultation.doctor.city,
    } : null,
    relation,
    allowedStatuses: allowedStatuses(effective, consultation),
  };
}

async function loadAccessible(req, transaction) {
  const id = parseId(req.params.id);
  if (!id) throw httpError(400, 'Идентификатор консультации — целое положительное число');
  const consultation = await Consultation.findByPk(id, { include: INCLUDE, transaction });
  if (!consultation) throw httpError(404, 'Консультация не найдена');
  if (!relationTo(req.user, consultation)) throw httpError(403, 'Это чужая консультация');
  return consultation;
}

// GET /consultations?search=&status=&format=&period=upcoming|past&scope=doctor|patient
//   &sort=date|status|price|doctor|patient|created&order=asc|desc&limit=&offset=
router.get('/', async (req, res) => {
  const { search, limit, offset, sort, order } = listParams(req.query, { sorts: SORTS, defaultSort: 'date' });
  const { user } = req;
  const and = [];

  const asPatient = { userId: user.id };
  const asDoctor = user.doctorId ? { doctorId: user.doctorId } : null;
  if (req.query.scope === 'patient') and.push(asPatient);
  else if (req.query.scope === 'doctor') and.push(asDoctor || { id: null });
  else if (user.role !== 'admin') and.push(asDoctor ? { [Op.or]: [asPatient, asDoctor] } : asPatient);

  if (Consultation.STATUSES.includes(req.query.status)) and.push({ status: req.query.status });
  if (Consultation.FORMATS.includes(req.query.format)) and.push({ format: req.query.format });
  const today = nowLocal().date;
  if (req.query.period === 'upcoming') and.push({ date: { [Op.gte]: today } });
  if (req.query.period === 'past') and.push({ date: { [Op.lt]: today } });
  if (search) {
    const pattern = `%${search}%`;
    and.push({
      [Op.or]: [
        { patientName: { [Op.iLike]: pattern } },
        Sequelize.where(Sequelize.col('doctor.fullName'), { [Op.iLike]: pattern }),
        Sequelize.where(Sequelize.col('doctor.specialty'), { [Op.iLike]: pattern }),
      ],
    });
  }

  const { rows, count } = await Consultation.findAndCountAll({
    where: { [Op.and]: and },
    include: INCLUDE,
    order: [...SORTS[sort].map((parts) => [...parts, order]), ['id', 'ASC']],
    limit,
    offset,
    subQuery: false,
    distinct: true,
  });
  res.json({ items: rows.map((row) => view(row, user)), total: count, limit, offset });
});

// GET /consultations/:id
router.get('/:id', async (req, res) => {
  res.json(view(await loadAccessible(req), req.user));
});

// POST /consultations { doctorId, date, startTime, endTime, format }
router.post('/', async (req, res) => {
  const values = validateBody(req.body, {
    doctorId: (raw) => (parseId(raw) ? { value: parseId(raw) } : { error: 'Выберите врача' }),
    date: (raw) => parseDate(raw),
    startTime: (raw) => parseTime(raw, 'время начала'),
    endTime: (raw) => parseTime(raw, 'время окончания'),
    format: (raw) => parseEnum(raw, 'формат', Consultation.FORMATS),
  });
  if (values.startTime >= values.endTime) {
    throw httpError(400, 'Время окончания должно быть позже начала', {
      code: 'VALIDATION', details: { endTime: 'Окончание позже начала' },
    });
  }
  const created = await sequelize.transaction(async (transaction) => {
    const doctor = await Doctor.findByPk(values.doctorId, { transaction, lock: transaction.LOCK.UPDATE });
    const minutes = await assertBookable({ doctor, user: req.user, transaction, ...values });
    return Consultation.create({
      ...values,
      userId: req.user.id,
      patientName: req.user.fullName || req.user.email,
      status: 'planned',
      price: Math.round(doctor.pricePerHour * minutes / 60 * 100) / 100,
    }, { transaction });
  });
  const full = await Consultation.findByPk(created.id, { include: INCLUDE });
  res.status(201).json(view(full, req.user));
});

// PATCH /consultations/:id/status { status, revision }
router.patch('/:id/status', async (req, res) => {
  const consultation = await loadAccessible(req);
  const { revision, rest } = takeRevision(req.body);
  const { status } = validateBody(rest, {
    status: (raw) => parseEnum(raw, 'статус', ['completed', 'cancelled']),
  });
  const current = async () => {
    const fresh = await Consultation.findByPk(consultation.id, { include: INCLUDE });
    return fresh ? view(fresh, req.user) : null;
  };
  if (consultation.revision !== revision) {
    throw httpError(409, 'Статус консультации только что изменил другой пользователь', {
      code: 'STALE_REVISION', current: await current(),
    });
  }
  const allowed = view(consultation, req.user).allowedStatuses;
  if (!allowed.includes(status)) {
    throw httpError(403, consultation.status === 'planned'
      ? 'Этот статус вам недоступен'
      : 'Консультация уже проведена или отменена', { code: 'STATUS_FORBIDDEN' });
  }
  await updateWithRevision(Consultation, consultation.id, revision, { status }, {
    loadCurrent: current,
    message: 'Статус консультации только что изменил другой пользователь',
  });
  const result = await current();
  req.app.get('io')?.to(ROOM(consultation.id)).emit('consultation:updated', { id: consultation.id });
  res.json(result);
});

module.exports = router;

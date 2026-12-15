// Каталог врачей (PostgreSQL), расписание и слоты, погода, отзывы (MongoDB).
// Правка карточки: врач — своей, администратор — любой; конфликт правок через revision.
const express = require('express');
const mongoose = require('mongoose');
const { Op, fn, col } = require('sequelize');
const { Doctor } = require('../models');
const DoctorProfile = require('../mongo/models/DoctorProfile');
const { isMongoConnected } = require('../mongo/connection');
const { authenticate, optionalAuthenticate } = require('../middleware/auth');
const { isAdmin } = require('../middleware/roles');
const { getLimits } = require('../config/limits');
const { httpError } = require('../lib/errors');
const {
  validateBody, parsePersonName, parseSpecialty, parseInteger, parsePrice, parseText,
  parseCity, parseSchedule, parseDate, parseId,
} = require('../lib/validate');
const { takeRevision, updateWithRevision } = require('../lib/revision');
const { listParams } = require('../lib/query');
const { daySchedule, nextWorkingDay } = require('../lib/booking');
const { weatherFor } = require('../lib/weather');
const { syncDoctorRating, publicReview } = require('../lib/reviews');

const router = express.Router();

const SORTS = {
  rating: 'rating',
  price: 'pricePerHour',
  experience: 'experienceYears',
  name: 'fullName',
  reviews: 'reviewsCount',
};

function doctorView(doctor, { withNext = false } = {}) {
  const view = {
    id: doctor.id,
    fullName: doctor.fullName,
    specialty: doctor.specialty,
    experienceYears: doctor.experienceYears,
    pricePerHour: doctor.pricePerHour,
    rating: doctor.rating,
    reviewsCount: doctor.reviewsCount,
    about: doctor.about,
    city: doctor.city,
    schedule: doctor.schedule,
    isActive: doctor.isActive,
    hasAccount: Boolean(doctor.userId),
    revision: doctor.revision,
    updatedAt: doctor.updatedAt,
  };
  if (withNext) view.nextWorkingDay = doctor.isActive ? nextWorkingDay(doctor) : null;
  return view;
}

const canEdit = (user, doctor) => Boolean(user && (user.role === 'admin' || user.doctorId === doctor.id));

async function findVisible(req) {
  const id = parseId(req.params.id);
  if (!id) throw httpError(400, 'Идентификатор врача — целое положительное число');
  const doctor = await Doctor.findByPk(id);
  if (!doctor || (!doctor.isActive && !canEdit(req.user, doctor))) throw httpError(404, 'Врач не найден');
  return doctor;
}

function requireMongo() {
  if (!isMongoConnected()) throw httpError(503, 'Отзывы временно недоступны: нет соединения с MongoDB');
}

// GET /doctors?search=&specialty=&sort=rating|price|experience|name|reviews&order=&limit=&offset=
router.get('/', optionalAuthenticate, async (req, res) => {
  const { search, limit, offset, sort, order } = listParams(req.query, {
    sorts: SORTS, defaultSort: 'rating', defaultOrder: 'desc', defaultLimit: 12,
  });
  const where = {};
  if (!(req.user?.role === 'admin' && req.query.includeInactive === '1')) where.isActive = true;
  if (typeof req.query.specialty === 'string' && req.query.specialty.trim()) {
    where.specialty = req.query.specialty.trim().slice(0, 80);
  }
  if (search) {
    where[Op.or] = [
      { fullName: { [Op.iLike]: `%${search}%` } },
      { specialty: { [Op.iLike]: `%${search}%` } },
      { city: { [Op.iLike]: `%${search}%` } },
    ];
  }
  const { rows, count } = await Doctor.findAndCountAll({
    where,
    order: [[SORTS[sort], order], ['id', 'ASC']],
    limit,
    offset,
  });
  res.json({ items: rows.map((doctor) => doctorView(doctor, { withNext: true })), total: count, limit, offset });
});

// GET /doctors/specialties — список для фильтра
router.get('/specialties', async (req, res) => {
  const rows = await Doctor.findAll({
    where: { isActive: true },
    attributes: ['specialty', [fn('COUNT', col('id')), 'count']],
    group: ['specialty'],
    order: [['specialty', 'ASC']],
    raw: true,
  });
  res.json(rows.map((row) => ({ specialty: row.specialty, count: Number(row.count) })));
});

// GET /doctors/unlinked — карточки без учётной записи (для выдачи роли врача)
router.get('/unlinked', authenticate, isAdmin, async (req, res) => {
  const rows = await Doctor.findAll({ where: { userId: null }, order: [['fullName', 'ASC']] });
  res.json(rows.map((doctor) => doctorView(doctor)));
});

// GET /doctors/:id
router.get('/:id', optionalAuthenticate, async (req, res) => {
  const doctor = await findVisible(req);
  res.json({ ...doctorView(doctor, { withNext: true }), canEdit: canEdit(req.user, doctor) });
});

// PATCH /doctors/:id { ...изменённые поля, revision }
router.patch('/:id', authenticate, async (req, res) => {
  const doctor = await findVisible(req);
  if (!canEdit(req.user, doctor)) throw httpError(403, 'Редактировать карточку может только сам врач или администратор');
  const { revision, rest } = takeRevision(req.body);
  const limits = getLimits();
  const values = validateBody(rest, {
    fullName: (raw) => parsePersonName(raw, 'ФИО'),
    specialty: parseSpecialty,
    experienceYears: (raw) => parseInteger(raw, 'стаж', limits.MIN_EXPERIENCE, limits.MAX_EXPERIENCE),
    pricePerHour: (raw) => parsePrice(raw),
    about: (raw) => parseText(raw, { label: 'описание', max: limits.MAX_ABOUT }),
    city: parseCity,
    schedule: parseSchedule,
  }, { partial: true });

  await updateWithRevision(Doctor, doctor.id, revision, values, {
    loadCurrent: async () => {
      const fresh = await Doctor.findByPk(doctor.id);
      return fresh ? doctorView(fresh, { withNext: true }) : null;
    },
    message: 'Карточку только что сохранил другой пользователь. Ваши правки на месте, остальные поля обновлены — проверьте и сохраните ещё раз',
  });
  const fresh = await Doctor.findByPk(doctor.id);
  res.json({ ...doctorView(fresh, { withNext: true }), canEdit: true });
});

// GET /doctors/:id/slots?date=YYYY-MM-DD
router.get('/:id/slots', optionalAuthenticate, async (req, res) => {
  const doctor = await findVisible(req);
  const date = parseDate(req.query.date);
  if (date.error) throw httpError(400, date.error);
  res.json(await daySchedule(doctor, date.value));
});

// GET /doctors/:id/weather — внешний API Open-Meteo по городу врача
router.get('/:id/weather', async (req, res) => {
  const doctor = await findVisible(req);
  if (!doctor.city) return res.json({ available: false });
  const weather = await weatherFor(doctor.city);
  return res.json(weather ? { available: true, ...weather } : { available: false });
});

// GET /doctors/:id/reviews
router.get('/:id/reviews', optionalAuthenticate, async (req, res) => {
  const doctor = await findVisible(req);
  if (!isMongoConnected()) return res.json({ items: [], available: false });
  const profile = await DoctorProfile.findOne({ pgDoctorId: doctor.id }).lean();
  const reviews = (profile?.reviews || [])
    .slice()
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .map((review) => publicReview(review, req.user));
  return res.json({
    items: reviews,
    available: true,
    canReview: Boolean(req.user && req.user.doctorId !== doctor.id && doctor.isActive
      && !reviews.some((review) => review.mine)),
  });
});

// POST /doctors/:id/reviews { rating, comment } — один отзыв от пользователя на врача
router.post('/:id/reviews', authenticate, async (req, res) => {
  const doctor = await findVisible(req);
  if (!doctor.isActive) throw httpError(400, 'Врач сейчас не принимает — отзыв оставить нельзя');
  if (req.user.doctorId === doctor.id) throw httpError(403, 'Нельзя оставить отзыв о самом себе');
  requireMongo();
  const limits = getLimits();
  const values = validateBody(req.body, {
    rating: (raw) => parseInteger(raw, 'оценка', limits.MIN_RATING, limits.MAX_RATING),
    comment: (raw) => parseText(raw, { label: 'комментарий', required: true, max: limits.MAX_COMMENT }),
  });
  await DoctorProfile.ensureFor(doctor.id);
  const review = {
    _id: new mongoose.Types.ObjectId(),
    userId: req.user.id,
    author: req.user.fullName || req.user.email,
    rating: values.rating,
    comment: values.comment,
    createdAt: new Date(),
  };
  // Условие $ne делает проверку «один отзыв» и запись одной атомарной операцией
  const result = await DoctorProfile.updateOne(
    { pgDoctorId: doctor.id, 'reviews.userId': { $ne: req.user.id } },
    { $push: { reviews: review } }
  );
  if (result.modifiedCount === 0) throw httpError(409, 'Вы уже оставили отзыв об этом враче', { code: 'REVIEW_EXISTS' });
  const summary = await syncDoctorRating(doctor.id);
  res.status(201).json({ review: publicReview(review, req.user), rating: summary.average, reviewsCount: summary.count });
});

// DELETE /doctors/:id/reviews/:reviewId — автор или администратор
router.delete('/:id/reviews/:reviewId', authenticate, async (req, res) => {
  const doctor = await findVisible(req);
  requireMongo();
  if (!mongoose.isValidObjectId(req.params.reviewId)) throw httpError(400, 'Некорректный идентификатор отзыва');
  const match = { _id: new mongoose.Types.ObjectId(req.params.reviewId) };
  if (req.user.role !== 'admin') match.userId = req.user.id;
  const result = await DoctorProfile.updateOne({ pgDoctorId: doctor.id }, { $pull: { reviews: match } });
  if (result.modifiedCount === 0) throw httpError(404, 'Отзыв не найден или удалить его может только автор');
  const summary = await syncDoctorRating(doctor.id);
  res.json({ rating: summary.average, reviewsCount: summary.count });
});

module.exports = router;

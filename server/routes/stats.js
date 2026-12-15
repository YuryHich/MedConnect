// Сводка для администратора: агрегаты PostgreSQL (GROUP BY) и MongoDB.
const express = require('express');
const { QueryTypes } = require('sequelize');
const { sequelize } = require('../models');
const DoctorProfile = require('../mongo/models/DoctorProfile');
const Message = require('../mongo/models/Message');
const { isMongoConnected } = require('../mongo/connection');
const { authenticate } = require('../middleware/auth');
const { isAdmin } = require('../middleware/roles');
const { nowLocal, addDays } = require('../lib/time');

const router = express.Router();
router.use(authenticate, isAdmin);

const select = (sql, replacements) => sequelize.query(sql, { type: QueryTypes.SELECT, replacements });
const toCounts = (rows, key) => Object.fromEntries(rows.map((row) => [row[key], Number(row.count)]));

router.get('/', async (req, res) => {
  const today = nowLocal().date;
  const monthStart = `${today.slice(0, 7)}-01`;
  const nextMonth = new Date(`${monthStart}T00:00:00Z`);
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
  const monthEnd = nextMonth.toISOString().slice(0, 10);
  const from14 = addDays(today, -13);

  const [roles, statuses, formats, month, doctors, specialties, daily, topDoctors] = await Promise.all([
    select('SELECT role, COUNT(*) AS count FROM "Users" GROUP BY role'),
    select('SELECT status, COUNT(*) AS count FROM "Consultations" GROUP BY status'),
    select('SELECT format, COUNT(*) AS count FROM "Consultations" GROUP BY format'),
    select(
      `SELECT COUNT(*) AS total,
              COUNT(*) FILTER (WHERE status = 'completed') AS completed,
              COALESCE(SUM(price) FILTER (WHERE status = 'completed'), 0) AS revenue
       FROM "Consultations" WHERE date >= :monthStart AND date < :monthEnd AND status <> 'cancelled'`,
      { monthStart, monthEnd }
    ),
    select(
      `SELECT COUNT(*) FILTER (WHERE "isActive") AS active,
              COUNT(*) FILTER (WHERE NOT "isActive") AS inactive,
              ROUND(AVG(rating) FILTER (WHERE "isActive" AND "reviewsCount" > 0), 2) AS "avgRating"
       FROM "Doctors"`
    ),
    select(
      `SELECT d.specialty, COUNT(c.id) AS count
       FROM "Consultations" c JOIN "Doctors" d ON d.id = c."doctorId"
       WHERE c.status <> 'cancelled'
       GROUP BY d.specialty ORDER BY count DESC, d.specialty LIMIT 5`
    ),
    select(
      `SELECT to_char("createdAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day, COUNT(*) AS count
       FROM "Consultations" WHERE "createdAt" >= :from GROUP BY day ORDER BY day`,
      { from: from14 }
    ),
    select(
      `SELECT d.id, d."fullName", d.specialty, d.rating, d."reviewsCount", COUNT(c.id) AS count
       FROM "Doctors" d LEFT JOIN "Consultations" c ON c."doctorId" = d.id AND c.status <> 'cancelled'
       WHERE d."isActive" GROUP BY d.id ORDER BY count DESC, d.rating DESC LIMIT 5`
    ),
  ]);

  let reviews = { available: false, total: 0, distribution: {}, messages: 0 };
  if (isMongoConnected()) {
    const [distribution, messages] = await Promise.all([
      DoctorProfile.ratingDistribution(),
      Message.countDocuments({ kind: 'user' }),
    ]);
    reviews = {
      available: true,
      total: distribution.reduce((sum, row) => sum + row.count, 0),
      distribution: Object.fromEntries(distribution.map((row) => [row._id, row.count])),
      messages,
    };
  }

  const dailyMap = toCounts(daily, 'day');
  res.json({
    generatedAt: new Date().toISOString(),
    users: toCounts(roles, 'role'),
    consultations: { byStatus: toCounts(statuses, 'status'), byFormat: toCounts(formats, 'format') },
    month: {
      from: monthStart,
      total: Number(month[0].total),
      completed: Number(month[0].completed),
      revenue: Number(month[0].revenue),
    },
    doctors: {
      active: Number(doctors[0].active),
      inactive: Number(doctors[0].inactive),
      avgRating: doctors[0].avgRating === null ? null : Number(doctors[0].avgRating),
    },
    specialties: specialties.map((row) => ({ specialty: row.specialty, count: Number(row.count) })),
    topDoctors: topDoctors.map((row) => ({
      id: row.id,
      fullName: row.fullName,
      specialty: row.specialty,
      rating: Number(row.rating),
      reviewsCount: row.reviewsCount,
      count: Number(row.count),
    })),
    bookingsByDay: Array.from({ length: 14 }, (_, i) => {
      const day = addDays(from14, i);
      return { day, count: dailyMap[day] || 0 };
    }),
    reviews,
  });
});

module.exports = router;

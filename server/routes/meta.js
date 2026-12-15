// Справочные данные для клиента: лимиты валидации и праздники.
const express = require('express');
const { getLimits } = require('../config/limits');
const { holidaysFor } = require('../lib/holidays');
const { bookingRange } = require('../lib/booking');
const { TIMEZONE } = require('../lib/time');
const { Consultation, User } = require('../models');

const router = express.Router();

router.get('/config/validation', (req, res) => {
  res.json({
    limits: getLimits(),
    roles: User.ROLES,
    statuses: Consultation.STATUSES,
    formats: Consultation.FORMATS,
    booking: bookingRange(),
    timezone: TIMEZONE,
  });
});

// GET /holidays?year=2026 — праздники Беларуси (Nager.Date) для подсветки в календаре записи
router.get('/holidays', async (req, res) => {
  const current = new Date().getUTCFullYear();
  const year = Number(req.query.year);
  const safeYear = Number.isInteger(year) && Math.abs(year - current) <= 2 ? year : current;
  const { items, available } = await holidaysFor(safeYear);
  res.json({ year: safeYear, country: 'BY', available, items });
});

module.exports = router;

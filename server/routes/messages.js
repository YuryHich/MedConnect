// История чата консультации (MongoDB) без подключения сокета.
const express = require('express');
const Message = require('../mongo/models/Message');
const { Consultation } = require('../models');
const { authenticate } = require('../middleware/auth');
const { isMongoConnected } = require('../mongo/connection');
const { canAccessConsultation } = require('../lib/access');
const { httpError } = require('../lib/errors');
const { parseId } = require('../lib/validate');

const router = express.Router();

// GET /messages?consultationId=&limit=
router.get('/', authenticate, async (req, res) => {
  const id = parseId(req.query.consultationId);
  if (!id) throw httpError(400, 'Укажите consultationId — целое положительное число');
  const consultation = await Consultation.findByPk(id);
  if (!consultation) throw httpError(404, 'Консультация не найдена');
  if (!canAccessConsultation(req.user, consultation)) throw httpError(403, 'Это чужая консультация');
  if (!isMongoConnected()) throw httpError(503, 'История чата временно недоступна');
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
  const items = await Message.history(String(id), limit);
  res.json({ items, total: items.length });
});

module.exports = router;

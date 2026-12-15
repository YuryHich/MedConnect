// Управление пользователями: только администратор.
const express = require('express');
const { Op } = require('sequelize');
const { User } = require('../models');
const { authenticate } = require('../middleware/auth');
const { isAdmin } = require('../middleware/roles');
const { httpError } = require('../lib/errors');
const { validateBody, parseEnum, parseId } = require('../lib/validate');
const { takeRevision } = require('../lib/revision');
const { changeRole, deleteAccount, userView } = require('../lib/accounts');
const { listParams } = require('../lib/query');

const router = express.Router();
router.use(authenticate, isAdmin);

const SORTS = { name: 'fullName', email: 'email', role: 'role', created: 'createdAt' };

function idParam(req) {
  const id = parseId(req.params.id);
  if (!id) throw httpError(400, 'Идентификатор пользователя — целое положительное число');
  return id;
}

// GET /users?search=&role=&sort=name|email|role|created&order=asc|desc&limit=&offset=
router.get('/', async (req, res) => {
  const { search, limit, offset, sort, order } = listParams(req.query, { sorts: SORTS, defaultSort: 'created' });
  const where = {};
  if (User.ROLES.includes(req.query.role)) where.role = req.query.role;
  if (search) {
    where[Op.or] = [
      { email: { [Op.iLike]: `%${search}%` } },
      { fullName: { [Op.iLike]: `%${search}%` } },
    ];
  }
  const { rows, count } = await User.findAndCountAll({
    where,
    include: [{ association: 'doctorCard', required: false }],
    order: [[SORTS[sort], order], ['id', 'ASC']],
    limit,
    offset,
    distinct: true,
  });
  const admins = await User.count({ where: { role: 'admin' } });
  res.json({ items: rows.map((user) => user.toPublicJSON()), total: count, limit, offset, admins });
});

// GET /users/:id
router.get('/:id', async (req, res) => {
  const view = await userView(idParam(req));
  if (!view) throw httpError(404, 'Пользователь не найден');
  res.json(view);
});

// PATCH /users/:id/role { role, revision, doctorId? } — doctorId привязывает существующую карточку
router.patch('/:id/role', async (req, res) => {
  const id = idParam(req);
  const { revision, rest } = takeRevision(req.body);
  const values = validateBody(rest, {
    role: (raw) => parseEnum(raw, 'роль', User.ROLES),
    doctorId: (raw) => {
      if (raw === undefined || raw === null || raw === '') return { value: null };
      const doctorId = parseId(raw);
      return doctorId ? { value: doctorId } : { error: 'Карточка врача: целый положительный идентификатор' };
    },
  }, { partial: true });
  if (!values.role) throw httpError(400, 'Укажите роль', { code: 'VALIDATION', details: { role: 'Укажите роль' } });
  if (values.doctorId && values.role !== 'doctor') {
    throw httpError(400, 'Карточку можно привязать только при выдаче роли врача');
  }
  res.json(await changeRole(req.user, id, { role: values.role, revision, doctorId: values.doctorId }));
});

// DELETE /users/:id
router.delete('/:id', async (req, res) => {
  res.json(await deleteAccount(req.user, idParam(req)));
});

module.exports = router;

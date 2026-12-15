// Аутентификация по JWT. Пользователь каждый раз читается из базы:
// роль берётся оттуда, а несовпадение tokenVersion означает отозванный токен
// (смена пароля, смена роли, удаление аккаунта).
const jwt = require('jsonwebtoken');
const { User } = require('../models');
const { httpError } = require('../lib/errors');

function extractToken(req) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (!token || scheme.toLowerCase() !== 'bearer') return null;
  return token;
}

async function loadSessionUser(token) {
  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    throw httpError(401, err.name === 'TokenExpiredError'
      ? 'Сеанс истёк, войдите снова'
      : 'Недействительный токен', { code: 'INVALID_TOKEN' });
  }
  const user = await User.findByPk(decoded.id, { include: [{ association: 'doctorCard', required: false }] });
  if (!user || user.tokenVersion !== decoded.tv || !user.emailVerifiedAt) {
    throw httpError(401, 'Сеанс завершён: данные учётной записи изменились, войдите снова', {
      code: 'SESSION_REVOKED',
    });
  }
  return user;
}

function sessionView(user) {
  const view = user.toPublicJSON();
  return { id: view.id, email: view.email, fullName: view.fullName, role: view.role, doctorId: view.doctorId };
}

async function authenticate(req, res, next) {
  const token = extractToken(req);
  if (!token) return next(httpError(401, 'Требуется вход в систему', { code: 'AUTH_REQUIRED' }));
  try {
    const user = await loadSessionUser(token);
    req.account = user;
    req.user = sessionView(user);
    return next();
  } catch (err) {
    return next(err);
  }
}

// Гость проходит дальше без req.user, просроченный токен не мешает чтению каталога
async function optionalAuthenticate(req, res, next) {
  const token = extractToken(req);
  if (!token) return next();
  try {
    const user = await loadSessionUser(token);
    req.account = user;
    req.user = sessionView(user);
  } catch {
    // анонимный доступ
  }
  return next();
}

module.exports = { authenticate, optionalAuthenticate, extractToken, loadSessionUser, sessionView };

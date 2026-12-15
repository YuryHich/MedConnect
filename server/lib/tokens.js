// Одноразовые токены из писем (подтверждение почты, сброс пароля) и JWT доступа.
const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '8h';

function createMailToken() {
  const token = crypto.randomBytes(32).toString('base64url');
  return { token, hash: hashMailToken(token) };
}

function hashMailToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function isMailTokenShape(token) {
  return typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token);
}

// tv (tokenVersion) позволяет отозвать все выданные JWT пользователя
function signAccessToken(user) {
  return jwt.sign({ id: user.id, role: user.role, tv: user.tokenVersion }, process.env.JWT_SECRET, {
    expiresIn: JWT_EXPIRES_IN,
  });
}

module.exports = { createMailToken, hashMailToken, isMailTokenShape, signAccessToken, JWT_EXPIRES_IN };

// Регистрация, подтверждение почты, вход, сброс пароля и управление своим аккаунтом.
const express = require('express');
const bcrypt = require('bcrypt');
const { Op } = require('sequelize');
const { User } = require('../models');
const { authenticate } = require('../middleware/auth');
const { authRateLimit } = require('../middleware/rateLimit');
const { getLimits } = require('../config/limits');
const { httpError } = require('../lib/errors');
const { validateBody, parseEmail, parsePassword, parsePersonName } = require('../lib/validate');
const { takeRevision, updateWithRevision } = require('../lib/revision');
const {
  createMailToken, hashMailToken, isMailTokenShape, signAccessToken, JWT_EXPIRES_IN,
} = require('../lib/tokens');
const mailer = require('../lib/mailer');
const { deleteAccount, userView } = require('../lib/accounts');

const router = express.Router();

const MAIL_SENT_MESSAGE = 'Если такая почта зарегистрирована, мы отправили на неё письмо';
// Хеш для сравнения, когда пользователя нет: время ответа не выдаёт существование почты
const DUMMY_HASH = bcrypt.hashSync('timing-equalizer-password-1', 10);

const anyText = (label) => (raw) => (typeof raw === 'string' && raw ? { value: raw } : { error: `Укажите ${label}` });
const mailToken = (raw) => (isMailTokenShape(raw)
  ? { value: raw }
  : { error: 'Ссылка из письма повреждена — откройте её заново' });

function session(user) {
  return { token: signAccessToken(user), expiresIn: JWT_EXPIRES_IN, user: user.toPublicJSON() };
}

async function issueVerification(user) {
  const { VERIFY_TOKEN_HOURS } = getLimits();
  const { token, hash } = createMailToken();
  await user.update({
    verifyTokenHash: hash,
    verifyTokenExpiresAt: new Date(Date.now() + VERIFY_TOKEN_HOURS * 3600 * 1000),
    verifySentAt: new Date(),
  });
  return mailer.sendVerification(user, token, VERIFY_TOKEN_HOURS);
}

const canResend = (sentAt) => !sentAt || Date.now() - new Date(sentAt).getTime() >= getLimits().MAIL_RESEND_SECONDS * 1000;

// POST /auth/register — все регистрируются пациентами, вход после подтверждения почты
router.post('/register', authRateLimit, async (req, res) => {
  const { email, password, fullName } = validateBody(req.body, {
    email: parseEmail,
    password: parsePassword,
    fullName: (raw) => parsePersonName(raw, 'ФИО'),
  });
  const existing = await User.findOne({ where: { email } });
  if (existing) {
    throw httpError(409, existing.emailVerifiedAt
      ? 'Аккаунт с этой почтой уже есть — войдите или восстановите пароль'
      : 'Аккаунт с этой почтой ждёт подтверждения — отправьте письмо повторно', {
      code: existing.emailVerifiedAt ? 'EMAIL_TAKEN' : 'EMAIL_UNVERIFIED',
    });
  }
  const user = await User.create({
    email,
    fullName,
    role: 'patient',
    passwordHash: await User.hashPassword(password),
  });
  const mail = await issueVerification(await User.scope('withSecrets').findByPk(user.id));
  res.status(201).json({
    message: mail.sent
      ? 'Письмо с подтверждением отправлено'
      : 'Аккаунт создан, но письмо пока не ушло — запросите его повторно',
    email,
    mailSent: mail.sent,
  });
});

// POST /auth/verify-email — подтверждение по ссылке из письма, сразу выдаётся сеанс
router.post('/verify-email', authRateLimit, async (req, res) => {
  const { token } = validateBody(req.body, { token: mailToken });
  const user = await User.scope('withSecrets').findOne({ where: { verifyTokenHash: hashMailToken(token) } });
  if (!user) {
    throw httpError(400, 'Ссылка недействительна или уже использована', { code: 'TOKEN_INVALID' });
  }
  if (user.verifyTokenExpiresAt < new Date()) {
    throw httpError(400, 'Срок действия ссылки истёк — отправьте письмо повторно', { code: 'TOKEN_EXPIRED' });
  }
  await user.update({ emailVerifiedAt: new Date(), verifyTokenHash: null, verifyTokenExpiresAt: null });
  const fresh = await User.findByPk(user.id, { include: [{ association: 'doctorCard', required: false }] });
  res.json({ message: 'Почта подтверждена', ...session(fresh) });
});

// POST /auth/resend-verification — одинаковый ответ, чтобы нельзя было перебирать почты
router.post('/resend-verification', authRateLimit, async (req, res) => {
  const { email } = validateBody(req.body, { email: parseEmail });
  const user = await User.scope('withSecrets').findOne({ where: { email, emailVerifiedAt: null } });
  if (user && canResend(user.verifySentAt)) await issueVerification(user);
  res.json({ message: MAIL_SENT_MESSAGE });
});

// POST /auth/login
router.post('/login', authRateLimit, async (req, res) => {
  const { email, password } = validateBody(req.body, { email: parseEmail, password: anyText('пароль') });
  const user = await User.scope('withSecrets').findOne({
    where: { email },
    include: [{ association: 'doctorCard', required: false }],
  });
  const valid = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !valid) throw httpError(401, 'Неверная почта или пароль', { code: 'BAD_CREDENTIALS' });
  if (!user.emailVerifiedAt) {
    throw httpError(403, 'Почта не подтверждена — откройте ссылку из письма или отправьте его повторно', {
      code: 'EMAIL_NOT_VERIFIED',
    });
  }
  res.json(session(user));
});

// POST /auth/forgot-password
router.post('/forgot-password', authRateLimit, async (req, res) => {
  const { email } = validateBody(req.body, { email: parseEmail });
  const user = await User.scope('withSecrets').findOne({ where: { email } });
  if (user && canResend(user.resetSentAt)) {
    const { RESET_TOKEN_MINUTES } = getLimits();
    const { token, hash } = createMailToken();
    await user.update({
      resetTokenHash: hash,
      resetTokenExpiresAt: new Date(Date.now() + RESET_TOKEN_MINUTES * 60 * 1000),
      resetSentAt: new Date(),
    });
    await mailer.sendPasswordReset(user, token, RESET_TOKEN_MINUTES);
  }
  res.json({ message: MAIL_SENT_MESSAGE });
});

// POST /auth/reset-password — новый пароль, все прежние JWT перестают действовать
router.post('/reset-password', authRateLimit, async (req, res) => {
  const { token, password } = validateBody(req.body, { token: mailToken, password: parsePassword });
  const user = await User.scope('withSecrets').findOne({
    where: { resetTokenHash: hashMailToken(token), resetTokenExpiresAt: { [Op.gt]: new Date() } },
  });
  if (!user) {
    throw httpError(400, 'Ссылка недействительна, истекла или уже использована', { code: 'TOKEN_INVALID' });
  }
  await user.update({
    passwordHash: await User.hashPassword(password),
    resetTokenHash: null,
    resetTokenExpiresAt: null,
    verifyTokenHash: null,
    verifyTokenExpiresAt: null,
    emailVerifiedAt: user.emailVerifiedAt || new Date(),
    tokenVersion: user.tokenVersion + 1,
  });
  res.json({ message: 'Пароль изменён, войдите с новым паролем' });
});

// GET /auth/me
router.get('/me', authenticate, (req, res) => {
  res.json(req.account.toPublicJSON());
});

// PATCH /auth/me — смена своего ФИО с защитой от перезаписи
router.patch('/me', authenticate, async (req, res) => {
  const { revision, rest } = takeRevision(req.body);
  const values = validateBody(rest, { fullName: (raw) => parsePersonName(raw, 'ФИО') });
  await updateWithRevision(User, req.user.id, revision, values, {
    loadCurrent: () => userView(req.user.id),
    message: 'Профиль только что изменён в другом окне',
  });
  res.json(await userView(req.user.id));
});

// POST /auth/change-password — выдаётся новый токен, остальные сеансы завершаются
router.post('/change-password', authenticate, authRateLimit, async (req, res) => {
  const { currentPassword, newPassword } = validateBody(req.body, {
    currentPassword: anyText('текущий пароль'),
    newPassword: parsePassword,
  });
  const user = await User.scope('withSecrets').findByPk(req.user.id, {
    include: [{ association: 'doctorCard', required: false }],
  });
  if (!(await user.comparePassword(currentPassword))) {
    throw httpError(400, 'Текущий пароль указан неверно', { code: 'VALIDATION', details: { currentPassword: 'Неверный пароль' } });
  }
  await user.update({ passwordHash: await User.hashPassword(newPassword), tokenVersion: user.tokenVersion + 1 });
  res.json({ message: 'Пароль изменён', ...session(user) });
});

// DELETE /auth/me — удаление своего аккаунта с подтверждением паролем
router.delete('/me', authenticate, authRateLimit, async (req, res) => {
  const { password } = validateBody(req.body, { password: anyText('пароль для подтверждения') });
  const user = await User.scope('withSecrets').findByPk(req.user.id);
  if (!(await user.comparePassword(password))) {
    throw httpError(400, 'Пароль указан неверно', { code: 'VALIDATION', details: { password: 'Неверный пароль' } });
  }
  const result = await deleteAccount(req.user, req.user.id);
  res.json({ message: 'Аккаунт удалён', ...result });
});

module.exports = router;

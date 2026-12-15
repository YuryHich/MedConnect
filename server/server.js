// MedConnect — платформа онлайн-консультаций с врачами. Курсовой проект:
// REST API (Express + PostgreSQL/Sequelize + MongoDB/Mongoose) и Socket.IO для комнаты консультации.

require('dotenv').config();

const fs = require('fs');
const http = require('http');
const path = require('path');
const cors = require('cors');
const express = require('express');
const helmet = require('helmet');
const { Server } = require('socket.io');
const { sequelize } = require('./models');
const { connectMongo, isMongoConnected, MONGO_URI } = require('./mongo/connection');
const { attachChat } = require('./sockets/chat');
const { getLimits } = require('./config/limits');
const { HttpError } = require('./lib/errors');
const mailer = require('./lib/mailer');
const authRouter = require('./routes/auth');
const consultationsRouter = require('./routes/consultations');
const doctorsRouter = require('./routes/doctors');
const messagesRouter = require('./routes/messages');
const metaRouter = require('./routes/meta');
const statsRouter = require('./routes/stats');
const usersRouter = require('./routes/users');

const app = express();
const httpServer = http.createServer(app);
const PORT = process.env.PORT || 3000;
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';
const LOG_DIR = process.env.LOG_DIR || path.join(__dirname, 'logs');

function fileLog(line) {
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    fs.appendFileSync(path.join(LOG_DIR, 'server.log'), `${new Date().toISOString()} ${line}\n`);
  } catch (err) {
    console.warn('Unable to write log file:', err.message);
  }
}

const corsOrigin = CORS_ORIGIN === '*' ? '*' : CORS_ORIGIN.split(',').map((item) => item.trim());
const io = new Server(httpServer, { cors: { origin: corsOrigin, methods: ['GET', 'POST'] } });
attachChat(io);
app.set('io', io);

// За Nginx реальный IP клиента приходит в X-Forwarded-For (нужен ограничителю частоты)
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }));
app.use(cors({ origin: corsOrigin }));
app.use(express.json({ limit: `${getLimits().BODY_LIMIT_KB}kb` }));

const router = express.Router();

router.get('/health', async (req, res) => {
  const mongo = isMongoConnected() ? 'connected' : 'disconnected';
  try {
    await sequelize.authenticate();
    res.json({ status: 'ok', service: 'MedConnect API', database: 'connected', mongo, mail: mailer.isConfigured() });
  } catch (err) {
    res.status(503).json({ status: 'error', database: 'disconnected', mongo, error: err.message });
  }
});

router.use('/', metaRouter);
router.use('/auth', authRouter);
router.use('/consultations', consultationsRouter);
router.use('/doctors', doctorsRouter);
router.use('/users', usersRouter);
router.use('/messages', messagesRouter);
router.use('/stats', statsRouter);

app.use('/api', router);
app.use('/', router);

app.use((req, res) => {
  res.status(404).json({ error: `Маршрут ${req.method} ${req.originalUrl} не найден`, code: 'NOT_FOUND' });
});

// Глобальный обработчик ошибок: клиент всегда получает { error, code?, details?, current? }
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof HttpError) {
    const body = { error: err.message };
    if (err.code) body.code = err.code;
    if (err.details) body.details = err.details;
    if (err.current) body.current = err.current;
    return res.status(err.status).json(body);
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Тело запроса содержит некорректный JSON', code: 'BAD_JSON' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Слишком большой запрос', code: 'TOO_LARGE' });
  }
  if (err.name === 'SequelizeValidationError') {
    return res.status(400).json({ error: err.errors.map((e) => e.message).join('; '), code: 'VALIDATION' });
  }
  if (err.name === 'SequelizeUniqueConstraintError') {
    return res.status(409).json({ error: 'Такая запись уже существует', code: 'DUPLICATE' });
  }
  if (err.name === 'SequelizeForeignKeyConstraintError') {
    return res.status(409).json({ error: 'Связанная запись не найдена или уже удалена', code: 'FK' });
  }
  if (err.name === 'SequelizeDatabaseError' && /deadlock/i.test(err.message)) {
    return res.status(409).json({ error: 'Одновременное изменение, повторите действие', code: 'RETRY' });
  }
  if (err.name === 'ValidationError' || err.name === 'CastError') {
    return res.status(400).json({ error: 'Некорректные данные', code: 'VALIDATION' });
  }
  console.error('Unexpected server error:', err);
  fileLog(`500 ${req.method} ${req.originalUrl} ${err.message}`);
  return res.status(500).json({ error: 'Внутренняя ошибка сервера', code: 'INTERNAL' });
});

async function start() {
  if (!process.env.JWT_SECRET) {
    console.error('JWT_SECRET is not set: authentication will not work. Check the .env file.');
  }
  try {
    await sequelize.authenticate();
    console.log('PostgreSQL connection has been established successfully');
  } catch (err) {
    console.error('Unable to connect to PostgreSQL:', err.message);
  }
  console.log('Connecting to MongoDB:', MONGO_URI.replace(/\/\/[^@]*@/, '//***@'));
  await connectMongo();
  mailer.verifyConnection();

  httpServer.listen(PORT, () => {
    const msg = `MedConnect API server is listening on http://localhost:${PORT}`;
    console.log(msg);
    fileLog(msg);
  });
}

start();

module.exports = { app, httpServer, io };

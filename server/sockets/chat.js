// Real-time комната консультации на Socket.IO: чат, присутствие и признак
// включённой камеры. Войти может только пациент записи, врач её карточки и администратор.
const { Consultation } = require('../models');
const Message = require('../mongo/models/Message');
const { isMongoConnected } = require('../mongo/connection');
const { loadSessionUser, sessionView } = require('../middleware/auth');
const { canAccessConsultation } = require('../lib/access');
const { getLimits } = require('../config/limits');
const { ROOM } = require('./rooms');

const RATE_WINDOW_MS = 10000;
const RATE_MAX = 8;
const HISTORY_LIMIT = 100;

function extractHandshakeToken(socket) {
  const fromAuth = socket.handshake.auth?.token;
  if (typeof fromAuth === 'string' && fromAuth) return fromAuth;
  const header = socket.handshake.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (token && scheme.toLowerCase() === 'bearer') return token;
  return null;
}

function allowMessage(buckets, socketId) {
  const now = Date.now();
  const recent = (buckets.get(socketId) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX) {
    buckets.set(socketId, recent);
    return false;
  }
  recent.push(now);
  buckets.set(socketId, recent);
  return true;
}

const roomId = (payload) => {
  const raw = String(payload?.consultationId ?? '');
  return /^[1-9]\d{0,8}$/.test(raw) ? raw : '';
};

function members(io, room) {
  const byUser = new Map();
  for (const id of io.sockets.adapter.rooms.get(room) || []) {
    const s = io.sockets.sockets.get(id);
    if (!s?.user) continue;
    const prev = byUser.get(s.user.id);
    byUser.set(s.user.id, {
      id: String(s.user.id),
      fullName: s.user.fullName || s.user.email,
      role: s.user.role,
      camera: Boolean(prev?.camera || s.data.camera),
    });
  }
  return [...byUser.values()];
}

function attachChat(io) {
  const rateBuckets = new Map();

  io.use(async (socket, next) => {
    const token = extractHandshakeToken(socket);
    if (!token) return next(new Error('AUTH_REQUIRED'));
    try {
      socket.user = sessionView(await loadSessionUser(token));
      return next();
    } catch {
      return next(new Error('INVALID_TOKEN'));
    }
  });

  io.on('connection', (socket) => {
    const reply = (ack, payload) => { if (typeof ack === 'function') ack(payload); };
    const system = (room, text) => socket.to(room).emit('chat:system', {
      kind: 'system', text, createdAt: new Date().toISOString(),
    });

    socket.on('join', async (payload, ack) => {
      const consultationId = roomId(payload);
      if (!consultationId) return reply(ack, { ok: false, error: 'Некорректный номер консультации' });
      try {
        const consultation = await Consultation.findByPk(Number(consultationId));
        if (!consultation) return reply(ack, { ok: false, error: 'Консультация не найдена' });
        if (!canAccessConsultation(socket.user, consultation)) {
          return reply(ack, { ok: false, error: 'Нет доступа к этой консультации' });
        }
        const room = ROOM(consultationId);
        // Повторный join того же сокета или вторая вкладка того же пользователя не дублируют «подключился»
        const alreadyPresent = members(io, room).some((m) => m.id === String(socket.user.id));
        await socket.join(room);
        socket.data.camera = false;
        const history = isMongoConnected() ? await Message.history(consultationId, HISTORY_LIMIT) : [];
        if (!alreadyPresent) system(room, `${socket.user.fullName} подключился`);
        io.to(room).emit('chat:members', members(io, room));
        return reply(ack, { ok: true, history, members: members(io, room), historyAvailable: isMongoConnected() });
      } catch (err) {
        console.error('socket join failed:', err.message);
        return reply(ack, { ok: false, error: 'Не удалось войти в комнату' });
      }
    });

    socket.on('leave', async (payload) => {
      const consultationId = roomId(payload);
      const room = ROOM(consultationId);
      if (!consultationId || !socket.rooms.has(room)) return;
      await socket.leave(room);
      if (!members(io, room).some((m) => m.id === String(socket.user.id))) system(room, `${socket.user.fullName} вышел`);
      io.to(room).emit('chat:members', members(io, room));
    });

    socket.on('chat:typing', (payload) => {
      const room = ROOM(roomId(payload));
      if (!socket.rooms.has(room)) return;
      socket.to(room).emit('chat:typing', {
        userId: String(socket.user.id),
        fullName: socket.user.fullName,
        isTyping: Boolean(payload?.isTyping),
      });
    });

    socket.on('video:camera', (payload) => {
      const room = ROOM(roomId(payload));
      if (!socket.rooms.has(room)) return;
      socket.data.camera = Boolean(payload?.on);
      io.to(room).emit('chat:members', members(io, room));
    });

    socket.on('chat:message', async (payload, ack) => {
      const consultationId = roomId(payload);
      const room = ROOM(consultationId);
      const text = typeof payload?.text === 'string' ? payload.text.trim() : '';
      const { MAX_CHAT_MESSAGE } = getLimits();
      if (!consultationId || !socket.rooms.has(room)) return reply(ack, { ok: false, error: 'Сначала войдите в комнату' });
      if (!text) return reply(ack, { ok: false, error: 'Сообщение пустое' });
      if (text.length > MAX_CHAT_MESSAGE) return reply(ack, { ok: false, error: `Не длиннее ${MAX_CHAT_MESSAGE} символов` });
      if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(text)) {
        return reply(ack, { ok: false, error: 'Сообщение содержит служебные символы' });
      }
      if (!allowMessage(rateBuckets, socket.id)) return reply(ack, { ok: false, error: 'Слишком часто, подождите немного' });
      if (!isMongoConnected()) return reply(ack, { ok: false, error: 'История чата временно недоступна' });
      try {
        const consultation = await Consultation.findByPk(Number(consultationId), { attributes: ['status'] });
        if (!consultation || consultation.status !== 'planned') {
          return reply(ack, { ok: false, error: 'Консультация завершена — переписка доступна только для чтения' });
        }
        const saved = await Message.create({
          consultationId,
          senderId: String(socket.user.id),
          senderName: socket.user.fullName || socket.user.email,
          senderRole: socket.user.role,
          text,
          kind: 'user',
        });
        const message = {
          _id: saved._id,
          consultationId,
          senderId: saved.senderId,
          senderName: saved.senderName,
          senderRole: saved.senderRole,
          text: saved.text,
          kind: saved.kind,
          createdAt: saved.createdAt,
        };
        io.to(room).emit('chat:message', message);
        return reply(ack, { ok: true, message });
      } catch (err) {
        console.error('chat message failed:', err.message);
        return reply(ack, { ok: false, error: 'Сообщение не сохранено, попробуйте ещё раз' });
      }
    });

    socket.on('disconnecting', () => {
      rateBuckets.delete(socket.id);
      for (const room of socket.rooms) {
        if (!room.startsWith('consultation:')) continue;
        const otherTab = [...(io.sockets.adapter.rooms.get(room) || [])]
          .some((id) => id !== socket.id && io.sockets.sockets.get(id)?.user?.id === socket.user.id);
        if (!otherTab) system(room, `${socket.user.fullName} отключился`);
        setImmediate(() => io.to(room).emit('chat:members', members(io, room)));
      }
    });
  });
}

module.exports = { attachChat, ROOM };

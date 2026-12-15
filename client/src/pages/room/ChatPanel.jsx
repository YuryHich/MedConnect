import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../components/Icon';
import { useLimits } from '../../context/ConfigContext';
import { formatDateTime, formatTime, ROLE_LABELS } from '../../lib/format';

export function ChatPanel({ socket, consultationId, user, readOnly, others, counterpart }) {
  const limits = useLimits();
  const [connection, setConnection] = useState('connecting');
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [typing, setTyping] = useState('');
  const logRef = useRef(null);
  const typingTimer = useRef(null);
  const room = String(consultationId);

  useEffect(() => {
    if (!socket) return undefined;
    const pushSystem = (payload) => setMessages((prev) => [...prev, {
      _id: `sys-${Date.now()}-${Math.random()}`, kind: 'system', text: payload.text, createdAt: payload.createdAt,
    }]);
    const join = () => {
      setConnection('online');
      socket.emit('join', { consultationId: room }, (response) => {
        if (!response?.ok) {
          setError(response?.error || 'Не удалось войти в комнату');
          return;
        }
        setError(response.historyAvailable === false ? 'История чата временно недоступна' : '');
        setMessages(response.history || []);
      });
    };
    const handlers = {
      connect: join,
      connect_error: () => {
        setConnection('offline');
        setError('Нет соединения с чатом, переподключаемся…');
      },
      disconnect: () => setConnection('offline'),
      'chat:message': (message) => setMessages((prev) => (prev.some((m) => m._id === message._id) ? prev : [...prev, message])),
      'chat:system': pushSystem,
      'chat:typing': (payload) => {
        if (payload.userId === String(user.id)) return;
        setTyping(payload.isTyping ? payload.fullName : '');
      },
    };
    Object.entries(handlers).forEach(([event, handler]) => socket.on(event, handler));
    if (socket.connected) join();
    return () => {
      Object.entries(handlers).forEach(([event, handler]) => socket.off(event, handler));
    };
  }, [socket, room, user.id]);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [messages, typing]);

  const onChange = (event) => {
    setText(event.target.value);
    if (!socket) return;
    socket.emit('chat:typing', { consultationId: room, isTyping: true });
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => socket.emit('chat:typing', { consultationId: room, isTyping: false }), 1500);
  };

  const send = (event) => {
    event.preventDefault();
    const value = text.trim();
    if (!value || !socket) return;
    if (value.length > limits.MAX_CHAT_MESSAGE) {
      setError(`Не длиннее ${limits.MAX_CHAT_MESSAGE} символов`);
      return;
    }
    socket.emit('chat:message', { consultationId: room, text: value }, (response) => {
      if (!response?.ok) {
        setError(response?.error || 'Сообщение не отправлено');
        return;
      }
      setError('');
      setText('');
      clearTimeout(typingTimer.current);
      socket.emit('chat:typing', { consultationId: room, isTyping: false });
    });
  };

  const onKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) send(event);
  };

  const online = others.length > 0;

  return (
    <section className="chat" aria-label="Чат консультации">
      <header className="chat__head">
        <span className={`presence${online ? ' is-online' : ''}`} />
        <div>
          <strong>{counterpart.name}</strong>
          <small className="muted">
            {connection !== 'online' ? 'нет соединения' : online ? `в комнате: ${others.map((m) => m.fullName).join(', ')}` : 'пока не в комнате'}
          </small>
        </div>
      </header>

      <div className="chat__log" ref={logRef}>
        {messages.length === 0 && <p className="chat__empty">Сообщений пока нет. Напишите первым — собеседник увидит их, когда зайдёт.</p>}
        {messages.map((message) => {
          if (message.kind === 'system') {
            return <p key={message._id} className="chat__system">{message.text} · {formatTime(message.createdAt)}</p>;
          }
          const mine = message.senderId === String(user.id);
          return (
            <div key={message._id} className={`bubble${mine ? ' bubble--mine' : ''}`}>
              {!mine && <span className="bubble__author">{message.senderName} · {ROLE_LABELS[message.senderRole] || ''}</span>}
              <p className="bubble__text">{message.text}</p>
              <time className="bubble__time" title={formatDateTime(message.createdAt)}>{formatTime(message.createdAt)}</time>
            </div>
          );
        })}
        {typing && <p className="chat__typing">{typing} печатает…</p>}
      </div>

      {error && <p className="chat__error" role="alert"><Icon name="alert" size={14} /> {error}</p>}

      {readOnly ? (
        <p className="chat__readonly">Консультация завершена — переписка доступна только для чтения.</p>
      ) : (
        <form className="chat__form" onSubmit={send}>
          <textarea
            className="input chat__input"
            rows={1}
            value={text}
            maxLength={limits.MAX_CHAT_MESSAGE}
            placeholder="Сообщение… (Enter — отправить, Shift+Enter — новая строка)"
            onChange={onChange}
            onKeyDown={onKeyDown}
            disabled={connection !== 'online'}
            aria-label="Сообщение"
          />
          <button className="btn btn--primary chat__send" disabled={!text.trim() || connection !== 'online'} aria-label="Отправить">
            <Icon name="send" size={18} />
          </button>
        </form>
      )}
    </section>
  );
}

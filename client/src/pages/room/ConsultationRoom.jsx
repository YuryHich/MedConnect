import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { fetchConsultation, setConsultationStatus } from '../../api';
import { Icon } from '../../components/Icon';
import { Empty, Modal, Notice, Spinner, StatusBadge } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { connectSocket } from '../../socket';
import { formatDate, formatMoney, FORMAT_LABELS, STATUS_LABELS } from '../../lib/format';
import { ChatPanel } from './ChatPanel';
import { VideoStage } from './VideoStage';

const ACTIONS = {
  completed: { label: 'Отметить проведённой', icon: 'check', tone: 'primary' },
  cancelled: { label: 'Отменить консультацию', icon: 'close', tone: 'danger' },
};

export function ConsultationRoom() {
  const { id } = useParams();
  const { user } = useAuth();
  const notify = useToast();
  const [consultation, setConsultation] = useState(null);
  const [error, setError] = useState(null);
  const [socket, setSocket] = useState(null);
  const [members, setMembers] = useState([]);
  const [confirm, setConfirm] = useState(null);
  const [statusNote, setStatusNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [video, setVideo] = useState(false);
  const known = useRef(null);

  const load = useCallback(() => fetchConsultation(id)
    .then((data) => {
      if (known.current && known.current.status !== data.status) {
        setStatusNote(`Статус изменён: теперь «${STATUS_LABELS[data.status]}».`);
      }
      known.current = data;
      setConsultation(data);
      setError(null);
    })
    .catch((err) => setError(err)), [id]);

  useEffect(() => {
    known.current = null;
    setConsultation(null);
    load();
  }, [load]);

  useEffect(() => {
    const s = connectSocket();
    setSocket(s);
    s.on('chat:members', (list) => setMembers(list || []));
    s.on('consultation:updated', () => load());
    s.on('connect', () => load());
    return () => {
      s.emit('leave', { consultationId: id });
      s.removeAllListeners();
      s.disconnect();
      setSocket(null);
    };
  }, [id, load]);

  const applyStatus = async () => {
    const target = confirm;
    setBusy(true);
    try {
      const updated = await setConsultationStatus(consultation.id, { status: target, revision: consultation.revision });
      known.current = updated;
      setConsultation(updated);
      setStatusNote('');
      notify(`Статус: ${STATUS_LABELS[updated.status]}`);
      setConfirm(null);
    } catch (err) {
      setConfirm(null);
      if (err.code === 'STALE_REVISION' && err.current) {
        known.current = err.current;
        setConsultation(err.current);
        setStatusNote(`Пока вы подтверждали, статус изменил другой участник: теперь «${STATUS_LABELS[err.current.status]}». Проверьте и повторите, если нужно.`);
      } else {
        notify(err.message, 'error');
        load();
      }
    } finally {
      setBusy(false);
    }
  };

  if (error) {
    return (
      <div className="page">
        <Empty icon="alert" title={error.status === 403 ? 'Это чужая консультация' : 'Консультация не найдена'}>
          <p>{error.message}</p>
          <Link to="/consultations" className="btn btn--ghost">К списку</Link>
        </Empty>
      </div>
    );
  }
  if (!consultation) return <div className="page"><Spinner /></div>;

  const counterpart = consultation.relation === 'patient'
    ? { name: consultation.doctor?.fullName, caption: consultation.doctor?.specialty }
    : { name: consultation.patientName, caption: 'пациент' };
  const others = members.filter((m) => m.id !== String(user.id));
  const active = consultation.status === 'planned';
  const videoAllowed = consultation.format === 'video' && active;

  return (
    <div className="room">
      <header className="room__head">
        <Link to="/consultations" className="icon-btn" aria-label="К списку консультаций"><Icon name="arrowLeft" /></Link>
        <div className="room__title">
          <p className="eyebrow">Консультация №{consultation.id} · {FORMAT_LABELS[consultation.format]}</p>
          <h1>{counterpart.name}</h1>
          <p className="room__meta">
            <span><Icon name="calendar" size={14} /> {formatDate(consultation.date)}</span>
            <span><Icon name="clock" size={14} /> {consultation.startTime}–{consultation.endTime}</span>
            <span>{formatMoney(consultation.price)}</span>
            <StatusBadge status={consultation.status} />
          </p>
        </div>
        <div className="room__actions">
          {videoAllowed && (
            <button type="button" className={`btn ${video ? 'btn--dark' : 'btn--ghost'} video-entry`} onClick={() => setVideo((on) => !on)}>
              <Icon name={video ? 'videoOff' : 'video'} size={16} /> {video ? 'Скрыть видео' : 'Видео'}
            </button>
          )}
          {consultation.allowedStatuses.map((status) => (
            <button key={status} type="button" className={`btn btn--${ACTIONS[status].tone === 'danger' ? 'danger-ghost' : 'primary'}`}
              onClick={() => setConfirm(status)}>
              <Icon name={ACTIONS[status].icon} size={16} /> {ACTIONS[status].label}
            </button>
          ))}
        </div>
      </header>

      {statusNote && <Notice tone="warning" onClose={() => setStatusNote('')}>{statusNote}</Notice>}

      <div className={`room__body${video ? ' room__body--video' : ''}`}>
        {video && videoAllowed && (
          <VideoStage socket={socket} consultationId={consultation.id} others={others} counterpart={counterpart} />
        )}
        <ChatPanel
          socket={socket}
          consultationId={consultation.id}
          user={user}
          readOnly={!active}
          others={others}
          counterpart={counterpart}
        />
      </div>

      <Modal
        open={Boolean(confirm)}
        title={confirm ? ACTIONS[confirm].label : ''}
        onClose={() => setConfirm(null)}
        size="sm"
        footer={(
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setConfirm(null)}>Назад</button>
            <button type="button" className={`btn ${confirm === 'cancelled' ? 'btn--danger' : 'btn--primary'}`} disabled={busy} onClick={applyStatus}>
              {busy ? 'Сохраняем…' : 'Подтвердить'}
            </button>
          </>
        )}
      >
        <p>
          Консультация {formatDate(consultation.date)}, {consultation.startTime}–{consultation.endTime} получит статус
          {' '}«{confirm ? STATUS_LABELS[confirm] : ''}». Изменить его обратно будет нельзя, переписка станет доступна только для чтения.
        </p>
      </Modal>
    </div>
  );
}

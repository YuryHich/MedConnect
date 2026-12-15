import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../components/Icon';
import { Monogram } from '../../components/ui';

const CAMERA_ERRORS = {
  NotAllowedError: 'Доступ к камере запрещён. Разрешите его в настройках сайта и нажмите «Включить камеру».',
  NotFoundError: 'Камера не найдена.',
  NotReadableError: 'Камера занята другим приложением.',
  OverconstrainedError: 'Камера не поддерживает нужный режим.',
};

/**
 * Сцена видеоконсультации: собственная камера в углу (getUserMedia), остальная
 * область — состояние собеседника. Поток между участниками не передаётся:
 * это потребовало бы WebRTC с TURN-сервером, что выходит за рамки проекта.
 */
export function VideoStage({ socket, consultationId, others, counterpart }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const attempt = useRef(0);
  const mounted = useRef(false);
  const [state, setState] = useState('idle');
  const [message, setMessage] = useState('');

  const announce = (on) => socket?.emit('video:camera', { consultationId: String(consultationId), on });

  const stop = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setState('idle');
    announce(false);
  };

  const start = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setState('error');
      setMessage('Браузер не даёт доступ к камере на этой странице: нужен HTTPS или localhost.');
      return;
    }
    setState('requesting');
    attempt.current += 1;
    const current = attempt.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      // Разрешение пришло после ухода со страницы или повторного запроса — поток не нужен
      if (!mounted.current || current !== attempt.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
      stream.getVideoTracks()[0]?.addEventListener('ended', stop);
      setState('live');
      announce(true);
    } catch (err) {
      if (!mounted.current || current !== attempt.current) return;
      setState('error');
      setMessage(CAMERA_ERRORS[err.name] || `Не удалось включить камеру: ${err.message}`);
    }
  };

  useEffect(() => {
    mounted.current = true;
    start();
    return () => {
      mounted.current = false;
      attempt.current += 1;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      socket?.emit('video:camera', { consultationId: String(consultationId), on: false });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const peer = others[0];

  return (
    <section className="stage" aria-label="Видео">
      <div className={`stage__peer${peer ? ' is-present' : ''}`}>
        <Monogram name={counterpart.name} size="xl" />
        <p className="stage__peer-name">{counterpart.name}</p>
        <p className="stage__peer-state">
          {!peer && 'Собеседник ещё не подключился к комнате'}
          {peer && !peer.camera && 'Собеседник в комнате, камера выключена'}
          {peer?.camera && 'Собеседник включил камеру'}
        </p>
        {peer && <p className="stage__peer-note">Видео собеседника в этой версии не передаётся — общайтесь в чате.</p>}
      </div>

      <div className={`stage__self stage__self--${state}`}>
        <video ref={videoRef} autoPlay playsInline muted />
        {state !== 'live' && (
          <div className="stage__self-placeholder">
            <Icon name={state === 'error' ? 'videoOff' : 'video'} size={22} />
            <span>{state === 'requesting' ? 'Ждём разрешения…' : 'Камера выключена'}</span>
          </div>
        )}
        <span className="stage__self-label">Вы</span>
      </div>

      <div className="stage__controls">
        {state === 'live'
          ? <button type="button" className="btn btn--dark btn--sm" onClick={stop}><Icon name="videoOff" size={16} /> Выключить камеру</button>
          : <button type="button" className="btn btn--light btn--sm" onClick={start} disabled={state === 'requesting'}><Icon name="video" size={16} /> Включить камеру</button>}
      </div>

      {state === 'error' && <p className="stage__error"><Icon name="alert" size={14} /> {message}</p>}
    </section>
  );
}

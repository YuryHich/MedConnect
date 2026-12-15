import { useEffect, useRef } from 'react';

/**
 * Пока открыта форма правки, раз в intervalMs и при возврате на вкладку
 * запрашивает свежую запись. Если её revision больше текущего — вызывает onNewer.
 */
export function useRevisionSync({ enabled, load, revision, intervalMs, onNewer }) {
  const latest = useRef({ load, revision, onNewer });
  useEffect(() => {
    latest.current = { load, revision, onNewer };
  });

  useEffect(() => {
    if (!enabled) return undefined;
    let stopped = false;
    const tick = async () => {
      if (document.hidden || stopped) return;
      try {
        const remote = await latest.current.load();
        if (!stopped && remote && remote.revision > latest.current.revision) latest.current.onNewer(remote);
      } catch {
        // временная ошибка сети: следующая попытка через интервал
      }
    };
    const timer = setInterval(tick, intervalMs);
    const onVisible = () => { if (!document.hidden) tick(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled, intervalMs]);
}

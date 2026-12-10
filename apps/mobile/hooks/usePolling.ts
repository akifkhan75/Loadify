import { useEffect, useRef } from 'react';

/** Runs `fn` now and then every `intervalMs` while `enabled`; stops on unmount. Never overlaps itself. */
export function usePolling(fn: () => Promise<unknown> | unknown, intervalMs: number, enabled = true) {
  const latest = useRef(fn);
  latest.current = fn;

  useEffect(() => {
    if (!enabled) return undefined;
    let stopped = false;
    let running = false;
    const tick = async () => {
      if (running || stopped) return;
      running = true;
      try {
        await latest.current();
      } catch {
        /* the caller surfaces errors; polling just tries again */
      } finally {
        running = false;
      }
    };
    tick();
    const id = setInterval(tick, intervalMs);
    return () => {
      stopped = true;
      clearInterval(id);
    };
  }, [intervalMs, enabled]);
}

import * as React from 'react';
import { raf, useEvent } from '@rc-component/util';

/**
 * Runs the notice auto-close timer and reports progress updates.
 * Returns controls to pause and resume the timer.
 */
export default function useNoticeTimer(
  duration: number | false | null,
  onClose: VoidFunction,
  onUpdate: (ptg: number) => void,
  times?: number,
) {
  const mergedDuration = typeof duration === 'number' ? duration : 0;
  const durationMs = Math.max(mergedDuration, 0) * 1000;
  const onEventClose = useEvent(onClose);
  const onEventUpdate = useEvent(onUpdate);

  const [walking, setWalking] = React.useState(durationMs > 0);
  const passTimeRef = React.useRef(0);
  const lastRafTimeRef = React.useRef<number | null>(null);

  function syncPassTime() {
    const now = performance.now();
    const lastRafTime = lastRafTimeRef.current;

    if (lastRafTime !== null) {
      passTimeRef.current += now - lastRafTime;
    }

    lastRafTimeRef.current = now;
  }

  const onPause = React.useCallback(() => {
    syncPassTime();
    lastRafTimeRef.current = null;
    setWalking(false);
  }, []);

  const onResume = React.useCallback(() => {
    if (durationMs > 0) {
      lastRafTimeRef.current = performance.now();
      setWalking(true);
    } else {
      onEventUpdate(0);
    }
  }, [durationMs]);

  // Reset progress without resuming a paused notice on same-key updates.
  React.useEffect(() => {
    passTimeRef.current = 0;
    lastRafTimeRef.current = null;
    onEventUpdate(0);
  }, [durationMs, times]);

  React.useEffect(() => {
    setWalking(durationMs > 0);
  }, [durationMs]);

  // Trigger update when walking changed.
  React.useEffect(() => {
    if (!walking || durationMs <= 0) {
      return;
    }

    let rafId: number | null = null;

    function step() {
      syncPassTime();

      if (passTimeRef.current >= durationMs) {
        onEventUpdate(1);
        onEventClose();
      } else {
        onEventUpdate(Math.min(passTimeRef.current / durationMs, 1));
        rafId = raf(step);
      }
    }

    step();

    return () => {
      raf.cancel(rafId!);
    };
  }, [durationMs, times, walking]);

  return [onResume, onPause] as const;
}

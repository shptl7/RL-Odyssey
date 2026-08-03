import { useEffect, useRef } from 'react';

/**
 * Drives a simulation step on an interval.
 *
 * The step callback is read through a ref, so the interval is created once per
 * running/interval change instead of being torn down and rebuilt on every tick — which is
 * what happened when `step` was a `useCallback` depending on the state it advances.
 */
export function useRunLoop(running: boolean, intervalMs: number, step: () => void) {
  const stepRef = useRef(step);
  // Written after commit, not during render: a discarded render must not update it.
  useEffect(() => {
    stepRef.current = step;
  });

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => stepRef.current(), Math.max(1, intervalMs));
    return () => clearInterval(id);
  }, [running, intervalMs]);
}

/**
 * requestAnimationFrame loop with guaranteed cleanup, for the animated diagrams.
 * `onFrame` receives eased progress in [0,1] and the loop stops once it reaches 1.
 */
export function useProgressAnimation(durationMs: number) {
  const frameRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    },
    []
  );

  return {
    start(onFrame: (progress: number) => void, onDone?: () => void) {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      const started = performance.now();

      const tick = () => {
        const progress = Math.min(1, (performance.now() - started) / durationMs);
        onFrame(progress);
        if (progress < 1) {
          frameRef.current = requestAnimationFrame(tick);
        } else {
          frameRef.current = null;
          onDone?.();
        }
      };

      frameRef.current = requestAnimationFrame(tick);
    },
    cancel() {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
    },
  };
}

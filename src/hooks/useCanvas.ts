import { useCallback, useEffect, useRef } from 'react';

export interface CanvasSize {
  width: number;
  height: number;
}

export type DrawFn = (ctx: CanvasRenderingContext2D, size: CanvasSize) => void;

/**
 * Handles the boilerplate every canvas in this project repeated: device-pixel-ratio sizing,
 * clearing, and redrawing.
 *
 * Three things it fixes over the hand-rolled version:
 *   1. The backing buffer is only reallocated when the element's size actually changes,
 *      instead of on every simulation tick (20-30x/second).
 *   2. `setTransform` replaces `scale`, which accumulated whenever the buffer wasn't reset.
 *   3. A ResizeObserver redraws on layout changes — previously a canvas stayed stale and
 *      stretched after the window was resized.
 *
 * `draw` may close over current state freely; it is re-read after every commit.
 */
export function useCanvas(draw: DrawFn) {
  const ref = useRef<HTMLCanvasElement>(null);
  // Only the ResizeObserver needs the callback outside of render, so this is written in an
  // effect rather than during render (a discarded render must not update it).
  const drawRef = useRef(draw);

  const paint = useCallback(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;

    const dpr = window.devicePixelRatio || 1;
    const bufferWidth = Math.round(width * dpr);
    const bufferHeight = Math.round(height * dpr);

    if (canvas.width !== bufferWidth || canvas.height !== bufferHeight) {
      canvas.width = bufferWidth;
      canvas.height = bufferHeight;
    }

    // Idempotent: safe whether or not the buffer was just reset.
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    drawRef.current(ctx, { width, height });
  }, []);

  // No dependency array: runs after every commit, so the picture always matches the state
  // that was actually rendered.
  useEffect(() => {
    drawRef.current = draw;
    paint();
  });

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(paint);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [paint]);

  return ref;
}

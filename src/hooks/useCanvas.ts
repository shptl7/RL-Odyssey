import { useEffect, useRef } from 'react';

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
 * `draw` is re-read every render, so it can close over current state freely.
 */
export function useCanvas(draw: DrawFn) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef(draw);
  drawRef.current = draw;

  const render = useRef(() => {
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
  }).current;

  // After every render, so the picture always matches the latest state.
  useEffect(render);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(render);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [render]);

  return ref;
}

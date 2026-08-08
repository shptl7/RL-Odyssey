import { useCallback, useEffect, useRef, useState } from 'react';
import { useRunLoop } from '../hooks/useRunLoop';
import { useCanvas } from '../hooks/useCanvas';
import MathBlock from './MathBlock';
import { ACCENT, FONT_DATA, HEAT, INK, heatStep, withAlpha } from '../utils/palette';

interface TrajectoryPoint {
  theta1: number;
  theta2: number;
  jVal: number;
}

// 2D multimodal performance landscape with local maxima and global peak
function performanceLandscape(t1: number, t2: number): number {
  // Peak 1: Global Maximum around (0.8, 0.7)
  const g1 = 2.0 * Math.exp(-((t1 - 0.8) ** 2 + (t2 - 0.7) ** 2) / 0.4);
  // Peak 2: Local Maximum around (-0.8, -0.6)
  const g2 = 1.2 * Math.exp(-((t1 + 0.8) ** 2 + (t2 + 0.6) ** 2) / 0.5);
  // Saddle effect
  const valley = -0.3 * Math.sin(t1 * 3) * Math.cos(t2 * 3);
  return g1 + g2 + valley;
}

function computeGradient(t1: number, t2: number, eps = 1e-4): [number, number] {
  const f = performanceLandscape(t1, t2);
  const grad1 = (performanceLandscape(t1 + eps, t2) - f) / eps;
  const grad2 = (performanceLandscape(t1, t2 + eps) - f) / eps;
  return [grad1, grad2];
}

// Canvas bounds
const MIN_VAL = -1.8;
const MAX_VAL = 1.8;
const TRAIL_LENGTH = 150;
/** How far one arrow-key press nudges θ. */
const KEY_STEP = 0.08;

/**
 * Hill-climb to the nearest local maximum. The labelled peaks are *not* exactly at the
 * Gaussian centres, because the sin/cos valley term shifts them — so find them numerically
 * rather than hardcoding the centres and mislabelling the true optimum.
 */
function climbToPeak(t1: number, t2: number): [number, number] {
  let x = t1;
  let y = t2;
  let step = 0.05;
  for (let i = 0; i < 400 && step > 1e-4; i++) {
    const [g1, g2] = computeGradient(x, y);
    const mag = Math.hypot(g1, g2);
    if (mag < 1e-6) break;
    const nx = Math.max(MIN_VAL, Math.min(MAX_VAL, x + (g1 / mag) * step));
    const ny = Math.max(MIN_VAL, Math.min(MAX_VAL, y + (g2 / mag) * step));
    if (performanceLandscape(nx, ny) <= performanceLandscape(x, y)) {
      step *= 0.5;
      continue;
    }
    x = nx;
    y = ny;
  }
  return [x, y];
}

/** Both optima, resolved once at module load and sorted so the higher one is the global. */
const PEAKS = [climbToPeak(0.8, 0.7), climbToPeak(-0.8, -0.6)]
  .map(([t1, t2]) => ({ t1, t2, j: performanceLandscape(t1, t2) }))
  .sort((a, b) => b.j - a.j)
  .map((peak, i) => ({ ...peak, label: i === 0 ? 'Global optimum J*' : 'Local optimum' }));

interface AscentState {
  theta: [number, number];
  velocity: [number, number];
  trajectory: TrajectoryPoint[];
}

function initAscent(start: [number, number]): AscentState {
  return {
    theta: start,
    velocity: [0, 0],
    trajectory: [
      { theta1: start[0], theta2: start[1], jVal: performanceLandscape(start[0], start[1]) },
    ],
  };
}

export default function PolicyLandscape2D() {
  const [learningRate, setLearningRate] = useState(0.08);
  const [momentum, setMomentum] = useState(0.5);
  const [noiseLevel, setNoiseLevel] = useState(0.02);
  const [ascent, setAscent] = useState<AscentState>(() => initAscent([-0.5, 0.8]));
  const [isAscending, setIsAscending] = useState(false);

  const { theta, trajectory } = ascent;

  // Velocity and position advance together in one computed value. Previously the velocity
  // ref was mutated *inside* a setState updater, so StrictMode's double invocation applied
  // momentum twice per step.
  const ascentRef = useRef(ascent);
  // Mirrored after commit rather than during render, per React's ref rules.
  useEffect(() => {
    ascentRef.current = ascent;
  });
  const configRef = useRef({ learningRate, momentum, noiseLevel });
  // Mirrored after commit rather than during render, per React's ref rules.
  useEffect(() => {
    configRef.current = { learningRate, momentum, noiseLevel };
  });

  const resetTrajectory = useCallback((startPos: [number, number]) => {
    const fresh = initAscent(startPos);
    ascentRef.current = fresh;
    setAscent(fresh);
  }, []);

  const stepGradientAscent = useCallback(() => {
    const { learningRate: lr, momentum: beta, noiseLevel: sigma } = configRef.current;
    const prev = ascentRef.current;
    const [t1, t2] = prev.theta;

    const [g1, g2] = computeGradient(t1, t2);
    const noise1 = (Math.random() - 0.5) * sigma;
    const noise2 = (Math.random() - 0.5) * sigma;

    const v1 = beta * prev.velocity[0] + lr * (g1 + noise1);
    const v2 = beta * prev.velocity[1] + lr * (g2 + noise2);

    const newT1 = Math.max(MIN_VAL, Math.min(MAX_VAL, t1 + v1));
    const newT2 = Math.max(MIN_VAL, Math.min(MAX_VAL, t2 + v2));

    const next: AscentState = {
      theta: [newT1, newT2],
      velocity: [v1, v2],
      trajectory: [
        ...prev.trajectory.slice(-(TRAIL_LENGTH - 1)),
        { theta1: newT1, theta2: newT2, jVal: performanceLandscape(newT1, newT2) },
      ],
    };

    ascentRef.current = next;
    setAscent(next);
  }, []);

  useRunLoop(isAscending, 40, stepGradientAscent);

  /**
   * The heatmap, vector field and peak markers depend only on the canvas size, so they are
   * rendered once into an offscreen canvas and blitted. Previously this was ~2000 fillRect
   * calls plus 81 numeric gradients on *every* animation frame.
   */
  const backdropRef = useRef<{ canvas: HTMLCanvasElement; w: number; h: number } | null>(null);

  const getBackdrop = (w: number, h: number) => {
    const cached = backdropRef.current;
    if (cached && cached.w === w && cached.h === h) return cached.canvas;

    const dpr = window.devicePixelRatio || 1;
    const off = document.createElement('canvas');
    off.width = Math.round(w * dpr);
    off.height = Math.round(h * dpr);
    const c = off.getContext('2d');
    if (!c) return off;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);

    const toX = (val: number) => ((val - MIN_VAL) / (MAX_VAL - MIN_VAL)) * w;
    const toY = (val: number) => ((MAX_VAL - val) / (MAX_VAL - MIN_VAL)) * h;

    // Heatmap surface
    const stepSize = 14;
    for (let px = 0; px < w; px += stepSize) {
      for (let py = 0; py < h; py += stepSize) {
        const t1 = MIN_VAL + (px / w) * (MAX_VAL - MIN_VAL);
        const t2 = MAX_VAL - (py / h) * (MAX_VAL - MIN_VAL);
        const j = performanceLandscape(t1, t2);

        /**
         * The objective as a contour plate. It was a navy-to-purple ramp at 85% alpha, which under
         * this palette is a dark field on cream with the trajectory lost inside it; in fourteen-pixel
         * blocks the surface was already quantised, so stepping the colour too simply says what the
         * blocks were always saying.
         *
         * Capped at the fourth plate rather than the fifth. The fifth is the accent, and the accent
         * belongs to the thing that moves — a peak painted in it would swallow the agent standing on
         * it, which is exactly where the agent ends up.
         */
        const norm = Math.max(0, Math.min(1, (j + 0.3) / 2.3));
        c.fillStyle = HEAT[Math.min(heatStep(norm), 3)];
        c.fillRect(px, py, stepSize, stepSize);
      }
    }

    // Gradient vector field
    const arrowGrid = 9;
    for (let gx = 0; gx < arrowGrid; gx++) {
      for (let gy = 0; gy < arrowGrid; gy++) {
        const t1 = MIN_VAL + ((gx + 0.5) / arrowGrid) * (MAX_VAL - MIN_VAL);
        const t2 = MIN_VAL + ((gy + 0.5) / arrowGrid) * (MAX_VAL - MIN_VAL);
        const [g1, g2] = computeGradient(t1, t2);
        const mag = Math.hypot(g1, g2);
        if (mag <= 0.05) continue;

        const sx = toX(t1);
        const sy = toY(t2);
        c.beginPath();
        c.moveTo(sx, sy);
        c.lineTo(sx + (g1 / mag) * 12, sy + (-g2 / mag) * 12);
        c.strokeStyle = withAlpha(INK, 0.25);
        c.lineWidth = 1.2;
        c.stroke();
      }
    }

    // Peak markers, at the numerically located optima
    for (const p of PEAKS) {
      const px = toX(p.t1);
      const py = toY(p.t2);
      c.beginPath();
      c.arc(px, py, 5, 0, Math.PI * 2);
      c.fillStyle = INK;
      c.fill();

      c.font = FONT_DATA(9);
      c.fillStyle = INK;
      c.textAlign = 'center';
      c.fillText(`${p.label} (${p.j.toFixed(2)})`, px, py - 9);
    }

    backdropRef.current = { canvas: off, w, h };
    return off;
  };

  // Render trajectory and agent over the cached backdrop
  const canvasRef = useCanvas((ctx, { width: w, height: h }) => {
    const toScreenX = (val: number) => ((val - MIN_VAL) / (MAX_VAL - MIN_VAL)) * w;
    const toScreenY = (val: number) => ((MAX_VAL - val) / (MAX_VAL - MIN_VAL)) * h;

    ctx.drawImage(getBackdrop(w, h), 0, 0, w, h);

    // Parameter trajectory trail
    if (trajectory.length > 1) {
      ctx.beginPath();
      trajectory.forEach((pt, i) => {
        const x = toScreenX(pt.theta1);
        const y = toScreenY(pt.theta2);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = ACCENT;
      ctx.lineWidth = 3;
      ctx.stroke();

      // Draw trajectory points
      trajectory.forEach((pt, i) => {
        if (i % 3 === 0) {
          const x = toScreenX(pt.theta1);
          const y = toScreenY(pt.theta2);
          ctx.beginPath();
          ctx.arc(x, y, 2.5, 0, Math.PI * 2);
          ctx.fillStyle = withAlpha(ACCENT, 0.5);
          ctx.fill();
        }
      });
    }

    // 5. Current Agent Location (θ₁, θ₂)
    const curX = toScreenX(theta[0]);
    const curY = toScreenY(theta[1]);

    ctx.fillStyle = withAlpha(ACCENT, 0.9);
    ctx.beginPath();
    ctx.arc(curX, curY, 18, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = ACCENT;
    ctx.beginPath();
    ctx.arc(curX, curY, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Canvas overlay HUD
    ctx.font = FONT_DATA(10);
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.fillText(`θ = (${theta[0].toFixed(2)}, ${theta[1].toFixed(2)})  J(θ) = ${performanceLandscape(theta[0], theta[1]).toFixed(3)}`, 14, 22);
  });

  // Pointer events cover mouse, pen and touch, so tapping works on a phone.
  const handleCanvasPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    e.currentTarget.focus();
    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    const t1 = MIN_VAL + (clickX / canvas.clientWidth) * (MAX_VAL - MIN_VAL);
    const t2 = MAX_VAL - (clickY / canvas.clientHeight) * (MAX_VAL - MIN_VAL);

    resetTrajectory([t1, t2]);
  };

  /** Keyboard equivalent of clicking to reposition the agent. */
  const handleCanvasKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    const [t1, t2] = ascentRef.current.theta;
    const stride = e.shiftKey ? KEY_STEP * 3 : KEY_STEP;
    const clamp = (v: number) => Math.max(MIN_VAL, Math.min(MAX_VAL, v));

    switch (e.key) {
      case 'ArrowLeft':
        e.preventDefault();
        resetTrajectory([clamp(t1 - stride), t2]);
        break;
      case 'ArrowRight':
        e.preventDefault();
        resetTrajectory([clamp(t1 + stride), t2]);
        break;
      case 'ArrowUp':
        e.preventDefault();
        resetTrajectory([t1, clamp(t2 + stride)]);
        break;
      case 'ArrowDown':
        e.preventDefault();
        resetTrajectory([t1, clamp(t2 - stride)]);
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        setIsAscending(r => !r);
        break;
    }
  };

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex items-center gap-4 flex-wrap">
        <button
          onClick={() => setIsAscending(!isAscending)}
          className="px-5 py-2 rounded-xl text-sm font-bold bg-accent text-dark-900 hover:scale-105 transition-transform cursor-pointer"
        >
          {isAscending ? '⏸ Pause Ascent' : '▶ Ascend Landscape'}
        </button>
        <button
          onClick={stepGradientAscent}
          disabled={isAscending}
          className="px-4 py-2 rounded-xl text-sm font-medium glass-card text-slate-300 hover:text-white transition-colors disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          Step →
        </button>
        <button
          onClick={() => resetTrajectory([-0.5, 0.8])}
          className="px-4 py-2 rounded-xl text-sm font-medium glass-card text-slate-300 hover:text-white transition-colors cursor-pointer"
        >
          ↻ Reset Pos
        </button>

        <div className="text-xs font-mono text-slate-400 ml-auto">
          Tap the map to place the agent, or focus it and use arrow keys
        </div>
      </div>

      {/* Parameter Sliders */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass-card rounded-xl p-3">
          <div className="flex justify-between text-xs font-mono text-slate-400 mb-1">
            <label htmlFor="pl-lr">Learning Rate (α)</label>
            <span className="text-accent-cyan font-bold">{learningRate.toFixed(2)}</span>
          </div>
          <input
            type="range"
            id="pl-lr"
            min="0.01"
            max="0.25"
            step="0.01"
            value={learningRate}
            onChange={(e) => setLearningRate(parseFloat(e.target.value))}
            className="w-full accent-accent"
          />
        </div>

        <div className="glass-card rounded-xl p-3">
          <div className="flex justify-between text-xs font-mono text-slate-400 mb-1">
            <label htmlFor="pl-momentum">Momentum (β)</label>
            <span className="text-accent-purple font-bold">{momentum.toFixed(2)}</span>
          </div>
          <input
            type="range"
            id="pl-momentum"
            min="0.0"
            max="0.9"
            step="0.05"
            value={momentum}
            onChange={(e) => setMomentum(parseFloat(e.target.value))}
            className="w-full accent-accent"
          />
        </div>

        <div className="glass-card rounded-xl p-3">
          <div className="flex justify-between text-xs font-mono text-slate-400 mb-1">
            <label htmlFor="pl-noise">Gradient Noise (σ)</label>
            <span className="text-accent-pink font-bold">{noiseLevel.toFixed(2)}</span>
          </div>
          <input
            type="range"
            id="pl-noise"
            min="0.0"
            max="0.1"
            step="0.01"
            value={noiseLevel}
            onChange={(e) => setNoiseLevel(parseFloat(e.target.value))}
            className="w-full accent-accent"
          />
        </div>
      </div>

      {/* Live readout — also available to screen readers, unlike the canvas HUD. */}
      <div className="grid grid-cols-3 gap-4">
        <div className="glass-card rounded-xl p-3 text-center">
          <div className="text-xs text-slate-500 mb-1">θ₁</div>
          <div className="text-lg font-mono text-accent-cyan">{theta[0].toFixed(3)}</div>
        </div>
        <div className="glass-card rounded-xl p-3 text-center">
          <div className="text-xs text-slate-500 mb-1">θ₂</div>
          <div className="text-lg font-mono text-accent-cyan">{theta[1].toFixed(3)}</div>
        </div>
        <div className="glass-card rounded-xl p-3 text-center">
          <div className="text-xs text-slate-500 mb-1">J(θ)</div>
          <div className="text-lg font-mono text-accent-teal">
            {performanceLandscape(theta[0], theta[1]).toFixed(3)}
          </div>
        </div>
      </div>

      {/* 2D Landscape Canvas */}
      <div className="relative">
        <canvas
          ref={canvasRef}
          onPointerDown={handleCanvasPointer}
          onKeyDown={handleCanvasKeyDown}
          tabIndex={0}
          className="w-full h-80 rounded-2xl cursor-crosshair shadow-lg border border-white/10 touch-none focus:outline-2 focus:outline-accent-cyan"
          role="img"
          aria-label={`Performance landscape. Agent at theta (${theta[0].toFixed(2)}, ${theta[1].toFixed(
            2
          )}) with J = ${performanceLandscape(theta[0], theta[1]).toFixed(
            3
          )}. Arrow keys move the agent; Enter starts and stops the ascent.`}
        />
        <div className="absolute bottom-3 right-4 text-[10px] text-slate-400 font-mono bg-paper-sunk px-2 py-1 rounded">
          {/* "Bright = higher" was true of the old dark field and is the opposite of true now: on
              paper the objective rises into the warm plates and falls towards the page. */}
          Heatmap: warmer = higher J(θ) | Vectors: ∇_θ J(θ)
        </div>
      </div>

      {/* Educational Insight */}
      <div className="glass-card rounded-xl p-4 text-xs text-slate-400 border-l-4 border-accent-cyan">
        <strong className="text-white">Landscape Exploration:</strong> Policy gradients perform
        stochastic gradient ascent on the non-convex performance objective{' '}
        <MathBlock latex="J(\theta)" />. Notice how momentum helps escape small saddle points, but a
        high learning rate can overshoot the global optimum peak.
      </div>
    </div>
  );
}

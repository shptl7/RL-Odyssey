import { useCallback, useEffect, useRef, useState } from 'react';
import { useRunLoop } from '../hooks/useRunLoop';
import { useCanvas } from '../hooks/useCanvas';
import {
  drawSample,
  featureCount,
  getFeatures,
  gridError,
  hasDiverged,
  initWeights,
  meanSquaredError,
  predict,
  sgdStep,
  trueFn,
  type BasisType,
  type Sample,
} from '../rl/approx';
import { ACCENT_DEEP, FONT_BODY, FONT_DATA, HEAT, INK, INK_FAINT, INK_SOFT, PAPER, PAPER_SUNK, withAlpha } from '../utils/palette';

const RECENT_SAMPLES = 50;
const MSE_WINDOW = 20;

interface TrainState {
  weights: number[];
  samples: Sample[];
  step: number;
  mse: number;
  trueError: number;
}

function initTrainState(basis: BasisType, complexity: number): TrainState {
  const weights = initWeights(basis, complexity);
  return {
    weights,
    samples: [],
    step: 0,
    mse: 0,
    trueError: gridError(weights, basis, complexity),
  };
}

export default function FunctionApprox() {
  const [basis, setBasis] = useState<BasisType>('fourier');
  const [complexity, setComplexity] = useState(3);
  const [alpha, setAlpha] = useState(0.1);
  const [isRunning, setIsRunning] = useState(false);
  const [train, setTrain] = useState<TrainState>(() => initTrainState('fourier', 3));


  // The whole training state moves together, so MSE is always computed from the same
  // weights and samples as the step that produced it (it used to read a stale closure).
  const trainRef = useRef(train);
  // Mirrored after commit rather than during render, per React's ref rules.
  useEffect(() => {
    trainRef.current = train;
  });
  const configRef = useRef({ basis, complexity, alpha });
  // Mirrored after commit rather than during render, per React's ref rules.
  useEffect(() => {
    configRef.current = { basis, complexity, alpha };
  });

  const trainStep = useCallback(() => {
    const { basis: b, complexity: k, alpha: a } = configRef.current;
    const prev = trainRef.current;

    const sample = drawSample();
    const weights = sgdStep(prev.weights, sample, b, k, a);
    const samples = [...prev.samples.slice(-(RECENT_SAMPLES - 1)), sample];

    const next: TrainState = {
      weights,
      samples,
      step: prev.step + 1,
      mse: meanSquaredError(weights, samples.slice(-MSE_WINDOW), b, k),
      trueError: gridError(weights, b, k),
    };

    trainRef.current = next;
    setTrain(next);
  }, []);

  const { weights, samples, step, mse, trueError } = train;
  const diverged = hasDiverged(weights);

  // Both stop conditions are derived from state rather than written back into it.
  useRunLoop(isRunning && !diverged, 50, trainStep);

  /** Discard training and rebuild for the given model shape. */
  const restart = useCallback((nextBasis: BasisType, nextComplexity: number) => {
    setIsRunning(false);
    const fresh = initTrainState(nextBasis, nextComplexity);
    trainRef.current = fresh;
    setTrain(fresh);
  }, []);

  const reset = useCallback(() => {
    restart(configRef.current.basis, configRef.current.complexity);
  }, [restart]);

  const canvasRef = useCanvas((ctx, { width: w, height: h }) => {
    ctx.fillStyle = PAPER;
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 8);
    ctx.fill();

    const pad = 30;
    const plotW = w - pad * 2;
    const plotH = h - pad * 2;

    const toY = (v: number) => pad + (1 - (v + 1) / 2) * plotH;

    ctx.strokeStyle = PAPER_SUNK;
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = pad + (i / 4) * plotH;
      ctx.beginPath();
      ctx.moveTo(pad, y);
      ctx.lineTo(w - pad, y);
      ctx.stroke();
    }

    ctx.font = FONT_DATA(10);
    ctx.fillStyle = INK_FAINT;
    ctx.fillText('1', 10, pad + 5);
    ctx.fillText('0', 10, pad + plotH / 2 + 3);
    ctx.fillText('-1', 5, pad + plotH - 2);

    // True function
    ctx.beginPath();
    for (let i = 0; i <= 100; i++) {
      const x = i / 100;
      const px = pad + x * plotW;
      const py = toY(trueFn(x));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Approximation, clipped to the plot box rather than clamped per point — a diverging
    // fit now visibly leaves the frame instead of flattening onto the edge.
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad, pad, plotW, plotH);
    ctx.clip();
    ctx.beginPath();
    for (let i = 0; i <= 200; i++) {
      const x = i / 200;
      const px = pad + x * plotW;
      const py = toY(predict(x, weights, basis, complexity));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = HEAT[3];
    ctx.lineWidth = 2;
    ctx.stroke();

    for (const s of samples) {
      ctx.fillStyle = withAlpha(ACCENT_DEEP, 0.5);
      ctx.beginPath();
      ctx.arc(pad + s.x * plotW, toY(s.y), 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.font = FONT_BODY(11);
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.fillText('● True f(x)', w - 96, 20);
    ctx.fillStyle = HEAT[3];
    ctx.fillText('● v̂(x,w)', w - 96, 35);

    if (diverged) {
      ctx.font = FONT_BODY(13, 500);
      ctx.fillStyle = INK_SOFT;
      ctx.textAlign = 'center';
      ctx.fillText('diverged — lower α or reduce complexity', w / 2, pad + plotH / 2);
    }
  });

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex items-center gap-4 flex-wrap">
        <div role="group" aria-label="Basis" className="flex items-center gap-1 glass-card rounded-xl overflow-hidden">
          {(['fourier', 'polynomial', 'rbf'] as const).map(b => (
            <button
              key={b}
              onClick={() => {
                setBasis(b);
                restart(b, complexity);
              }}
              aria-pressed={basis === b}
              className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                basis === b ? 'bg-accent-indigo/20 text-accent-indigo' : 'text-slate-400 hover:text-white'
              }`}
            >
              {b === 'fourier' ? 'Fourier' : b === 'polynomial' ? 'Polynomial' : 'RBF'}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-500 font-mono" htmlFor="fa-complexity">complexity</label>
          <input
            id="fa-complexity"
            type="range"
            min="1"
            max="8"
            value={complexity}
            onChange={e => {
              const next = parseInt(e.target.value);
              setComplexity(next);
              restart(configRef.current.basis, next);
            }}
            className="w-20 accent-accent"
          />
          <span className="text-xs font-mono text-accent-indigo w-4">{complexity}</span>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-500 font-mono" htmlFor="fa-alpha">α</label>
          <input
            id="fa-alpha"
            type="range"
            min="0.01"
            max="0.5"
            step="0.01"
            value={alpha}
            onChange={e => setAlpha(parseFloat(e.target.value))}
            className="w-20 accent-accent"
          />
          <span className="text-xs font-mono text-accent-pink w-8">{alpha.toFixed(2)}</span>
        </div>
        <button
          onClick={() => setIsRunning(r => !r)}
          disabled={diverged}
          className="px-4 py-2 rounded-xl text-sm font-bold bg-accent text-dark-900 hover:scale-105 transition-transform cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {isRunning ? '⏸ Pause' : '▶ Train'}
        </button>
        <button
          onClick={trainStep}
          disabled={isRunning || diverged}
          className="px-4 py-2 rounded-xl text-sm font-medium glass-card text-slate-300 hover:text-white transition-colors disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          Step →
        </button>
        <button
          onClick={reset}
          className="px-4 py-2 rounded-xl text-sm font-medium glass-card text-slate-300 hover:text-white transition-colors cursor-pointer"
        >
          ↻ Reset
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="glass-card rounded-xl p-4 text-center">
          <div className="text-2xl font-black text-white">{step}</div>
          <div className="text-xs text-slate-500">Samples</div>
        </div>
        <div className="glass-card rounded-xl p-4 text-center">
          <div className="text-2xl font-black text-accent-pink">{featureCount(basis, complexity)}</div>
          <div className="text-xs text-slate-500">Weights</div>
        </div>
        <div className="glass-card rounded-xl p-4 text-center">
          <div className="text-2xl font-black text-accent-amber">
            {diverged ? '∞' : mse.toFixed(4)}
          </div>
          <div className="text-xs text-slate-500">MSE (last {MSE_WINDOW})</div>
        </div>
        <div className="glass-card rounded-xl p-4 text-center">
          <div className="text-2xl font-black text-accent-cyan">
            {diverged ? '∞' : trueError.toFixed(4)}
          </div>
          <div className="text-xs text-slate-500">True error</div>
        </div>
      </div>

      {/* Plot */}
      <canvas
        ref={canvasRef}
        className="w-full h-72 rounded-xl"
        role="img"
        aria-label={
          diverged
            ? 'Approximation has diverged'
            : `Approximation after ${step} samples; error against the true function ${trueError.toFixed(4)}`
        }
      />

      {/* Weights */}
      <div>
        <div className="text-xs font-mono text-slate-500 mb-2">Weight vector w</div>
        <div className="flex gap-1 h-12 items-end">
          {weights.map((weight, i) => {
            const maxW = Math.max(...weights.map(Math.abs), 0.1);
            const height = Math.min(100, (Math.abs(weight) / maxW) * 100);
            return (
              <div
                key={i}
                className="flex-1 rounded-t transition-all duration-200"
                style={{
                  height: `${height}%`,
                  backgroundColor: weight >= 0 ? INK : INK_SOFT,
                  opacity: 0.4 + (Math.abs(weight) / maxW) * 0.6,
                }}
                title={`w[${i}] = ${weight.toFixed(3)} (φ${i})`}
              />
            );
          })}
        </div>
        <div className="flex gap-1 mt-1">
          {weights.map((_, i) => (
            <div key={i} className="flex-1 text-center text-[8px] text-slate-600 font-mono">
              {i}
            </div>
          ))}
        </div>
        <div className="text-[10px] text-slate-600 mt-1 font-mono">
          φ(0.5) = [{getFeatures(0.5, basis, complexity).map(f => f.toFixed(2)).join(', ')}]
        </div>
      </div>

      <div className="glass-card rounded-xl p-4 text-sm">
        <div className="flex items-start gap-3">
          <span className="text-lg" aria-hidden="true">💡</span>
          <div className="text-slate-400">
            <strong className="text-white">Function Approximation:</strong> we fit the green target
            with a linear combination of basis functions, learning w by SGD. "MSE" is measured on
            the recent samples the agent actually saw; "true error" compares against the target on
            a fixed grid — the gap between them is exactly overfitting. Two things worth trying:
            push <strong>Fourier</strong> past complexity 3 at α = 0.5 and it blows up within a couple of hundred samples,
            because the step size overshoots on every feature at once. Push{' '}
            <strong>Polynomial</strong> to α = 0.5 and it doesn't diverge but fits badly — on
            [0,1] the high-degree terms xᵈ are minuscule, so those weights barely move and the
            basis is poorly conditioned rather than unstable. RBF tolerates the largest α of the
            three, since only the bumps near each sample are active.
          </div>
        </div>
      </div>
    </div>
  );
}

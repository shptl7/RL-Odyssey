import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { useCanvas } from '../hooks/useCanvas';
import { useRunLoop } from '../hooks/useRunLoop';
import {
  drawBackground,
  drawReferenceLine,
  drawSeries,
  makePlot,
  runningAverage,
} from '../utils/chart';
import { ACCENT, ACCENT_DEEP, HEAT, INK, INK_SOFT, withAlpha } from '../utils/palette';

const K = 5;
const HISTORY_LIMIT = 200;

interface Arm {
  trueMean: number;
  pulls: number;
  totalReward: number;
  estimatedValue: number;
}

interface SimState {
  arms: Arm[];
  step: number;
  totalReward: number;
  rewardHistory: number[];
}

/**
 * Every random number a step needs, drawn up front. Keeping them out of the reducer is what
 * makes the reducer pure — React may invoke it more than once per dispatch (it does exactly
 * that under StrictMode), and a reducer that rolled its own dice would produce a different
 * episode on each invocation.
 */
interface StepDraws {
  explore: number;
  randomArm: number;
  tieBreak: number;
  rewardNoise: number;
}

type SimAction = { type: 'step'; draws: StepDraws; epsilon: number } | { type: 'reset'; arms: Arm[] };

/** Standard normal via Box–Muller. */
function gauss(): number {
  let u = 0;
  while (u === 0) u = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random());
}

function drawStep(): StepDraws {
  return {
    explore: Math.random(),
    randomArm: Math.random(),
    tieBreak: Math.random(),
    rewardNoise: gauss(),
  };
}

/** q*(a) ~ N(0,1), matching the testbed in Sutton & Barto §2.3. */
function initArms(): Arm[] {
  return Array.from({ length: K }, () => ({
    trueMean: gauss(),
    pulls: 0,
    totalReward: 0,
    estimatedValue: 0,
  }));
}

function initState(): SimState {
  return { arms: initArms(), step: 0, totalReward: 0, rewardHistory: [] };
}

/**
 * Greedy action with ties broken uniformly at random. Ties matter here: every estimate
 * starts at 0, so a `>` comparison would make the greedy agent pick arm 1 forever and the
 * ε = 0 case would look like a bug rather than a lesson about exploration.
 */
function greedyAction(arms: Arm[], tieBreak: number): number {
  const best = Math.max(...arms.map(a => a.estimatedValue));
  const tied: number[] = [];
  for (let i = 0; i < arms.length; i++) {
    if (arms[i].estimatedValue === best) tied.push(i);
  }
  return tied[Math.min(tied.length - 1, Math.floor(tieBreak * tied.length))];
}

function reducer(state: SimState, action: SimAction): SimState {
  if (action.type === 'reset') {
    return { arms: action.arms, step: 0, totalReward: 0, rewardHistory: [] };
  }

  const { draws, epsilon } = action;
  const chosen =
    draws.explore < epsilon
      ? Math.min(K - 1, Math.floor(draws.randomArm * K))
      : greedyAction(state.arms, draws.tieBreak);

  // R ~ N(q*(a), 1)
  const reward = state.arms[chosen].trueMean + draws.rewardNoise;

  const arms = state.arms.map((arm, i) => {
    if (i !== chosen) return arm;
    const pulls = arm.pulls + 1;
    const totalReward = arm.totalReward + reward;
    return { ...arm, pulls, totalReward, estimatedValue: totalReward / pulls };
  });

  return {
    arms,
    step: state.step + 1,
    totalReward: state.totalReward + reward,
    rewardHistory: [...state.rewardHistory.slice(-(HISTORY_LIMIT - 1)), reward],
  };
}

export default function BanditSimulator() {
  const [sim, dispatch] = useReducer(reducer, undefined, initState);
  const [isRunning, setIsRunning] = useState(false);
  const [epsilon, setEpsilon] = useState(0.1);

  // Read through a ref so the run loop doesn't restart every time the slider moves.
  const epsilonRef = useRef(epsilon);
  // Mirrored after commit rather than during render, per React's ref rules.
  useEffect(() => {
    epsilonRef.current = epsilon;
  });

  const doStep = useCallback(() => {
    dispatch({ type: 'step', draws: drawStep(), epsilon: epsilonRef.current });
  }, []);

  useRunLoop(isRunning, 50, doStep);

  const { arms, step, totalReward, rewardHistory } = sim;

  // Draw reward chart
  const canvasRef = useCanvas((ctx, size) => {
    drawBackground(ctx, size, 8);
    if (rewardHistory.length < 2) return;

    const curve = runningAverage(rewardHistory, 20);
    const optimalMean = Math.max(...arms.map(a => a.trueMean));
    // Include the optimal line in the range so it's always visible.
    const minY = Math.min(...curve, optimalMean) - 0.5;
    const maxY = Math.max(...curve, optimalMean) + 0.5;
    const plot = makePlot(size, { top: 8, right: 8, bottom: 8, left: 8 }, minY, maxY);

    drawSeries(ctx, plot, curve, { color: ACCENT });

    // A flat wash under the curve rather than a fade to transparent. Gradients are out, and a fade
    // was doing nothing here anyway: the fill is only ever a few tens of pixels tall, so the ramp
    // never had room to read as one.
    ctx.lineTo(plot.x(curve.length - 1, curve.length), plot.top + plot.height);
    ctx.lineTo(plot.left, plot.top + plot.height);
    ctx.closePath();
    ctx.fillStyle = withAlpha(ACCENT, 0.1);
    ctx.fill();

    drawReferenceLine(ctx, plot, optimalMean, { label: 'optimal' });
  });

  const bestArm = arms.reduce((best, arm, i) => (arm.trueMean > arms[best].trueMean ? i : best), 0);
  // One value per arm, and they have to stay distinct: these tint the estimate, the value bar and
  // the pull-count bar, so two arms sharing a colour makes the comparison the lab exists for
  // unreadable. Five of the palette's six ink-and-accent values, deliberately spelled out rather
  // than taken from `series()` — these are solid fills, and `series()` separates its later entries
  // by dash pattern, which a filled bar cannot show.
  const armColors = [ACCENT, INK, HEAT[3], INK_SOFT, ACCENT_DEEP];

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4 flex-wrap">
        <div className="flex items-center gap-2">
          <label className="text-sm text-slate-400 font-mono" htmlFor="bandit-epsilon">ε =</label>
          <input
            id="bandit-epsilon"
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={epsilon}
            onChange={e => setEpsilon(parseFloat(e.target.value))}
            className="w-32 accent-accent"
          />
          <span className="text-sm font-mono text-accent-cyan w-10">{epsilon.toFixed(2)}</span>
        </div>
        <button
          onClick={() => setIsRunning(r => !r)}
          className="px-4 py-2 rounded-xl text-sm font-bold bg-accent text-dark-900 hover:scale-105 transition-transform cursor-pointer"
        >
          {isRunning ? '⏸ Pause' : '▶ Run'}
        </button>
        <button
          onClick={doStep}
          disabled={isRunning}
          className="px-4 py-2 rounded-xl text-sm font-medium glass-card text-slate-300 hover:text-white transition-colors disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          Step →
        </button>
        <button
          onClick={() => {
            setIsRunning(false);
            dispatch({ type: 'reset', arms: initArms() });
          }}
          className="px-4 py-2 rounded-xl text-sm font-medium glass-card text-slate-300 hover:text-white transition-colors cursor-pointer"
        >
          ↻ Reset
        </button>
        <div className="text-sm text-slate-500 font-mono ml-auto">
          t = {step} | Σr = {totalReward.toFixed(1)}
        </div>
      </div>

      {/* Arms */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {arms.map((arm, i) => (
          <div
            key={i}
            className={`glass-card rounded-xl p-4 text-center transition-all ${
              i === bestArm ? 'ring-1 ring-accent-teal/40' : ''
            }`}
          >
            <div className="text-2xl mb-2" aria-hidden="true">🎰</div>
            <div className="text-xs font-mono text-slate-500 mb-1">Arm {i + 1}</div>
            <div className="text-sm font-bold mb-1" style={{ color: armColors[i] }}>
              Q̂ = {arm.estimatedValue.toFixed(2)}
            </div>
            <div className="text-xs text-slate-600">n = {arm.pulls}</div>
            {/* Estimated value mapped from [-3,3] onto the bar */}
            <div className="mt-2 h-1 bg-dark-700 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.max(0, Math.min(100, ((arm.estimatedValue + 3) / 6) * 100))}%`,
                  backgroundColor: armColors[i],
                }}
              />
            </div>
            <div className="text-[10px] text-slate-600 mt-1 font-mono">
              true: {arm.trueMean.toFixed(2)}
            </div>
          </div>
        ))}
      </div>

      {/* Reward Chart */}
      <div>
        <div className="text-xs font-mono text-slate-500 mb-2">Running Average Reward</div>
        <canvas ref={canvasRef} className="w-full h-32 rounded-lg" role="img" aria-label="Running average reward over time versus the optimal arm's mean" />
      </div>

      {/* Action Distribution — one continuous bar, so the segments sum to exactly 100% */}
      <div>
        <div className="text-xs font-mono text-slate-500 mb-2">Action Distribution</div>
        <div className="flex h-6 rounded overflow-hidden bg-dark-700">
          {arms.map((arm, i) => (
            <div
              key={i}
              className="transition-all duration-300"
              style={{
                width: step > 0 ? `${(arm.pulls / step) * 100}%` : '20%',
                backgroundColor: armColors[i],
                opacity: 0.7,
              }}
              title={`Arm ${i + 1}: ${arm.pulls} pulls`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

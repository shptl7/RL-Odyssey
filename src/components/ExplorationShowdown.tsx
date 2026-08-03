import { useCallback, useEffect, useRef, useState } from 'react';
import { argmaxRandomTies, sampleBeta } from '../rl/random';
import { useCanvas } from '../hooks/useCanvas';
import { useRunLoop } from '../hooks/useRunLoop';
import {
  drawBackground,
  drawHorizontalGrid,
  drawSeries,
  drawTitle,
  drawXTicks,
  makePlot,
} from '../utils/chart';

const ARMS_COUNT = 5;
const MAX_STEPS = 2000;

/** Optimistic initial values only work with a constant step size — see the note below. */
const OPTIMISTIC_Q0 = 5;
const OPTIMISTIC_ALPHA = 0.1;
const EPSILON = 0.1;

/**
 * UCB1's exploration bonus is √(2 ln t / N) = √2 · √(ln t / N), so c = √2 is the textbook
 * value for rewards bounded in [0,1] — which is what Bernoulli arms give. Sutton's Figure
 * 2.4 uses c = 2 instead because its rewards are unit-variance Gaussians spanning roughly
 * [-3, 3]; reusing c = 2 on a [0,1] reward scale badly over-explores.
 */
const UCB_C_DEFAULT = Math.SQRT2;

interface Arm {
  id: number;
  trueProb: number;
}

interface AgentState {
  pulls: number[];
  /** Value estimate. Sample average, except for the optimistic agent (constant α). */
  q: number[];
  successes: number[];
  failures: number[];
  cumulativeRegret: number[];
  currentRegret: number;
  totalReward: number;
}

interface Params {
  ucbC: number;
}

interface Strategy {
  id: string;
  /** Name may depend on tunable parameters. */
  name: (p: Params) => string;
  color: string;
  note: (p: Params) => string;
  init: () => AgentState;
  select: (s: AgentState, t: number, p: Params) => number;
  update: (s: AgentState, arm: number, reward: number) => void;
}

function baseState(q0: number): AgentState {
  return {
    pulls: Array(ARMS_COUNT).fill(0),
    q: Array(ARMS_COUNT).fill(q0),
    successes: Array(ARMS_COUNT).fill(0),
    failures: Array(ARMS_COUNT).fill(0),
    cumulativeRegret: [0],
    currentRegret: 0,
    totalReward: 0,
  };
}

/** Q_{n+1} = Q_n + (1/n)(R − Q_n) — the incremental sample average. */
function sampleAverageUpdate(s: AgentState, arm: number, reward: number) {
  s.q[arm] += (reward - s.q[arm]) / s.pulls[arm];
}

const STRATEGIES: Strategy[] = [
  {
    id: 'eps',
    name: () => `ε-Greedy (ε=${EPSILON})`,
    color: '#00d4ff',
    note: () =>
      'Sample averages from Q₁=0. Explores at a fixed rate forever, so it keeps paying for exploration even once the best arm is obvious.',
    init: () => baseState(0),
    select: s =>
      Math.random() < EPSILON
        ? Math.floor(Math.random() * ARMS_COUNT)
        : // Ties broken at random — with an all-zero table a `>` scan would always pick arm 1.
          argmaxRandomTies(s.q),
    update: sampleAverageUpdate,
  },
  {
    id: 'ucb',
    name: p => `UCB (c=${p.ucbC.toFixed(2)})`,
    color: '#a855f7',
    note: p =>
      `Q(a) + c·√(ln t / N(a)). The bonus shrinks as an arm is sampled, so suboptimal arms are pulled only logarithmically often. c=√2≈1.41 is textbook UCB1 for rewards in [0,1]; at c=${p.ucbC.toFixed(
        2
      )} the bonus ${p.ucbC > 1.8 ? 'dwarfs the gaps between arms, so it over-explores' : p.ucbC < 0.7 ? 'is small, so it commits early and can miss the best arm' : 'is roughly matched to the reward scale'}.`,
    init: () => baseState(0),
    select: (s, t, p) => {
      // Any untried arm has an infinite bound, so try each one once first.
      const untried = s.pulls.indexOf(0);
      if (untried !== -1) return untried;
      const scores = s.q.map((q, i) => q + p.ucbC * Math.sqrt(Math.log(t) / s.pulls[i]));
      return argmaxRandomTies(scores);
    },
    update: sampleAverageUpdate,
  },
  {
    id: 'thompson',
    name: () => 'Thompson Sampling',
    color: '#34d399',
    note: () =>
      'Keeps a Beta(1+wins, 1+losses) posterior per arm and pulls the argmax of one sample from each — it explores in proportion to the probability an arm is best, with nothing to tune.',
    init: () => baseState(0),
    select: s => {
      const draws = s.successes.map((wins, i) => sampleBeta(1 + wins, 1 + s.failures[i]));
      return argmaxRandomTies(draws);
    },
    update: sampleAverageUpdate,
  },
  {
    id: 'optimistic',
    name: () => `Optimistic Greedy (Q₁=${OPTIMISTIC_Q0})`,
    color: '#fbbf24',
    note: () =>
      `Purely greedy (ε=0) but every arm starts at Q₁=${OPTIMISTIC_Q0}, far above any achievable reward. Disappointment alone drives the early exploration. It needs a constant step size α=${OPTIMISTIC_ALPHA}: with a sample average the very first pull would overwrite Q₁ and the optimism would vanish.`,
    init: () => baseState(OPTIMISTIC_Q0),
    select: s => argmaxRandomTies(s.q),
    update: (s, arm, reward) => {
      s.q[arm] += OPTIMISTIC_ALPHA * (reward - s.q[arm]);
    },
  },
];

function cloneAgent(s: AgentState): AgentState {
  return {
    pulls: [...s.pulls],
    q: [...s.q],
    successes: [...s.successes],
    failures: [...s.failures],
    cumulativeRegret: s.cumulativeRegret,
    currentRegret: s.currentRegret,
    totalReward: s.totalReward,
  };
}

export default function ExplorationShowdown() {
  const [arms, setArms] = useState<Arm[]>([
    { id: 0, trueProb: 0.2 },
    { id: 1, trueProb: 0.4 },
    { id: 2, trueProb: 0.85 },
    { id: 3, trueProb: 0.35 },
    { id: 4, trueProb: 0.6 },
  ]);
  const [agents, setAgents] = useState<AgentState[]>(() => STRATEGIES.map(s => s.init()));
  const [step, setStep] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [speed, setSpeed] = useState(50);
  const [ucbC, setUcbC] = useState(UCB_C_DEFAULT);

  const params: Params = { ucbC };
  const bestProb = Math.max(...arms.map(a => a.trueProb));

  // Simulation state lives in refs so the run loop is a stable callback and the step function
  // stays pure with respect to React state.
  const agentsRef = useRef(agents);
  // Mirrored after commit rather than during render, per React's ref rules.
  useEffect(() => {
    agentsRef.current = agents;
  });
  const armsRef = useRef(arms);
  // Mirrored after commit rather than during render, per React's ref rules.
  useEffect(() => {
    armsRef.current = arms;
  });
  const stepRef = useRef(step);
  // Mirrored after commit rather than during render, per React's ref rules.
  useEffect(() => {
    stepRef.current = step;
  });
  const paramsRef = useRef(params);
  // Mirrored after commit rather than during render, per React's ref rules.
  useEffect(() => {
    paramsRef.current = params;
  });

  const doStep = useCallback(() => {
    if (stepRef.current >= MAX_STEPS) {
      setIsRunning(false);
      return;
    }

    const currentArms = armsRef.current;
    const best = Math.max(...currentArms.map(a => a.trueProb));
    const t = stepRef.current + 1;

    const next = agentsRef.current.map((prev, i) => {
      const s = cloneAgent(prev);
      const strategy = STRATEGIES[i];
      const arm = strategy.select(s, t, paramsRef.current);

      const win = Math.random() < currentArms[arm].trueProb ? 1 : 0;
      s.pulls[arm] += 1;
      strategy.update(s, arm, win);
      if (win) s.successes[arm] += 1;
      else s.failures[arm] += 1;

      s.totalReward += win;
      s.currentRegret = prev.currentRegret + (best - currentArms[arm].trueProb);
      // Full history, no sliding window — the x-axis really is the step count.
      s.cumulativeRegret = [...prev.cumulativeRegret, s.currentRegret];
      return s;
    });

    agentsRef.current = next;
    stepRef.current = t;
    setAgents(next);
    setStep(t);
  }, []);

  useRunLoop(isRunning, Math.max(10, 200 - speed * 1.8), doStep);

  const reset = useCallback(() => {
    setIsRunning(false);
    const fresh = STRATEGIES.map(s => s.init());
    agentsRef.current = fresh;
    stepRef.current = 0;
    setAgents(fresh);
    setStep(0);
  }, []);

  const randomizeArms = () => {
    const next = Array.from({ length: ARMS_COUNT }, (_, i) => ({
      id: i,
      trueProb: Math.round((0.15 + Math.random() * 0.75) * 100) / 100,
    }));
    armsRef.current = next;
    setArms(next);
    reset();
  };

  // Regret curves
  const canvasRef = useCanvas((ctx, size) => {
    drawBackground(ctx, size);

    const maxRegret = Math.max(10, ...agents.flatMap(a => a.cumulativeRegret));
    const plot = makePlot(size, { left: 55, right: 25, top: 35, bottom: 42 }, 0, maxRegret);

    drawHorizontalGrid(ctx, plot, 4, { format: v => v.toFixed(1) });
    // X axis is the true step index, so the curve never silently becomes a window.
    drawXTicks(ctx, plot, Math.max(1, step));

    agents.forEach((agent, i) => {
      drawSeries(ctx, plot, agent.cumulativeRegret, { color: STRATEGIES[i].color, width: 2.5 });
    });

    drawTitle(ctx, 'Cumulative Regret  R(t) = t·μ* − Σ μ(aᵢ)   (lower is better)', plot.left, 22);

    ctx.font = '10px Inter, sans-serif';
    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'center';
    ctx.fillText('Time Steps', size.width / 2, size.height - 8);
  });

  const leader = agents.reduce(
    (bestIdx, a, i) => (a.currentRegret < agents[bestIdx].currentRegret ? i : bestIdx),
    0
  );

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex items-center gap-4 flex-wrap">
        <button
          onClick={() => setIsRunning(r => !r)}
          disabled={step >= MAX_STEPS}
          className="px-5 py-2.5 rounded-xl text-sm font-bold bg-gradient-to-r from-accent-cyan to-accent-purple text-dark-900 hover:scale-105 transition-transform cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {isRunning ? '⏸ Pause Race' : '▶ Run Exploration Race'}
        </button>
        <button
          onClick={doStep}
          disabled={isRunning || step >= MAX_STEPS}
          className="px-4 py-2 rounded-xl text-sm font-medium glass-card text-slate-300 hover:text-white transition-colors disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          Step →
        </button>
        <button
          onClick={randomizeArms}
          className="px-4 py-2 rounded-xl text-sm font-medium glass-card text-slate-300 hover:text-white transition-colors cursor-pointer"
        >
          🎲 Randomize Probabilities
        </button>
        <button
          onClick={reset}
          className="px-4 py-2 rounded-xl text-sm font-medium glass-card text-slate-300 hover:text-white transition-colors cursor-pointer"
        >
          ↻ Reset
        </button>

        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-500 font-mono" htmlFor="showdown-ucb-c">
            UCB c
          </label>
          <input
            id="showdown-ucb-c"
            type="range"
            min="0.2"
            max="3"
            step="0.1"
            value={ucbC}
            onChange={e => {
              setUcbC(parseFloat(e.target.value));
              reset();
            }}
            className="w-20 accent-purple-400"
          />
          <span className="text-xs font-mono text-accent-purple w-8">{ucbC.toFixed(2)}</span>
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <label className="text-xs text-slate-500 font-mono" htmlFor="showdown-speed">Speed</label>
          <input
            id="showdown-speed"
            type="range"
            min="1"
            max="100"
            value={speed}
            onChange={e => setSpeed(parseInt(e.target.value))}
            className="w-20 accent-cyan-400"
          />
          <span className="text-xs font-mono text-slate-400 ml-2">
            t = {step}/{MAX_STEPS}
          </span>
        </div>
      </div>

      {/* True arm probabilities */}
      <div className="glass-card rounded-xl p-4">
        <div className="text-xs font-mono text-slate-500 mb-3 flex items-center justify-between gap-2 flex-wrap">
          <span>True Arm Payoffs [Bernoulli P(win)]</span>
          <span className="text-accent-teal font-bold">
            Optimal: Arm #{arms.findIndex(a => a.trueProb === bestProb) + 1} ({(bestProb * 100).toFixed(0)}%)
          </span>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-3">
          {arms.map(arm => {
            const isBest = arm.trueProb === bestProb;
            return (
              <div
                key={arm.id}
                className={`bg-dark-800 rounded-xl p-3 text-center border transition-all ${
                  isBest ? 'border-accent-teal shadow-[0_0_15px_rgba(52,211,153,0.2)]' : 'border-white/5'
                }`}
              >
                <div className="text-xs font-mono text-slate-400">Arm #{arm.id + 1}</div>
                <div className={`text-xl font-black my-1 ${isBest ? 'text-accent-teal' : 'text-white'}`}>
                  {(arm.trueProb * 100).toFixed(0)}%
                </div>
                <div className="h-1.5 bg-dark-700 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${isBest ? 'bg-accent-teal' : 'bg-slate-500'}`}
                    style={{ width: `${arm.trueProb * 100}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Regret chart */}
      <canvas
        ref={canvasRef}
        className="w-full h-72 rounded-xl"
        role="img"
        aria-label={`Cumulative regret after ${step} steps: ${agents
          .map((a, i) => `${STRATEGIES[i].name(params)} ${a.currentRegret.toFixed(1)}`)
          .join('; ')}`}
      />

      {/* Leaderboard */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {agents.map((agent, i) => {
          const strategy = STRATEGIES[i];
          return (
            <div
              key={strategy.id}
              className={`glass-card rounded-xl p-4 border-t-2 transition-all ${
                i === leader && step > 0 ? 'ring-1 ring-accent-teal/40' : ''
              }`}
              style={{ borderTopColor: strategy.color }}
            >
              <div className="flex items-center gap-2 mb-2">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: strategy.color }} />
                <span className="text-xs font-bold text-white">{strategy.name(params)}</span>
              </div>

              <div className="flex justify-between items-baseline mb-2">
                <div className="text-xs text-slate-500 font-mono">Regret:</div>
                <div className="text-lg font-black font-mono" style={{ color: strategy.color }}>
                  {agent.currentRegret.toFixed(1)}
                </div>
              </div>

              <div className="flex justify-between items-baseline text-xs text-slate-400 mb-1">
                <span>Wins:</span>
                <span className="font-mono text-white">{agent.totalReward}</span>
              </div>
              <div className="flex justify-between items-baseline text-xs text-slate-400 mb-3">
                <span>% optimal arm:</span>
                <span className="font-mono text-white">
                  {step > 0
                    ? ((agent.pulls[arms.findIndex(a => a.trueProb === bestProb)] / step) * 100).toFixed(0)
                    : '0'}
                  %
                </span>
              </div>

              <div className="space-y-1 pt-2 border-t border-white/5">
                <div className="text-[10px] text-slate-500 font-mono">Arm Pulls Allocation</div>
                {/* One continuous bar so the segments sum to exactly 100%. */}
                <div className="flex h-3 rounded overflow-hidden bg-dark-800">
                  {agent.pulls.map((count, armIdx) => {
                    const pct = step > 0 ? (count / step) * 100 : 20;
                    const isOptimal = arms[armIdx].trueProb === bestProb;
                    return (
                      <div
                        key={armIdx}
                        style={{
                          width: `${pct}%`,
                          backgroundColor: isOptimal ? '#34d399' : '#64748b',
                          opacity: 0.7 + (pct / 100) * 0.3,
                        }}
                        title={`Arm ${armIdx + 1}: ${count} pulls (${pct.toFixed(0)}%)`}
                      />
                    );
                  })}
                </div>
                <div className="text-[9px] text-slate-500 flex justify-between">
                  <span>Arm 1</span>
                  <span className="text-accent-teal">Green = best arm</span>
                  <span>Arm 5</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Strategy notes */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        {STRATEGIES.map(s => (
          <div key={s.id} className="glass-card rounded-xl p-4 border-l-4" style={{ borderLeftColor: s.color }}>
            <h4 className="font-bold mb-1" style={{ color: s.color }}>{s.name(params)}</h4>
            <p className="text-slate-400 leading-relaxed">{s.note(params)}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

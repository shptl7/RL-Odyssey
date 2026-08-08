import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ARROWS,
  COLS,
  NUM_ACTIONS,
  ROWS,
  START,
  initQ,
  isCliff,
  isGoal,
  stepEnv,
  type QTable,
} from '../rl/cliff';
import { OPTIMAL_RETURN } from '../rl/tabular';
import { argmax, argmaxRandomTies } from '../rl/random';
import { useCanvas } from '../hooks/useCanvas';
import { useRunLoop } from '../hooks/useRunLoop';
import {
  drawBackground,
  drawHorizontalGrid,
  drawReferenceLine,
  drawSeries,
  makePlot,
  quantileRange,
  runningAverage,
  withClip,
} from '../utils/chart';
import { ACCENT, FONT_BODY, HEAT, INK, INK_SOFT, PAPER, RULE, withAlpha } from '../utils/palette';

const GAMMA = 1.0; // Undiscounted, as in Sutton & Barto Example 6.6
const MAX_STEPS = 500;
const REWARD_HISTORY = 100;

function selectAction(Q: QTable, r: number, c: number, epsilon: number): number {
  if (Math.random() < epsilon) {
    return Math.floor(Math.random() * NUM_ACTIONS);
  }
  // Ties broken at random: an all-zero table would otherwise always pick "up".
  return argmaxRandomTies(Q[r][c]);
}

interface EpisodeResult {
  Q: QTable;
  path: [number, number][];
  totalReward: number;
}

function runSarsaEpisode(Q: QTable, epsilon: number, alpha: number): EpisodeResult {
  const newQ = Q.map(row => row.map(cell => [...cell]));
  const path: [number, number][] = [];
  let [r, c] = START;
  let totalReward = 0;
  let a = selectAction(newQ, r, c, epsilon);

  for (let step = 0; step < MAX_STEPS; step++) {
    path.push([r, c]);
    const next = stepEnv(r, c, a);
    totalReward += next.reward;

    if (next.done) {
      // Terminal state: Q(s',·) is defined to be 0, so the target is just the reward.
      newQ[r][c][a] += alpha * (next.reward - newQ[r][c][a]);
      path.push([next.r, next.c]);
      break;
    }

    const na = selectAction(newQ, next.r, next.c, epsilon);
    // SARSA update: Q(s,a) += α[r + γQ(s',a') - Q(s,a)]
    newQ[r][c][a] += alpha * (next.reward + GAMMA * newQ[next.r][next.c][na] - newQ[r][c][a]);

    r = next.r;
    c = next.c;
    a = na;
  }

  return { Q: newQ, path, totalReward };
}

function runQLearningEpisode(Q: QTable, epsilon: number, alpha: number): EpisodeResult {
  const newQ = Q.map(row => row.map(cell => [...cell]));
  const path: [number, number][] = [];
  let [r, c] = START;
  let totalReward = 0;

  for (let step = 0; step < MAX_STEPS; step++) {
    path.push([r, c]);
    const a = selectAction(newQ, r, c, epsilon);
    const next = stepEnv(r, c, a);
    totalReward += next.reward;

    if (next.done) {
      newQ[r][c][a] += alpha * (next.reward - newQ[r][c][a]);
      path.push([next.r, next.c]);
      break;
    }

    // Q-Learning update: Q(s,a) += α[r + γ max_a' Q(s',a') - Q(s,a)]
    const maxQ = Math.max(...newQ[next.r][next.c]);
    newQ[r][c][a] += alpha * (next.reward + GAMMA * maxQ - newQ[r][c][a]);

    r = next.r;
    c = next.c;
  }

  return { Q: newQ, path, totalReward };
}

interface AlgoState {
  Q: QTable;
  path: [number, number][];
  rewards: number[];
  pos: [number, number];
}

interface SimState {
  sarsa: AlgoState;
  qlearn: AlgoState;
  episode: number;
}

function initAlgo(): AlgoState {
  return { Q: initQ(), path: [], rewards: [], pos: [START[0], START[1]] };
}

function initSim(): SimState {
  return { sarsa: initAlgo(), qlearn: initAlgo(), episode: 0 };
}

function advance(algo: AlgoState, result: EpisodeResult): AlgoState {
  const last = result.path[result.path.length - 1];
  return {
    Q: result.Q,
    path: result.path,
    rewards: [...algo.rewards.slice(-(REWARD_HISTORY - 1)), result.totalReward],
    pos: [last[0], last[1]],
  };
}

export default function CliffWalking() {
  const [sim, setSim] = useState<SimState>(initSim);
  const [isRunning, setIsRunning] = useState(false);
  const [speed, setSpeed] = useState(50);
  const [epsilon, setEpsilon] = useState(0.1);
  const [alpha, setAlpha] = useState(0.5);

  // The episodes are simulated here rather than inside a setState updater. Updaters must be
  // pure and React may run them more than once per dispatch, which previously caused each
  // episode to be simulated twice and logged two reward entries.
  const simRef = useRef(sim);
  // Mirrored after commit rather than during render, per React's ref rules.
  useEffect(() => {
    simRef.current = sim;
  });

  const runEpisode = useCallback(() => {
    const prev = simRef.current;
    const next: SimState = {
      sarsa: advance(prev.sarsa, runSarsaEpisode(prev.sarsa.Q, epsilon, alpha)),
      qlearn: advance(prev.qlearn, runQLearningEpisode(prev.qlearn.Q, epsilon, alpha)),
      episode: prev.episode + 1,
    };
    // Keep the ref current so back-to-back calls within one render still compose.
    simRef.current = next;
    setSim(next);
  }, [epsilon, alpha]);

  useRunLoop(isRunning, 200 - speed * 1.8, runEpisode);

  const reset = () => {
    setIsRunning(false);
    const fresh = initSim();
    simRef.current = fresh;
    setSim(fresh);
  };

  const { sarsa, qlearn, episode } = sim;

  // Draw reward comparison chart
  const canvasRef = useCanvas((ctx, size) => {
    drawBackground(ctx, size, 8);
    if (sarsa.rewards.length < 2) return;

    const sarsaCurve = runningAverage(sarsa.rewards, 10);
    const qlearnCurve = runningAverage(qlearn.rewards, 10);
    const { minY, maxY } = quantileRange([...sarsaCurve, ...qlearnCurve], 0.05);
    const plot = makePlot(size, { top: 24, right: 12, bottom: 20, left: 40 }, minY, maxY);

    drawHorizontalGrid(ctx, plot, 3);
    drawReferenceLine(ctx, plot, OPTIMAL_RETURN, { label: `optimal ${OPTIMAL_RETURN}` });

    withClip(ctx, plot, () => {
      drawSeries(ctx, plot, sarsaCurve, { color: INK_SOFT });
      drawSeries(ctx, plot, qlearnCurve, { color: ACCENT });
    });

    ctx.font = FONT_BODY(10);
    ctx.textAlign = 'left';
    ctx.fillStyle = INK_SOFT;
    ctx.fillText('SARSA', plot.left, 14);
    ctx.fillStyle = ACCENT;
    ctx.fillText('Q-Learning', plot.left + 50, 14);
  });

  const renderGrid = (algo: AlgoState, label: string, color: string) => {
    const { Q, path, rewards, pos } = algo;

    // Q-value range for cell shading
    const allQ = Q.flat().flat().filter(v => v !== 0);
    const minQ = Math.min(...allQ, -50);
    const maxQ = Math.max(...allQ, 0);
    const range = maxQ - minQ || 1;

    const recent = rewards.slice(-10);
    const recentAvg =
      recent.length > 0 ? (recent.reduce((a, b) => a + b, 0) / recent.length).toFixed(1) : '—';

    return (
      <div>
        <div className="flex items-center gap-2 mb-3">
          <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: color }} aria-hidden="true" />
          <span className="text-sm font-bold text-white">{label}</span>
          <span className="text-xs text-slate-500 font-mono ml-auto">avg: {recentAvg}</span>
        </div>
        <div className="grid gap-0.5" style={{ gridTemplateColumns: `repeat(${COLS}, 1fr)` }}>
          {Array.from({ length: ROWS }).map((_, r) =>
            Array.from({ length: COLS }).map((_, c) => {
              const cliff = isCliff(r, c);
              const goal = isGoal(r, c);
              const start = r === START[0] && c === START[1];
              const inPath = path.some(([pr, pc]) => pr === r && pc === c);
              const isAgent = pos[0] === r && pos[1] === c;
              const maxQVal = Math.max(...Q[r][c]);
              const bestAction = argmax(Q[r][c]);
              const t = (maxQVal - minQ) / range;

              let bg = withAlpha(RULE, 0.5);
              if (cliff) bg = PAPER;
              else if (goal) bg = withAlpha(INK, 0.2);
              else if (start) bg = withAlpha(HEAT[3], 0.2);
              else if (inPath) bg = `${color}15`;
              else if (maxQVal !== 0) {
                const intensity = Math.min(0.4, t * 0.4);
                bg = withAlpha(ACCENT, intensity);
              }

              return (
                <div
                  key={`${r}-${c}`}
                  className="aspect-square flex items-center justify-center text-xs relative rounded-sm transition-colors"
                  style={{ backgroundColor: bg }}
                >
                  {cliff && <span className="text-accent">☠</span>}
                  {goal && <span className="text-accent-emerald">⭐</span>}
                  {start && !isAgent && <span className="text-accent-purple text-[10px]">S</span>}
                  {isAgent && <span className="text-base sm:text-lg">🤖</span>}
                  {!cliff && !goal && !start && !isAgent && maxQVal !== 0 && (
                    <span className="text-slate-500 text-[10px]">{ARROWS[bestAction]}</span>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex items-center gap-4 flex-wrap">
        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-500 font-mono" htmlFor="cliff-epsilon">ε</label>
          <input
            id="cliff-epsilon"
            type="range"
            min="0"
            max="0.5"
            step="0.01"
            value={epsilon}
            onChange={e => setEpsilon(parseFloat(e.target.value))}
            className="w-20 accent-accent"
          />
          <span className="text-xs font-mono text-accent-rose w-8">{epsilon.toFixed(2)}</span>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-500 font-mono" htmlFor="cliff-alpha">α</label>
          <input
            id="cliff-alpha"
            type="range"
            min="0.1"
            max="1"
            step="0.1"
            value={alpha}
            onChange={e => setAlpha(parseFloat(e.target.value))}
            className="w-20 accent-accent"
          />
          <span className="text-xs font-mono text-accent-cyan w-8">{alpha.toFixed(1)}</span>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-500 font-mono" htmlFor="cliff-speed">speed</label>
          <input
            id="cliff-speed"
            type="range"
            min="1"
            max="100"
            value={speed}
            onChange={e => setSpeed(parseInt(e.target.value))}
            className="w-20 accent-accent"
          />
        </div>
        <button
          onClick={() => setIsRunning(r => !r)}
          className="px-4 py-2 rounded-xl text-sm font-bold bg-accent text-dark-900 hover:scale-105 transition-transform cursor-pointer"
        >
          {isRunning ? '⏸ Pause' : '▶ Run'}
        </button>
        <button
          onClick={runEpisode}
          disabled={isRunning}
          className="px-4 py-2 rounded-xl text-sm font-medium glass-card text-slate-300 hover:text-white transition-colors disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          Episode →
        </button>
        <button
          onClick={reset}
          className="px-4 py-2 rounded-xl text-sm font-medium glass-card text-slate-300 hover:text-white transition-colors cursor-pointer"
        >
          ↻ Reset
        </button>
        <div className="text-sm text-slate-500 font-mono ml-auto">ep = {episode}</div>
      </div>

      {/* Side-by-side grids */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-dark-800 rounded-xl p-4">
          {renderGrid(sarsa, 'SARSA (On-Policy)', INK_SOFT)}
        </div>
        <div className="bg-dark-800 rounded-xl p-4">
          {renderGrid(qlearn, 'Q-Learning (Off-Policy)', ACCENT)}
        </div>
      </div>

      {/* Reward comparison chart */}
      <div>
        <div className="text-xs font-mono text-slate-500 mb-2">Episode Reward (10-episode avg)</div>
        <canvas
          ref={canvasRef}
          className="w-full h-28 rounded-lg"
          role="img"
          aria-label="Episode reward per training episode, SARSA versus Q-Learning"
        />
      </div>

      {/* Insight */}
      <div className="glass-card rounded-xl p-4 text-sm">
        <div className="flex items-start gap-3">
          <span className="text-lg" aria-hidden="true">💡</span>
          <div className="text-slate-400">
            <strong className="text-white">Key Observation:</strong> SARSA learns the <em>safe path</em> along the top,
            avoiding the cliff even with ε-greedy exploration. Q-Learning learns the <em>optimal path</em> along the edge,
            but during training falls off more often due to exploring while learning off-policy.
          </div>
        </div>
      </div>
    </div>
  );
}

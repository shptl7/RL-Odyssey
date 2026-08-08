import { useCallback, useState } from 'react';
import { useRunLoop } from '../hooks/useRunLoop';
import {
  ARROWS,
  COLS,
  EVAL_SWEEPS,
  GAMMA,
  ROWS,
  STEP_REWARD,
  initDpState,
  isGoal,
  isWall,
  policyIterationStep,
  valueIterationStep,
  type DpState,
} from '../rl/gridworld';
import { HEAT, HEAT_TEXT, INK, heatStep, withAlpha } from '../utils/palette';

type Mode = 'value' | 'policy';

export default function GridWorldDP() {
  const [dp, setDp] = useState<DpState>(() => initDpState());
  const [mode, setMode] = useState<Mode>('value');
  const [isRunning, setIsRunning] = useState(false);

  // Both step functions are pure, so they're safe to run inside a setState updater — React
  // may invoke it more than once and the result is identical every time.
  const step = useCallback(() => {
    setDp(prev => {
      if (prev.converged) return prev;
      return mode === 'value' ? valueIterationStep(prev) : policyIterationStep(prev);
    });
  }, [mode]);

  // The loop stops itself once a sweep changes nothing — derived, rather than setting state
  // from an effect.
  useRunLoop(isRunning && !dp.converged, 400, step);

  const reset = useCallback(() => {
    setIsRunning(false);
    setDp(initDpState());
  }, []);

  const switchMode = (next: Mode) => {
    setMode(next);
    setIsRunning(false);
    setDp(initDpState());
  };

  const { values, policy, iteration, converged } = dp;

  // Value range for the heatmap, ignoring walls.
  const cellValues: number[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (!isWall(r, c)) cellValues.push(values[r][c]);
    }
  }
  const minVal = Math.min(...cellValues, 0);
  const maxVal = Math.max(...cellValues, 0.01);

  /**
   * Which plate of the heat ramp a cell's value lands on, normalised over the range currently on
   * screen so the field stays readable while the sweeps are still converging.
   *
   * Discrete, not interpolated. This used to mix a continuous rose-to-cyan ramp — two hues from the
   * palette this project no longer has — and read as a smear; five steps read as a value function.
   */
  function cellStep(v: number): number {
    if (maxVal === minVal) return 0;
    return heatStep((v - minVal) / (maxVal - minVal));
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4 flex-wrap">
        <div role="group" aria-label="Algorithm" className="flex items-center gap-1 panel-lab rounded-xl overflow-hidden">
          <button
            onClick={() => switchMode('value')}
            aria-pressed={mode === 'value'}
            className={`px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
              mode === 'value' ? 'bg-accent/20 text-accent-deep' : 'text-ink-soft hover:text-ink'
            }`}
          >
            Value Iteration
          </button>
          <button
            onClick={() => switchMode('policy')}
            aria-pressed={mode === 'policy'}
            title={`${EVAL_SWEEPS} evaluation sweeps per step, then one improvement (truncated policy iteration)`}
            className={`px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
              mode === 'policy' ? 'bg-accent/20 text-accent-deep' : 'text-ink-soft hover:text-ink'
            }`}
          >
            Policy Iteration
          </button>
        </div>
        <button
          onClick={() => setIsRunning(r => !r)}
          disabled={converged}
          className="px-4 py-2 rounded-xl text-sm font-medium bg-accent text-ink cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {isRunning ? '⏸ Pause' : '▶ Run'}
        </button>
        <button
          onClick={step}
          disabled={isRunning || converged}
          className="px-4 py-2 rounded-xl text-sm font-medium panel-lab text-ink hover:text-ink transition-colors disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          Step →
        </button>
        <button
          onClick={reset}
          className="px-4 py-2 rounded-xl text-sm font-medium panel-lab text-ink hover:text-ink transition-colors cursor-pointer"
        >
          ↻ Reset
        </button>
        <div className="text-sm text-ink-soft font-mono ml-auto">
          iter = {iteration} {converged && <span className="text-accent-deep">✓ converged</span>}
        </div>
      </div>

      {/* Grid */}
      <div className="flex justify-center">
        <div
          className="grid gap-1"
          style={{ gridTemplateColumns: `repeat(${COLS}, 1fr)` }}
          role="img"
          aria-label={`${ROWS} by ${COLS} gridworld value function after ${iteration} iterations${
            converged ? ', converged' : ''
          }`}
        >
          {Array.from({ length: ROWS }).map((_, r) =>
            Array.from({ length: COLS }).map((_, c) => {
              const wall = isWall(r, c);
              const goal = isGoal(r, c);
              const step = cellStep(values[r][c]);

              return (
                <div
                  key={`${r}-${c}`}
                  /* Walls are scenery here for the same reason they are in Figure 1: they hold no
                     value, cannot be entered, and are not somewhere the reader can go. Out of the
                     accessibility tree, and with them goes the block glyph — which is a texture,
                     not a word, and was the last thing in the labs measuring below AA. */
                  aria-hidden={wall || undefined}
                  /* The hairline is what keeps the grid a grid: the coldest plate is the paper
                     itself, so without an edge the lowest-valued cells would simply not be there. */
                  className={`w-14 h-14 sm:w-20 sm:h-20 rounded-lg flex flex-col items-center justify-center relative transition-colors duration-500 border border-rule ${
                    wall ? 'bg-rule' : goal ? 'ring-2 ring-accent/50' : ''
                  }`}
                  style={
                    !wall
                      ? goal
                        ? { backgroundColor: withAlpha(INK, 0.2) }
                        : // Paired, so the arrow and the value hold contrast at every plate.
                          { backgroundColor: HEAT[step], color: HEAT_TEXT[step] }
                      : undefined
                  }
                >
                  {wall ? (
                    <span className="text-ink-soft text-lg">▓</span>
                  ) : goal ? (
                    <span className="text-[10px] text-accent-deep font-mono">GOAL</span>
                  ) : (
                    <>
                      {/* No colour class on any of these: they inherit the plate's paired text
                          colour from the cell, which is the only way contrast holds on all five. */}
                      <span className="text-lg">{ARROWS[policy[r][c]]}</span>
                      <span className="text-[10px] font-mono mt-0.5">
                        {values[r][c].toFixed(2)}
                      </span>
                    </>
                  )}

                  <span className="absolute top-0.5 left-1 text-[8px] font-mono">
                    {r},{c}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center justify-center gap-4 sm:gap-6 text-xs text-ink-soft flex-wrap">
        <div className="flex items-center gap-1.5">
          <div className="w-3 h-3 rounded bg-rule" />
          <span>Wall</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-3 h-3 rounded bg-accent/30 ring-1 ring-accent/50" />
          <span>Goal (+1)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div
            className="w-3 h-3 rounded border border-rule"
            style={{ backgroundColor: HEAT[cellStep(maxVal)] }}
          />
          <span>High value</span>
        </div>
        <div className="flex items-center gap-1.5">
          {/* Bordered for the same reason as the cells: the coldest plate is the page. */}
          <div
            className="w-3 h-3 rounded border border-rule"
            style={{ backgroundColor: HEAT[cellStep(minVal)] }}
          />
          <span>Low value</span>
        </div>
      </div>

      <div className="text-xs text-ink-soft text-center font-mono">
        γ = {GAMMA} | reward: {STEP_REWARD} per step | +1 at goal | arrows show current policy
      </div>

      {mode === 'policy' ? (
        <p className="text-xs text-ink-soft text-center max-w-2xl mx-auto">
          Each step runs {EVAL_SWEEPS} evaluation sweeps and then one improvement —{' '}
          <em>truncated</em> policy iteration. Textbook policy iteration evaluates to convergence
          before improving; truncating gets there faster and still reaches π*. "Converged" here
          means the improvement step changed no actions.
        </p>
      ) : (
        <p className="text-xs text-ink-soft text-center max-w-2xl mx-auto">
          Value iteration folds evaluation and improvement into one sweep: V(s) ← max<sub>a</sub>{' '}
          [r + γV(s′)]. Notice value spreading outward from the goal one ring per iteration —
          that is the Bellman optimality operator propagating information one step at a time.
        </p>
      )}
    </div>
  );
}

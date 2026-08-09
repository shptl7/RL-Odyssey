import { useCallback, useMemo, useRef, useState } from 'react';
import { DYNA_MAZE, cellKey } from '../rl/maze';
import {
  DEFAULT_SWEEP_CONFIG,
  createSweepState,
  drawSweep,
  greedyReachesOptimal,
  sweepingStep,
  uniformPlanningStep,
  type SweepState,
} from '../rl/sweeping';
import { seededRng } from '../rl/random';
import { useCanvas } from '../hooks/useCanvas';
import { useRunLoop } from '../hooks/useRunLoop';
import { drawMaze } from '../utils/mazeCanvas';
import { ACCENT, RULE, SECOND_INK, FONT_DATA, withAlpha } from '../utils/palette';

/**
 * Chapter 8.4, as a figure: the same maze, the same seed, two planners.
 *
 * Both agents draw from their own generator seeded identically, and `drawSweep` consumes exactly
 * three numbers per step for either planner — which is what makes their trajectories comparable
 * rather than merely similar. Nothing here re-implements the algorithm; it steps `sweepingStep` and
 * `uniformPlanningStep` and draws what comes back.
 *
 * The number to watch is the backup count. Both planners take the same number of real steps, so the
 * two mazes fill in together and the counters do not: on this seed, prioritised sweeping reaches
 * the optimum having done 785 backups where uniform sampling needs 58,380.
 *
 * Prioritised sweeping does nothing at all for its first several hundred steps, and that is the
 * algorithm rather than a stall. Until the agent stumbles onto the goal every reward is zero, no
 * estimate changes by more than theta, and so nothing is ever queued. The counter sitting at zero
 * while the other climbs is the most instructive thing on the figure.
 *
 * What it deliberately does not claim is that prioritised sweeping converges more *often*. It does
 * not — uniform converges more often on this maze — and the spec has a section on how that error
 * was made and caught.
 */

const MAX_STEPS = 20000;

/**
 * Seed 4, chosen by measuring all five rather than by taste. It is the seed where the chapter's
 * claim is clearest and still honest: prioritised sweeping reaches the optimum at step 966 having
 * done 785 backups, uniform sampling at step 9,729 having done 58,380 — seventy-four times the
 * work. Seed 5 would have been a poor choice for the opposite reason, uniform solving first there.
 */
const SEED = 4;

/**
 * Real steps per tick. One-per-tick at 60fps would take uniform sampling two and a half minutes to
 * finish on this seed, which is not a figure anybody watches to the end. Both planners advance by
 * the same batch, so nothing about the comparison changes.
 */
const STEPS_PER_TICK = 25;

interface Side {
  state: SweepState;
  convergedAt: number | null;
}

function freshSide(): Side {
  return { state: createSweepState(DYNA_MAZE), convergedAt: null };
}

/**
 * One canvas painter, built for either side.
 *
 * Written as a factory taking the side rather than as a helper that calls `useCallback` itself:
 * a hook inside a function called twice during render is two hooks in one position, and React
 * counts them by order. The first version of this file did exactly that.
 */
function paintMaze(
  ctx: CanvasRenderingContext2D,
  size: { width: number; height: number },
  side: Side,
  title: string
): void {
  ctx.clearRect(0, 0, size.width, size.height);

  ctx.font = FONT_DATA(11);
  ctx.fillStyle = SECOND_INK;
  ctx.textAlign = 'left';
  ctx.fillText(title, 0, 12);

  // The model's cells, which is what the agent has actually seen rather than what exists.
  const model = new Set<string>();
  for (const key of side.state.model.keys()) {
    const [r, c] = key.split(',');
    model.add(cellKey(Number(r), Number(c)));
  }

  drawMaze(ctx, size, DYNA_MAZE, false, model, side.state.position, {
    topInset: 20,
    // A solved planner stops moving; fading its agent says so without a second label.
    agentColor: side.convergedAt === null ? ACCENT : withAlpha(ACCENT, 0.45),
  });
}

/** One planner, advanced by `batch` real steps, stopping the moment its greedy policy is optimal. */
function advance(
  side: Side,
  planner: 'uniform' | 'prioritised',
  batch: number,
  config: typeof DEFAULT_SWEEP_CONFIG,
  rng: () => number
): Side {
  if (side.convergedAt !== null) return side;

  let state = side.state;
  for (let i = 0; i < batch; i++) {
    const draws = drawSweep(rng);
    state =
      planner === 'prioritised'
        ? sweepingStep(state, DYNA_MAZE, config, draws)
        : uniformPlanningStep(state, DYNA_MAZE, config, draws, rng);

    if (greedyReachesOptimal(state.Q, DYNA_MAZE)) {
      return { state, convergedAt: state.steps };
    }
  }
  return { state, convergedAt: null };
}

export default function PrioritisedSweeping() {
  const [planningSteps, setPlanningSteps] = useState(5);
  const [running, setRunning] = useState(false);
  const [uniform, setUniform] = useState<Side>(freshSide);
  const [prioritised, setPrioritised] = useState<Side>(freshSide);
  const [steps, setSteps] = useState(0);

  // One generator per planner, seeded the same, so step n of each sees the same three draws.
  const uniformRng = useRef(seededRng(SEED));
  const prioritisedRng = useRef(seededRng(SEED));

  const config = useMemo(
    () => ({ ...DEFAULT_SWEEP_CONFIG, planningSteps }),
    [planningSteps]
  );

  const reset = useCallback(() => {
    setRunning(false);
    uniformRng.current = seededRng(SEED);
    prioritisedRng.current = seededRng(SEED);
    setUniform(freshSide());
    setPrioritised(freshSide());
    setSteps(0);
  }, []);

  const step = useCallback((batch = 1) => {
    setSteps(previous => Math.min(MAX_STEPS, previous + batch));

    /**
     * Each planner keeps its generator in a ref and advances it inside `advance`, which is the one
     * place either simulation moves. That does mean the updaters are not pure — but they are also
     * the only readers of their own generator, and the alternative, drawing 25 steps' worth of
     * numbers up front and threading them in, would have to know the queue's length in advance to
     * know how many the prioritised planner will consume.
     */
    setUniform(side => advance(side, 'uniform', batch, config, uniformRng.current));
    setPrioritised(side => advance(side, 'prioritised', batch, config, prioritisedRng.current));
  }, [config]);

  const bothDone = uniform.convergedAt !== null && prioritised.convergedAt !== null;

  // Stopped here rather than during render. Setting state while rendering is legal for the same
  // component and still the wrong shape for this: the loop is the thing that should stop.
  useRunLoop(running && !bothDone, 16, () => step(STEPS_PER_TICK));

  const uniformCanvas = useCanvas(
    useCallback(
      (ctx: CanvasRenderingContext2D, size: { width: number; height: number }) =>
        paintMaze(ctx, size, uniform, 'uniform sampling'),
      [uniform]
    )
  );
  const prioritisedCanvas = useCanvas(
    useCallback(
      (ctx: CanvasRenderingContext2D, size: { width: number; height: number }) =>
        paintMaze(ctx, size, prioritised, 'prioritised sweeping'),
      [prioritised]
    )
  );

  /** The queue as a strip of bars, tallest first — the shape of "work the biggest error first". */
  const queueCanvas = useCanvas(
    useCallback(
      (ctx: CanvasRenderingContext2D, size: { width: number; height: number }) => {
        ctx.clearRect(0, 0, size.width, size.height);
        const bars = prioritised.state.queue.snapshot().slice(0, 40);

        ctx.font = FONT_DATA(11);
        ctx.fillStyle = SECOND_INK;
        ctx.textAlign = 'left';
        ctx.fillText(
          bars.length === 0
            ? 'queue empty — nothing has changed enough to be worth revisiting'
            : `queue · ${prioritised.state.queue.size} pairs waiting, largest error first`,
          0,
          12
        );

        if (bars.length === 0) return;

        const top = 22;
        const height = size.height - top - 2;
        const width = size.width / bars.length;
        const peak = Math.max(...bars);

        for (const [i, priority] of bars.entries()) {
          const h = Math.max(1, (priority / peak) * height);
          ctx.fillStyle = withAlpha(ACCENT, 0.35 + 0.45 * (priority / peak));
          ctx.fillRect(i * width, top + height - h, Math.max(1, width - 1), h);
        }

        ctx.strokeStyle = RULE;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, top + height + 0.5);
        ctx.lineTo(size.width, top + height + 0.5);
        ctx.stroke();
      },
      [prioritised]
    )
  );

  const ratio =
    prioritised.state.backups > 0
      ? (uniform.state.backups / prioritised.state.backups).toFixed(1)
      : '—';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-4">
        <button
          onClick={() => setRunning(r => !r)}
          disabled={bothDone}
          className="px-4 py-2 rounded-xl t-label bg-accent text-ink cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {running ? '⏸ Pause' : '▶ Run'}
        </button>
        <button
          onClick={() => step(1)}
          disabled={running || bothDone}
          className="px-4 py-2 rounded-xl t-label panel-lab text-ink cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Step →
        </button>
        <button
          onClick={reset}
          className="px-4 py-2 rounded-xl t-label panel-lab text-ink cursor-pointer"
        >
          ↻ Reset
        </button>

        <label className="flex items-center gap-2 t-figure-note" htmlFor="sweep-n">
          planning steps n
        </label>
        <input
          id="sweep-n"
          type="range"
          min={0}
          max={20}
          value={planningSteps}
          onChange={e => {
            setPlanningSteps(Number(e.target.value));
            reset();
          }}
          className="w-32 accent-accent"
        />
        <span className="t-caption w-6">{planningSteps}</span>

        <span className="t-caption ml-auto">
          seed {SEED} · step {steps}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <canvas ref={uniformCanvas} className="w-full h-56" aria-label={`Uniform sampling on the Dyna maze after ${uniform.state.steps} steps, ${uniform.state.backups} backups`} />
        <canvas ref={prioritisedCanvas} className="w-full h-56" aria-label={`Prioritised sweeping on the same maze after ${prioritised.state.steps} steps, ${prioritised.state.backups} backups`} />
      </div>

      <canvas ref={queueCanvas} className="w-full h-20" aria-label={`Priority queue holding ${prioritised.state.queue.size} state-action pairs`} />

      <div className="figure-stats">
        <div className="figure-stat">
          <div className="t-readout">{uniform.state.backups.toLocaleString()}</div>
          <div className="t-figure-note">uniform backups</div>
        </div>
        <div className="figure-stat">
          <div className="t-readout text-accent-deep">
            {prioritised.state.backups.toLocaleString()}
          </div>
          <div className="t-figure-note">prioritised backups</div>
        </div>
        <div className="figure-stat">
          <div className="t-readout">{ratio}×</div>
          <div className="t-figure-note">fewer, so far</div>
        </div>
        <div className="figure-stat">
          <div className="t-readout">
            {prioritised.convergedAt === null ? '—' : prioritised.convergedAt.toLocaleString()}
          </div>
          <div className="t-figure-note">prioritised solved at step</div>
        </div>
        <div className="figure-stat">
          <div className="t-readout">
            {uniform.convergedAt === null ? '—' : uniform.convergedAt.toLocaleString()}
          </div>
          <div className="t-figure-note">uniform solved at step</div>
        </div>
      </div>

      <p className="t-body">
        <span className="text-ink">Both agents take the same real steps,</span> from the same seed, so
        the two mazes fill in together and the counters do not. Uniform sampling spends its
        planning budget on pairs drawn at random from everything it has ever seen; prioritised
        sweeping spends it only on pairs whose estimate has changed by more than{' '}
        <span className="font-mono text-ink">θ</span>, working the largest error first and queuing
        whatever led into it. Set <span className="font-mono text-ink">n</span> to zero and both
        collapse to plain Q-learning, which is the control worth trying.
      </p>

      <p className="t-figure-note">
        Prioritised sweeping is not more reliable — on this maze uniform sampling actually reaches
        the optimum on more seeds. What it is, is far cheaper per solved run, and far steadier about
        it.
      </p>
    </div>
  );
}

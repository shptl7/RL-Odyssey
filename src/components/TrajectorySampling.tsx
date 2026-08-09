import { useMemo, useState } from 'react';
import { makeRandomMdp, onPolicyCurve, uniformCurve } from '../rl/trajectory';
import { useCanvas } from '../hooks/useCanvas';
import {
  drawAxisTitles,
  drawBackground,
  drawHorizontalGrid,
  drawSeries,
  drawTitle,
  makePlot,
} from '../utils/chart';
import { ACCENT, FONT_DATA, INK, SECOND_INK } from '../utils/palette';

/**
 * Chapter 8.6, as a figure: the same budget of expected updates, distributed two ways.
 *
 * Uniform sweeps every state-action pair in turn, which is what dynamic programming does. On-policy
 * follows a trajectory from the start state and updates what it meets, which concentrates the effort
 * where the agent actually goes.
 *
 * Averaged over five random MDPs, because one random MDP is a draw rather than a result — on a
 * single MDP either distribution can come out ahead and the figure would be showing noise.
 *
 * The honest half of the result is on the chart too: the on-policy advantage is an early one, and
 * uniform sweeping overtakes it. A figure that stopped at the crossover would be an advert.
 */

const STATES = 1000;
const BUDGET = 20000;
const SAMPLES = 20;
const RUNS = 5;
const SEEDS = [100, 101, 102, 103, 104];
const BRANCHING = [1, 3, 10] as const;

/** Mean across the runs at each sample point. */
function meanCurve(curves: { value: number[] }[]): number[] {
  return curves[0].value.map(
    (_, i) => curves.reduce((sum, c) => sum + c.value[i], 0) / curves.length
  );
}

export default function TrajectorySampling() {
  const [branching, setBranching] = useState<number>(1);

  /**
   * Synchronous, and measured before deciding so: five MDPs, both distributions, 20,000 updates
   * each with an exact policy evaluation at every sample point comes to about 190ms. That is a
   * visible pause on a deliberate click and no reason for a loading state.
   */
  const { uniform, onPolicy } = useMemo(() => {
    const mdps = SEEDS.map(seed => makeRandomMdp(STATES, branching, seed));
    return {
      uniform: meanCurve(mdps.map(mdp => uniformCurve(mdp, BUDGET, SAMPLES))),
      onPolicy: meanCurve(
        mdps.map((mdp, i) => onPolicyCurve(mdp, BUDGET, SAMPLES, 0.1, SEEDS[i]))
      ),
    };
  }, [branching]);

  const canvasRef = useCanvas((ctx, size) => {
    ctx.clearRect(0, 0, size.width, size.height);

    const all = [...uniform, ...onPolicy];
    const plot = makePlot(
      size,
      { left: 52, right: 20, top: 34, bottom: 40 },
      Math.min(0, ...all),
      Math.max(...all) * 1.05
    );

    drawBackground(ctx, plot);
    drawHorizontalGrid(ctx, plot, 4, { format: v => v.toFixed(1) });
    drawTitle(ctx, `Start-state value under the greedy policy · b = ${branching}`);
    drawAxisTitles(ctx, size, `expected updates (to ${BUDGET.toLocaleString()})`, 'value of start');

    drawSeries(ctx, plot, uniform, { color: INK, width: 2 });
    drawSeries(ctx, plot, onPolicy, { color: ACCENT, width: 2 });

    // Named on the plot rather than in a legend below it: two series, and the labels can sit at the
    // right-hand end of the lines they belong to.
    ctx.font = FONT_DATA(10);
    ctx.textAlign = 'right';
    ctx.fillStyle = INK;
    ctx.fillText('uniform sweeps', plot.left + plot.width - 6, plot.y(uniform.at(-1)!) - 8);
    ctx.fillStyle = ACCENT;
    ctx.fillText('on-policy', plot.left + plot.width - 6, plot.y(onPolicy.at(-1)!) + 16);

    ctx.font = FONT_DATA(10);
    ctx.fillStyle = SECOND_INK;
    ctx.textAlign = 'left';
    ctx.fillText(`${RUNS} random MDPs · ${STATES} states`, plot.left, plot.top + plot.height + 16);
  });

  const early = onPolicy[0] - uniform[0];
  const late = uniform.at(-1)! - onPolicy.at(-1)!;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <span className="t-figure-note">branching factor b</span>
        {BRANCHING.map(b => (
          <button
            key={b}
            onClick={() => setBranching(b)}
            aria-pressed={branching === b}
            className={`px-3 py-1.5 rounded-lg t-label cursor-pointer ${
              branching === b ? 'bg-accent/20 text-accent-deep' : 'text-ink-soft hover:text-ink'
            }`}
          >
            {b}
          </button>
        ))}
      </div>

      <canvas
        ref={canvasRef}
        className="w-full h-72"
        aria-label={`Start-state value against expected updates at branching factor ${branching}, averaged over ${RUNS} random MDPs. On-policy leads early by ${early.toFixed(2)} and trails by ${late.toFixed(2)} at the end.`}
      />

      <div className="figure-stats">
        <div className="figure-stat">
          <div className="t-readout text-accent-deep">
            {early > 0 ? `+${early.toFixed(2)}` : early.toFixed(2)}
          </div>
          <div className="t-figure-note">on-policy lead at 1,000 updates</div>
        </div>
        <div className="figure-stat">
          <div className="t-readout">{late > 0 ? `+${late.toFixed(2)}` : late.toFixed(2)}</div>
          <div className="t-figure-note">uniform lead at {BUDGET.toLocaleString()}</div>
        </div>
        <div className="figure-stat">
          <div className="t-readout">{branching}</div>
          <div className="t-figure-note">successors per pair</div>
        </div>
        <div className="figure-stat">
          <div className="t-readout">{STATES.toLocaleString()}</div>
          <div className="t-figure-note">states, only some reachable early</div>
        </div>
      </div>

      <p className="t-body">
        <span className="text-ink">Both lines spend the same computation.</span> Uniform sweeping
        divides it evenly over every state–action pair, including the ones a trajectory from the
        start will not reach for a long time. On-policy sampling puts it where the agent goes — and
        with a tenth of transitions terminating, that means the start state and its neighbourhood get
        visited far out of proportion. Early on that focus is worth a great deal.
      </p>

      <p className="t-figure-note">
        Then it stops being worth it, and uniform overtakes. Raise b and the effect shrinks in both
        directions: with more successors per pair the trajectory spreads out, the on-policy
        distribution flattens towards uniform, and there is less left to concentrate.
      </p>
    </div>
  );
}

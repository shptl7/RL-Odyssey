import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ALPHAS,
  N_VALUES,
  addRuns,
  curvesOf,
  emptySweep,
  type SweepTotals,
} from '../rl/nstep';
import { useCanvas } from '../hooks/useCanvas';
import {
  drawAxisTitles,
  drawBackground,
  drawHorizontalGrid,
  drawSeries,
  drawTitle,
  makePlot,
  withClip,
} from '../utils/chart';
import { FONT_DATA, SECOND_INK, series, textInkFor } from '../utils/palette';

/**
 * Chapter 7, as a figure: how much of the return to use before bootstrapping.
 *
 * The chapter's claim is that one-step TD and Monte Carlo are the two ends of one dial and that the
 * interior beats both ends. This is that measurement, on the 19-state walk of Example 7.1 — the
 * problem chosen because its true values are known exactly, so the y axis is error against the
 * answer rather than against another estimate.
 *
 * Each n is judged at its own best step size, which is why the whole curve is drawn rather than one
 * number per n. Comparing n at a shared alpha would show only that different n want different
 * alphas, which is true and is not the point.
 *
 * The average accumulates while you watch. A hundred runs is a couple of seconds of arithmetic, and
 * doing it in one call would freeze the tab; filling it a run at a time also happens to show the
 * thing a static figure hides, which is how much of the early separation is noise.
 */

const TARGET_RUNS = 100;
const EPISODE_BUDGETS = [10, 50] as const;

export default function NStepReturns() {
  const [episodes, setEpisodes] = useState<number>(10);
  const [seed, setSeed] = useState(31);
  const [sweep, setSweep] = useState<SweepTotals>(() => emptySweep());
  const [hidden, setHidden] = useState<ReadonlySet<number>>(() => new Set());

  /**
   * One run per frame, until the target is reached.
   *
   * The loop is the effect's own dependency rather than a recursive callback: each committed run
   * changes `sweep.runs`, which re-runs this and schedules the next frame. That keeps the stopping
   * condition in one place and means an unmount cancels exactly one pending frame.
   *
   * The accumulator seeds each run from its own index rather than from a running generator, so the
   * result does not depend on how the runs happened to be batched — a figure that changed with the
   * browser's frame rate would be a figure of the browser.
   */
  useEffect(() => {
    if (sweep.runs >= TARGET_RUNS) return;
    const frame = requestAnimationFrame(() =>
      setSweep(current => addRuns(current, 1, episodes, seed))
    );
    return () => cancelAnimationFrame(frame);
  }, [episodes, seed, sweep.runs]);

  const restart = useCallback((nextEpisodes: number, nextSeed: number) => {
    setEpisodes(nextEpisodes);
    setSeed(nextSeed);
    setSweep(emptySweep());
  }, []);

  const curves = useMemo(() => curvesOf(sweep), [sweep]);
  const shown = curves.filter(curve => !hidden.has(curve.n));

  /**
   * The window the curves are drawn in, taken from the curves rather than fixed. A longer episode
   * budget lowers every error, and a range pinned to the ten-episode figure would push the
   * fifty-episode one off the top of the plot.
   */
  const [minY, maxY] = useMemo(() => {
    const values = shown.flatMap(curve => curve.errors).filter(Number.isFinite);
    if (values.length === 0) return [0.25, 0.55];
    // Snapped to a twentieth so the gridline labels are round numbers rather than wherever the
    // best run of the moment happened to land — the axis should not twitch as the average fills.
    const low = Math.floor((Math.min(...values) - 0.01) * 20) / 20;
    return [Math.max(0, low), Math.max(0, low) + 0.3];
  }, [shown]);

  const best = shown.reduce<(typeof curves)[number] | null>(
    (winner, curve) => (winner === null || curve.bestError < winner.bestError ? curve : winner),
    null
  );

  const canvasRef = useCanvas((ctx, size) => {
    ctx.clearRect(0, 0, size.width, size.height);

    const plot = makePlot(size, { left: 52, right: 20, top: 34, bottom: 40 }, minY, maxY);
    drawBackground(ctx, plot);
    drawHorizontalGrid(ctx, plot, 3, { format: v => v.toFixed(2) });
    drawTitle(ctx, `RMS error over the first ${episodes} episodes · ${sweep.runs} runs`);
    drawAxisTitles(ctx, size, 'step size α', 'RMS error against the true values');

    ctx.font = FONT_DATA(9);
    ctx.fillStyle = SECOND_INK;
    ctx.textAlign = 'center';
    for (let i = 0; i <= 4; i++) {
      const alpha = i / 4;
      ctx.fillText(
        alpha.toFixed(2),
        plot.left + alpha * plot.width,
        plot.top + plot.height + 16
      );
    }

    // Clipped, because a large n at a large step size leaves the top of the plot outright — which
    // is information, and is better said by a curve walking off the frame than by a y axis stretched
    // to accommodate one divergent corner.
    withClip(ctx, plot, () => {
      for (const curve of shown) {
        const stroke = series(N_VALUES.indexOf(curve.n));
        drawSeries(ctx, plot, curve.errors, {
          color: stroke.color,
          width: 2,
          dash: stroke.dash,
        });
      }
    });

    // Each curve's own minimum, marked. The comparison the chapter makes is between these points.
    for (const curve of shown) {
      const stroke = series(N_VALUES.indexOf(curve.n));
      const x = plot.left + curve.bestAlpha * plot.width;
      const y = plot.y(curve.bestError);
      if (y < plot.top || y > plot.top + plot.height) continue;
      ctx.fillStyle = stroke.color;
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  const toggle = (n: number) =>
    setHidden(current => {
      const next = new Set(current);
      if (next.has(n)) next.delete(n);
      else next.add(n);
      return next;
    });

  const filling = sweep.runs < TARGET_RUNS;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-4">
        <button
          onClick={() => restart(episodes, seed + 1)}
          className="px-4 py-2 rounded-xl t-label panel-lab text-ink cursor-pointer"
        >
          ↻ New runs
        </button>

        <span className="t-figure-note">episodes of experience</span>
        <div className="key-ruled">
          {EPISODE_BUDGETS.map(budget => (
            <button
              key={budget}
              onClick={() => restart(budget, seed)}
              aria-pressed={episodes === budget}
              className={`px-4 py-2 t-label cursor-pointer ${
                episodes === budget ? 'text-ink' : 'text-ink-soft hover:text-ink'
              }`}
            >
              {budget}
            </button>
          ))}
        </div>

        <span className="t-caption ml-auto" role="status">
          {filling ? `averaging — ${sweep.runs} of ${TARGET_RUNS} runs` : `${TARGET_RUNS} runs`}
        </span>
      </div>

      <canvas
        ref={canvasRef}
        className="w-full h-80"
        aria-label={
          best
            ? `RMS error against step size, one curve per n. Averaged over ${sweep.runs} runs of ${episodes} episodes, n = ${best.n} is best, reaching ${best.bestError.toFixed(3)} at a step size of ${best.bestAlpha.toFixed(2)}.`
            : 'RMS error against step size, still averaging.'
        }
      />

      {/* Keyed to the curves in each series' own stroke, the way the learning-curve figure is. */}
      <ul className="key-ruled list-none flex-wrap">
        {curves.map(curve => {
          const stroke = series(N_VALUES.indexOf(curve.n));
          const isHidden = hidden.has(curve.n);
          return (
            <li key={curve.n}>
              <button
                onClick={() => toggle(curve.n)}
                aria-pressed={!isHidden}
                className={`t-figure-note flex items-center gap-2 px-4 py-2 cursor-pointer transition-opacity ${
                  isHidden ? 'opacity-40' : ''
                }`}
                style={{ color: textInkFor(stroke.color) }}
              >
                <span
                  aria-hidden="true"
                  className="w-6 h-0 shrink-0"
                  style={{
                    borderTop: `2px ${stroke.dash.length > 0 ? 'dashed' : 'solid'} ${stroke.color}`,
                  }}
                />
                n = {curve.n}
              </button>
            </li>
          );
        })}
      </ul>

      <div className="figure-stats">
        <div className="figure-stat">
          <div className="t-readout text-accent-deep">{best ? best.n : '—'}</div>
          <div className="t-figure-note">steps before bootstrapping, at its best</div>
        </div>
        <div className="figure-stat">
          <div className="t-readout">{best ? best.bestAlpha.toFixed(2) : '—'}</div>
          <div className="t-figure-note">the step size it wants</div>
        </div>
        <div className="figure-stat">
          <div className="t-readout">{best ? best.bestError.toFixed(3) : '—'}</div>
          <div className="t-figure-note">RMS error it reaches</div>
        </div>
        <div className="figure-stat">
          <div className="t-readout">{ALPHAS.length}</div>
          <div className="t-figure-note">step sizes swept per curve</div>
        </div>
      </div>

      <p className="t-body">
        <span className="text-ink">The ends lose to the middle.</span> Each curve&rsquo;s own
        minimum is marked, and neither end holds the lowest one: one-step TD only does well at a
        large step size and still does not reach the accuracy two or four steps do, and the longest
        returns are worse again at every step size they were given. The marks also march leftward as
        n grows, which is the cost being paid for the middle: a longer return carries more of the
        episode&rsquo;s noise, so the same step size does more damage, and a method that needs a
        smaller α needs more episodes to use it.
      </p>

      <p className="t-figure-note">
        Nineteen states, a coin flip at each, and terminals paying −1 and +1. The true values are a
        straight line from −0.9 to +0.9 — checked against the Bellman equation in the suite rather
        than written down — so the error plotted here is error against the answer. The suite also
        checks that this method is exactly TD(0) at n = 1 and exactly constant-α Monte Carlo once n
        outruns the episode, against both written out independently.
      </p>
    </div>
  );
}

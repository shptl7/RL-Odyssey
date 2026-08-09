import { useMemo, useState } from 'react';
import { BRANCHING_FACTORS, analyticSampleError, sampleUpdateCurve } from '../rl/updates';
import { useCanvas } from '../hooks/useCanvas';
import {
  drawAxisTitles,
  drawBackground,
  drawHorizontalGrid,
  drawSeries,
  drawTitle,
  makePlot,
} from '../utils/chart';
import { ACCENT, ACCENT_DEEP, FONT_DATA, INK, SECOND_INK, series } from '../utils/palette';

/**
 * Chapter 8.5, as a figure: how much a unit of computation buys, spent two ways.
 *
 * The x axis is computation measured in expected updates, so x = 1 is the point at which one
 * expected update would have finished — exactly, and not before. That is why the expected update
 * appears as a single mark at (1, 0) rather than as a line: there is no partial expected update, and
 * a descending curve for it would be drawing something that does not happen.
 *
 * The sample-update curves are simulated, not evaluated. `updates.ts` also holds the closed form and
 * a test compares the two, so the dashed analytic line drawn over each curve is a claim the suite
 * checks rather than a decoration.
 */

const MAX_MULTIPLE = 4;
const TRIALS = 1200;

export default function ExpectedVsSample() {
  const [branching, setBranching] = useState<number>(100);
  const maxT = branching * MAX_MULTIPLE;

  /**
   * Computed synchronously. It looked like it wanted deferring — and then it was measured: the
   * work is trials x maxT draws, which at the largest setting is under a million and lands in a
   * few milliseconds. Deferring it would have added a loading state to something that never loads.
   */
  const curve = useMemo(
    () => sampleUpdateCurve(branching, maxT, TRIALS, 5),
    [branching, maxT]
  );

  const analytic = useMemo(
    () => Array.from({ length: maxT }, (_, i) => analyticSampleError(branching, i + 1)),
    [branching, maxT]
  );

  const canvasRef = useCanvas((ctx, size) => {
    ctx.clearRect(0, 0, size.width, size.height);

    const plot = makePlot(size, { left: 52, right: 20, top: 34, bottom: 40 }, 0, 1);
    drawBackground(ctx, plot);
    drawHorizontalGrid(ctx, plot, 4, { format: v => v.toFixed(2) });
    drawTitle(ctx, `RMS error against computation · b = ${branching}`);
    drawAxisTitles(ctx, size, 'computation, in expected updates', 'RMS error');

    // The x axis is in units of expected updates, so a tick every b sample updates.
    ctx.font = FONT_DATA(10);
    ctx.fillStyle = SECOND_INK;
    ctx.textAlign = 'center';
    for (let m = 0; m <= MAX_MULTIPLE; m++) {
      const x = plot.left + (m / MAX_MULTIPLE) * plot.width;
      ctx.fillText(String(m), x, plot.top + plot.height + 16);
    }

    drawSeries(ctx, plot, curve, { color: ACCENT, width: 2 });
    drawSeries(ctx, plot, analytic, { color: ACCENT_DEEP, width: 1, dash: [4, 4] });

    /**
     * The expected update: one mark, at one expected update's worth of computation, at zero error.
     * Drawn last so it sits above the curve it is being compared against.
     */
    const ex = plot.left + (1 / MAX_MULTIPLE) * plot.width;
    const ey = plot.y(0);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(ex, plot.top);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(ex, ey, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = FONT_DATA(10);
    ctx.textAlign = 'left';
    ctx.fillText('one expected update — exact, and only here', ex + 8, plot.top + 12);
  });

  const atCost = analyticSampleError(branching, branching);
  // A tenth of an expected update's budget, which is where the steepness of the curve shows.
  const atTenth = analyticSampleError(branching, Math.max(1, Math.round(branching / 10)));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <span className="t-figure-note">branching factor b</span>
        {BRANCHING_FACTORS.map((b, i) => (
          <button
            key={b}
            onClick={() => setBranching(b)}
            aria-pressed={branching === b}
            className={`px-3 py-1.5 rounded-lg t-label cursor-pointer ${
              branching === b ? 'bg-accent/20 text-accent-deep' : 'text-ink-soft hover:text-ink'
            }`}
            style={branching === b ? undefined : { color: series(i).color }}
          >
            {b}
          </button>
        ))}
        <span className="t-caption ml-auto">{TRIALS} trials</span>
      </div>

      <canvas
        ref={canvasRef}
        className="w-full h-72"
        aria-label={`RMS error against computation at branching factor ${branching}. After one expected update's worth of sampling the error is ${atCost.toFixed(3)}.`}
      />

      <div className="figure-stats">
        <div className="figure-stat">
          <div className="t-readout">{branching}</div>
          <div className="t-figure-note">successors per update</div>
        </div>
        <div className="figure-stat">
          <div className="t-readout text-accent-deep">{atCost.toFixed(3)}</div>
          <div className="t-figure-note">sample error at that cost</div>
        </div>
        <div className="figure-stat">
          <div className="t-readout">0</div>
          <div className="t-figure-note">expected update error</div>
        </div>
        <div className="figure-stat">
          <div className="t-readout">{atTenth.toFixed(3)}</div>
          <div className="t-figure-note">error at a tenth that cost</div>
        </div>
      </div>

      <p className="t-body">
        <span className="text-ink">One expected update costs about b sample updates,</span> and buys
        an exact answer for one state–action pair. Sampling that same pair is never exact — but look
        how fast it stops mattering: at a tenth of that budget the error is already{' '}
        <span className="font-mono text-ink">{atTenth.toFixed(3)}</span>, and at the full budget{' '}
        <span className="font-mono text-ink">{atCost.toFixed(3)}</span>. The exactness you are paying
        the last nine tenths for is exactness about successors whose own estimates are still wrong,
        and the computation buys more elsewhere. That is the whole of §8.5.
      </p>

      <p className="t-figure-note">
        The dashed line is <span className="font-mono">√((b−1)/bt)</span>, the closed form. The solid
        one is a simulation that was never told about it. They agree because the formula is true, and
        a test in <span className="font-mono">updates.test.ts</span> fails if they stop agreeing.
      </p>
    </div>
  );
}

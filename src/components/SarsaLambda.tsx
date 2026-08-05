import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { runSarsaLambda } from '../rl/traces';
import { DEFAULT_CONFIG, OPTIMAL_RETURN, runAveraged } from '../rl/tabular';
import { useCanvas } from '../hooks/useCanvas';
import {
  drawAxisTitles,
  drawBackground,
  drawHorizontalGrid,
  drawReferenceLine,
  drawSeries,
  drawTitle,
  drawXTicks,
  makePlot,
  quantileRange,
  runningAverage,
  withClip,
} from '../utils/chart';

const SMOOTHING = 10;
/**
 * Independent seeds averaged per lambda, the same idea as AlgorithmComparison's RUNS. Measured
 * (vitest, this machine): one seed for all three curves at alpha = 0.1 took ~95-100ms; five
 * seeds each (what CHART_RUNS uses below) took ~400ms total. That is long enough to visibly
 * freeze the module dialog if it ran synchronously on mount or on every slider tick, so — same
 * fix as DynaMaze.tsx used for its Figure 8.2 chart — computation only happens from the explicit
 * button press below, deferred one tick so "Computing…" actually paints before the main thread
 * blocks.
 */
const CHART_RUNS = 5;

/**
 * `DEFAULT_CONFIG.alpha` (0.5) is tuned for the one-step methods in AlgorithmComparison.tsx.
 * SARSA(lambda)'s accumulating traces amplify it badly: measured at alpha = 0.5, lambda = 0.9,
 * 11 of 20 seeds settle between -21.6 and -274.4, with individual episodes as low as -12583. The
 * mechanism is ordinary trace amplification — falling off the cliff teleports the agent back to
 * the start rather than ending the episode, so a poor early policy revisits the same
 * state-action pairs over and over, building trace mass that a later large TD error multiplies.
 * At alpha = 0.1, 0 of 30 seeds misbehave and settled means cluster between -19 and -34. This lab
 * therefore defaults to 0.1 rather than inheriting DEFAULT_CONFIG.alpha. The slider still reaches
 * higher values on purpose: watching lambda = 0.9 destabilize there is what motivates replacing
 * traces later in the chapter.
 */
const STABLE_ALPHA = 0.1;

const LAMBDAS = [
  { lambda: 0, color: '#fb7185', label: 'λ = 0 (one-step SARSA)' },
  { lambda: 0.5, color: '#fbbf24', label: 'λ = 0.5' },
  { lambda: 0.9, color: '#34d399', label: 'λ = 0.9' },
] as const;

interface Curve {
  lambda: number;
  color: string;
  label: string;
  curve: number[];
}

export default function SarsaLambda() {
  const [alpha, setAlpha] = useState(STABLE_ALPHA);

  // Computed only by computeCurves, below — never during render or on a slider tick.
  const [curves, setCurves] = useState<Curve[] | null>(null);
  const [curvesAlpha, setCurvesAlpha] = useState<number | null>(null);
  const [isComputing, setIsComputing] = useState(false);
  const computeTimeoutRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (computeTimeoutRef.current !== null) window.clearTimeout(computeTimeoutRef.current);
    },
    []
  );

  const computeCurves = useCallback(() => {
    setIsComputing(true);
    if (computeTimeoutRef.current !== null) window.clearTimeout(computeTimeoutRef.current);
    // Deferred one tick: without this, "Computing…" and the block below would commit to the DOM
    // in the same paint, and the browser would never actually show the pending state.
    computeTimeoutRef.current = window.setTimeout(() => {
      const next = LAMBDAS.map(l => {
        const result = runAveraged(
          cfg => runSarsaLambda({ ...cfg, lambda: l.lambda }),
          { ...DEFAULT_CONFIG, alpha },
          CHART_RUNS
        );
        return { ...l, curve: runningAverage(result.returns, SMOOTHING) };
      });
      setCurves(next);
      setCurvesAlpha(alpha);
      setIsComputing(false);
      computeTimeoutRef.current = null;
    }, 0);
  }, [alpha]);

  // True once the slider has moved past whatever alpha the shown curves were computed at.
  const curvesStale = curves !== null && curvesAlpha !== null && curvesAlpha !== alpha;

  const PADDING = { top: 40, right: 20, bottom: 40, left: 52 };

  const range = useMemo(() => {
    if (!curves) return null;
    const r = quantileRange(curves.flatMap(c => c.curve));
    // Keep the optimal line in frame so "how close to optimal" stays readable.
    return { ...r, maxY: Math.max(r.maxY, OPTIMAL_RETURN) };
  }, [curves]);

  const canvasRef = useCanvas((ctx, size) => {
    drawBackground(ctx, size);

    if (!curves || !range) {
      ctx.font = '12px Inter, sans-serif';
      ctx.fillStyle = '#64748b';
      ctx.textAlign = 'center';
      ctx.fillText(
        isComputing ? 'Computing learning curves…' : 'Press "Compute learning curves" below',
        size.width / 2,
        size.height / 2
      );
      return;
    }

    const plot = makePlot(size, PADDING, range.minY, range.maxY);

    drawHorizontalGrid(ctx, plot, 4);
    drawXTicks(ctx, plot, DEFAULT_CONFIG.episodes);
    drawAxisTitles(ctx, size, 'Episode', 'Return per episode');
    drawReferenceLine(ctx, plot, OPTIMAL_RETURN, { label: `optimal ${OPTIMAL_RETURN}` });

    withClip(ctx, plot, () => {
      for (const c of curves) drawSeries(ctx, plot, c.curve, { color: c.color });
    });

    if (range.clipped) {
      ctx.font = '9px Inter, sans-serif';
      ctx.fillStyle = '#64748b';
      ctx.textAlign = 'left';
      ctx.fillText('↓ first episodes run off-scale', plot.left + 4, plot.top + plot.height - 6);
    }

    drawTitle(
      ctx,
      `Cliff Walking — mean of ${CHART_RUNS} runs, ${SMOOTHING}-episode moving average`,
      PADDING.left,
      25
    );
  });

  const chartAriaLabel = !curves
    ? isComputing
      ? 'Learning curve chart is computing.'
      : 'Learning curve chart has not been computed yet. Use the compute button below the chart.'
    : `SARSA lambda return per episode on cliff walking, mean of ${CHART_RUNS} runs, at alpha ${curvesAlpha!.toFixed(2)}. ${curves
        .map(c => `${c.label} final smoothed return ${c.curve[c.curve.length - 1].toFixed(1)}`)
        .join('; ')}. Optimal is ${OPTIMAL_RETURN}.`;

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex items-center gap-4 flex-wrap">
        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-500 font-mono" htmlFor="sarsa-lambda-alpha">α</label>
          <input
            id="sarsa-lambda-alpha"
            type="range"
            min="0.1"
            max="1"
            step="0.1"
            value={alpha}
            onChange={e => setAlpha(parseFloat(e.target.value))}
            className="w-24 accent-cyan-400"
          />
          <span className="text-xs font-mono text-accent-cyan w-8">{alpha.toFixed(1)}</span>
        </div>

        <button
          onClick={computeCurves}
          disabled={isComputing}
          className="px-4 py-2 rounded-xl text-sm font-medium glass-card text-slate-300 hover:text-white transition-colors disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          {isComputing
            ? 'Computing…'
            : curves
              ? '↻ Recompute learning curves'
              : '▶ Compute learning curves'}
        </button>

        <span className="text-xs text-slate-500 font-mono">
          λ = 0, 0.5, 0.9 · {DEFAULT_CONFIG.episodes} episodes · mean of {CHART_RUNS} runs
        </span>

        {curvesStale && (
          <span className="text-xs text-accent-amber">
            Shown curves used α = {curvesAlpha!.toFixed(1)} — recompute to reflect the slider.
          </span>
        )}
      </div>

      {/* Legend. Plain text, not toggles: the three fixed curves are the whole comparison. */}
      <div className="flex flex-wrap gap-4">
        {LAMBDAS.map(l => (
          <div key={l.lambda} className="flex items-center gap-2 text-xs" style={{ color: l.color }}>
            <span className="w-2 h-2 rounded-full" aria-hidden="true" style={{ backgroundColor: l.color }} />
            {l.label}
          </div>
        ))}
      </div>

      {/* Chart */}
      <canvas ref={canvasRef} className="w-full h-72 rounded-xl" role="img" aria-label={chartAriaLabel} />

      <p className="text-xs text-slate-500">
        Longer traces propagate credit from the goal back along the path faster, so λ = 0.9&apos;s
        curve should climb toward the optimal line sooner than λ = 0&apos;s — the same one-step
        SARSA baseline from Chapter 6&ndash;7, though run here at α = 0.1 rather than that
        lab&apos;s α = 0.5, so it settles lower here than it does there. The lower default is
        deliberate: with accumulating traces, the α = 0.5 that one-step methods elsewhere default
        to is measured unstable here, so do not expect every setting on the slider to produce a
        clean curve.
      </p>

      <div className="glass-card rounded-xl p-4 text-sm">
        <div className="flex items-start gap-3">
          <span className="text-lg" aria-hidden="true">💡</span>
          <div className="text-slate-400">
            <strong className="text-white">What to look for:</strong> at the default α, all three
            curves should settle into a stable band below the optimal line, with λ = 0.9 rising
            fastest and λ = 0 slowest — it only credits the single state-action pair one step
            back, while the others spread each error across everything visited recently. Raise α
            toward the slider&apos;s maximum and watch λ = 0.9 destabilize first: it carries the
            most trace mass, so it has the most to amplify when a cliff fall produces a large
            error.
          </div>
        </div>
      </div>
    </div>
  );
}

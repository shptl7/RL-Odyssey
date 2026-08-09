import { useCallback, useMemo, useState } from 'react';
import {
  ALPHA,
  BETA,
  DEFAULT_TRIAD_CONFIG,
  GAMMA,
  NUM_WEIGHTS,
  runBaird,
  type FeatureMode,
  type Method,
  type TriadConfig,
} from '../rl/baird';
import { useCanvas } from '../hooks/useCanvas';
import { useDeferredCompute } from '../hooks/useDeferredCompute';
import { drawAxisTitles, drawBackground, drawHorizontalGrid, drawSeries, drawTitle, drawXTicks, makePlot, withClip } from '../utils/chart';
import { FONT_BODY, SECOND_INK, series } from '../utils/palette';

/**
 * Baird's counterexample — Sutton & Barto ch. 11, Figure 11.2. Three independent legs, each
 * necessary for the divergence: aliased features, bootstrapping, and off-policy behaviour. Turn
 * any one off and the weights stay bounded even though the other two are untouched.
 */
const STEPS = 5000;
const SEED = 1;

/**
 * Measured (vitest, this machine): `runBaird(DEFAULT_TRIAD_CONFIG, 5000, seed)` over 10 seeds
 * took 8.2ms on the first call (JIT warmup) and 1.9-4.6ms on every call after, mean 3.1ms. That
 * is far cheaper than the SARSA(λ) lab's 5-seed, 400ms chart, so the "Computing…" state below
 * will likely flash rather than linger — but the deferral stays regardless, same reasoning as
 * that lab: a slower machine, or a future higher step count, should not freeze the main thread.
 */
const COMPUTE_DEFER_MS = 0;

/**
 * One stroke per weight. Separation matters more here than on any other chart in this project,
 * because all eight series are on screen simultaneously and the whole lesson is watching w6 and w7
 * come apart from the rest.
 *
 * These used to be eight hues, chosen against adjacent-CVD ΔE and dark-surface contrast. The paper
 * palette has four colours to spend, not eight, so a straight hue-for-hue substitution collapsed
 * them — w2 and w5 came out identical, which is precisely the failure the old comment's validation
 * was guarding against. `series(i)` restores eight distinct strokes by pairing those four values
 * with a dash pattern, so the separating channel is stroke rather than hue.
 */
const WEIGHT_STROKES = Array.from({ length: 8 }, (_, i) => series(i));

interface Result {
  history: number[][];
  maxAbsWeight: number;
  updates: number;
}

/** log10(1 + |w|): representable at w = 0 (unlike log10(|w|), which is -Infinity there) and at
 * negative w (unlike a plain log), and it is what the axis title below says it is. */
function logAbsWeight(w: number): number {
  return Math.log10(1 + Math.abs(w));
}

/** Inverse of logAbsWeight, for gridline labels — converts a log-space tick back to the weight
 * magnitude it represents. */
function formatLogTick(v: number): string {
  const magnitude = Math.pow(10, v) - 1;
  return magnitude < 1 ? magnitude.toFixed(1) : magnitude.toExponential(0);
}

/**
 * A fixed ceiling, not the divergent run's own peak: the axis must stay put across all four
 * configurations, or a control that stays bounded just shrinks the axis around itself and every
 * curve looks the same height regardless of what actually happened. 1e7 is chosen for SEED = 1,
 * the seed this lab actually runs (5000 steps tops out around 6.6e6) — it is not a ceiling for
 * every seed. Seed 4, for instance, peaks around 1.047e7, above it. Anything that clears it is
 * clamped in the series below rather than widening the axis again, so making the seed
 * configurable later would need this ceiling revisited, not just carried over.
 */
const MAX_LOG_Y = logAbsWeight(1e7);

const METHOD_LABEL: Record<Method, string> = {
  'semi-gradient': 'semi-gradient TD',
  tdc: 'TDC',
  emphatic: 'emphatic TD',
};

function describeConfig(
  featureMode: FeatureMode,
  bootstrap: boolean,
  offPolicy: boolean,
  method: Method
): string {
  return (
    `${METHOD_LABEL[method]}, ` +
    `${featureMode === 'aliased' ? 'aliased' : 'tabular'} features, ` +
    `bootstrapping ${bootstrap ? 'on (γ = 0.99)' : 'off (γ = 0)'}, ` +
    `${offPolicy ? 'off-policy' : 'on-policy'} behaviour`
  );
}

export default function BairdCounterexample() {
  const [featureMode, setFeatureMode] = useState<FeatureMode>(DEFAULT_TRIAD_CONFIG.featureMode);
  const [bootstrap, setBootstrap] = useState(DEFAULT_TRIAD_CONFIG.gamma > 0);
  const [offPolicy, setOffPolicy] = useState(DEFAULT_TRIAD_CONFIG.offPolicy);
  const [method, setMethod] = useState<Method>(DEFAULT_TRIAD_CONFIG.method);

  const config: TriadConfig = useMemo(
    () => ({ featureMode, gamma: bootstrap ? GAMMA : 0, offPolicy, alpha: ALPHA, method }),
    [featureMode, bootstrap, offPolicy, method]
  );

  // Computed only by compute, below — never during render or on a toggle click, so a run over
  // 5000 steps never blocks the click that changed a toggle. Deferred (see useDeferredCompute) so
  // "Computing…" actually paints before the main thread blocks. runBaird is deterministic given
  // (config, steps, seed) — no Math.random() reaches this updater.
  const computeResult = useCallback((cfg: TriadConfig): Result => {
    const { history, maxAbsWeight, updates } = runBaird(cfg, STEPS, SEED);
    return { history, maxAbsWeight, updates };
  }, []);

  // True once a toggle has moved past whatever config the shown chart was computed with.
  const configStale = useCallback(
    (resultConfig: TriadConfig, current: TriadConfig) =>
      resultConfig.featureMode !== current.featureMode ||
      resultConfig.gamma !== current.gamma ||
      resultConfig.offPolicy !== current.offPolicy ||
      resultConfig.method !== current.method,
    []
  );

  const {
    result,
    resultConfig,
    isComputing,
    compute,
    stale,
  } = useDeferredCompute<TriadConfig, Result>(config, computeResult, configStale, COMPUTE_DEFER_MS);

  const PADDING = { top: 40, right: 20, bottom: 40, left: 52 };

  // Per-weight series, each already transformed to log10(1 + |w|) and clamped to the fixed axis
  // ceiling — the chart never plots a raw weight, so a linear axis is never accidentally
  // reintroduced downstream, and a run that ever cleared MAX_LOG_Y would flatten at the top of the
  // plot instead of forcing the axis to widen around it.
  const logSeries = useMemo(() => {
    if (!result) return null;
    const perWeight: number[][] = Array.from({ length: NUM_WEIGHTS }, () => []);
    for (const step of result.history) {
      for (let i = 0; i < NUM_WEIGHTS; i++) perWeight[i].push(Math.min(MAX_LOG_Y, logAbsWeight(step[i])));
    }
    return perWeight;
  }, [result]);

  const canvasRef = useCanvas((ctx, size) => {
    drawBackground(ctx, size);

    if (!logSeries || !result) {
      ctx.font = FONT_BODY(12);
      ctx.fillStyle = SECOND_INK;
      ctx.textAlign = 'center';
      ctx.fillText(
        isComputing ? 'Computing…' : 'Press "Run Baird’s counterexample" below',
        size.width / 2,
        size.height / 2
      );
      return;
    }

    const plot = makePlot(size, PADDING, 0, MAX_LOG_Y);

    drawHorizontalGrid(ctx, plot, 4, { format: formatLogTick });
    drawXTicks(ctx, plot, STEPS);
    drawAxisTitles(ctx, size, 'Step', 'log₁₀(1 + |weight|) — log scale of absolute weight');

    // Clipped: a clamped sample sits exactly on plot.top, and drawSeries strokes at width 1.5
    // centred on that point, so half the stroke would otherwise spill into the padding above.
    withClip(ctx, plot, () => {
      for (let i = 0; i < NUM_WEIGHTS; i++) {
        drawSeries(ctx, plot, logSeries[i], {
          color: WEIGHT_STROKES[i].color,
          dash: WEIGHT_STROKES[i].dash,
          width: 1.5,
        });
      }
    });

    drawTitle(ctx, `Baird's counterexample — ${STEPS} steps, seed ${SEED}`, PADDING.left, 25);
  });

  const chartAriaLabel = !result
    ? isComputing
      ? 'Weight trajectory chart is computing.'
      : `Weight trajectory chart has not been computed yet, currently set to ${describeConfig(featureMode, bootstrap, offPolicy, method)}. Use the run button below the chart.`
    : `Weight trajectories for Baird's counterexample over ${STEPS} steps, log scale of absolute weight, currently set to ${describeConfig(featureMode, bootstrap, offPolicy, method)}. Maximum absolute weight reached: ${result.maxAbsWeight.toExponential(2)}.`;

  const toggleButtonClass = (active: boolean) =>
    `px-3 py-1.5 t-figure-note font-medium transition-colors cursor-pointer ${
      active ? 'bg-accent/20 text-accent-deep' : 'text-ink-soft hover:text-ink'
    }`;

  return (
    <div className="space-y-6">
      {/* Controls: one toggle group per leg of the triad. All three default on, so the lab opens
          on the divergence. */}
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="t-figure-note text-ink-soft font-mono w-32 shrink-0">Features</span>
          <div
            role="group"
            aria-label="Feature representation"
            className="key-ruled"
          >
            <button
              onClick={() => setFeatureMode('aliased')}
              aria-pressed={featureMode === 'aliased'}
              className={toggleButtonClass(featureMode === 'aliased')}
            >
              Aliased
            </button>
            <button
              onClick={() => setFeatureMode('tabular')}
              aria-pressed={featureMode === 'tabular'}
              className={toggleButtonClass(featureMode === 'tabular')}
            >
              Tabular
            </button>
          </div>
        </div>

        <div className="flex items-start gap-3 flex-wrap">
          <span className="t-figure-note text-ink-soft font-mono w-32 shrink-0 pt-1.5">Bootstrapping</span>
          <div className="flex flex-col gap-1.5 max-w-xl">
            <div
              role="group"
              aria-label="Bootstrapping"
              className="key-ruled w-fit"
            >
              <button
                onClick={() => setBootstrap(true)}
                aria-pressed={bootstrap}
                className={toggleButtonClass(bootstrap)}
              >
                On (γ = 0.99)
              </button>
              <button
                onClick={() => setBootstrap(false)}
                aria-pressed={!bootstrap}
                className={toggleButtonClass(!bootstrap)}
              >
                Off (γ = 0)
              </button>
            </div>
            <p className="t-caption text-ink-soft">
              &gamma; = 0 makes the agent myopic — which changes the problem in general —
              but not on this one: every reward here is zero, so the correct value function is
              zero whichever &gamma; you pick. This toggle removes bootstrapping without changing
              what the right answer is. The general way to remove bootstrapping without going
              myopic is a complete return — Monte Carlo or a long n-step — but neither is
              available here: this task never terminates, so there is no episode to take a return
              over, and an n-step return is inert off-policy anyway, since the importance ratio
              zeroes out every dashed action it would need to survive.
            </p>
          </div>
        </div>

        {/**
         * The fourth control, and the only one that does not remove a leg. Chapter 11's second half
         * is about keeping all three and changing what is done with the error instead, so this sits
         * with the other three rather than apart from them — the toggles above stay exactly where
         * they are while it is switched.
         */}
        <div className="flex items-start gap-3 flex-wrap">
          <span className="t-figure-note text-ink-soft font-mono w-32 shrink-0 pt-1.5">
            Update rule
          </span>
          <div className="flex flex-col gap-1.5 max-w-xl">
            <div role="group" aria-label="Update rule" className="key-ruled w-fit">
              <button
                onClick={() => setMethod('semi-gradient')}
                aria-pressed={method === 'semi-gradient'}
                className={toggleButtonClass(method === 'semi-gradient')}
              >
                Semi-gradient
              </button>
              <button
                onClick={() => setMethod('tdc')}
                aria-pressed={method === 'tdc'}
                className={toggleButtonClass(method === 'tdc')}
              >
                TDC (β = {BETA})
              </button>
            </div>
            <p className="t-caption text-ink-soft">
              TDC adds back the term the semi-gradient rule drops, estimated by a second weight
              vector rather than computed — the exact term needs an expectation over the next state
              that one sample cannot supply. It keeps every leg of the triad and stays bounded
              anyway. It does not reach the answer quickly: on this problem it descends the
              projected error slowly enough that the values are still near 1.9 after five thousand
              steps, and only approach zero after millions.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <span className="t-figure-note text-ink-soft font-mono w-32 shrink-0">Behaviour</span>
          <div
            role="group"
            aria-label="Behaviour policy"
            className="key-ruled"
          >
            <button
              onClick={() => setOffPolicy(true)}
              aria-pressed={offPolicy}
              className={toggleButtonClass(offPolicy)}
            >
              Off-policy
            </button>
            <button
              onClick={() => setOffPolicy(false)}
              aria-pressed={!offPolicy}
              className={toggleButtonClass(!offPolicy)}
            >
              On-policy
            </button>
          </div>
        </div>

        <div className="flex items-center gap-4 flex-wrap">
          <button
            onClick={compute}
            disabled={isComputing}
            className="px-4 py-2 rounded-xl t-label panel-lab text-ink hover:text-ink transition-colors disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            {isComputing ? 'Computing…' : result ? '↻ Recompute' : "▶ Run Baird's counterexample"}
          </button>

          <span className="t-figure-note text-ink-soft font-mono">
            {STEPS} steps · seed {SEED}
          </span>

          {stale && (
            <span className="t-figure-note text-accent-deep">
              Shown chart used {describeConfig(resultConfig!.featureMode, resultConfig!.gamma > 0, resultConfig!.offPolicy, resultConfig!.method)}
              {' '}— recompute to reflect the toggles above.
            </span>
          )}
        </div>
      </div>

      {/* Legend. Eight fixed series, not a toggleable comparison, so plain text rather than
          interactive controls. The swatch has to be a line segment rather than a dot, because half
          of these series are distinguished by their dash pattern and a dot cannot show one. */}
      <div className="flex flex-wrap gap-4">
        {WEIGHT_STROKES.map((stroke, i) => (
          <div key={i} className="flex items-center gap-2 t-caption">
            <svg width="18" height="6" aria-hidden="true" className="shrink-0 overflow-visible">
              <line
                x1="0"
                y1="3"
                x2="18"
                y2="3"
                stroke={stroke.color}
                strokeWidth="1.5"
                strokeDasharray={stroke.dash.length > 0 ? stroke.dash.join(' ') : undefined}
              />
            </svg>
            w{i}
          </div>
        ))}
      </div>

      {/* Chart */}
      <p className="t-figure-note text-ink-soft">
        The vertical axis is held fixed across every setting of the controls above, so a bounded run
        shows it by staying low — not by the axis shrinking to fit around it.
      </p>
      <canvas ref={canvasRef} className="w-full h-72 rounded-xl" role="img" aria-label={chartAriaLabel} />

      {/* Reported in text, not only drawn — the number a screen-reader user gets. */}
      <div className="t-label font-mono text-ink">
        Maximum |weight| reached: {result ? result.maxAbsWeight.toExponential(2) : '—'}
      </div>

      <p className="t-figure-note text-ink-soft">
        The true value function is zero everywhere here, and w&nbsp;=&nbsp;0 expresses it exactly
        — nothing about this problem is too hard for the approximator to represent. Remove any
        single leg of the triad and no weight ever climbs above 10 in magnitude — w6&rsquo;s own
        starting value; leave all three set and they leave for six orders of magnitude instead.
        Switching the update rule to TDC keeps all three legs and stays under that same 10.
      </p>

      <div className="note-ruled t-label">
        <div className="flex items-start gap-3">
                    <div className="text-ink-soft">
            <strong className="text-ink">What to look for:</strong> w7 — the weight every
            state's feature vector shares — overtakes the rest by about step 100 and reaches
            roughly 6.6e6 by step 5000: it is present in every state's update, so every update
            nudges it, and no single state's update can pull it back. w6 tells the opposite story:
            it starts as the largest weight, since its initial value is 10, but that head start
            evaporates — it drifts down, crosses zero, and finishes almost two orders of magnitude
            smaller in absolute value than every other weight, the visibly lowest line on the log
            axis. Remove any one leg and every curve, including w7, settles near the bottom
            of the chart instead: tabular features remove the aliasing that lets every update
            touch the shared weight; on-policy behaviour removes the mismatch between the data the
            update trusts and the policy actually followed; and &gamma;&nbsp;=&nbsp;0 removes the
            bootstrapped target that off-policy semi-gradient TD extrapolates from. TDC is the
            interesting one, because it removes nothing: the same aliased features, the same
            bootstrapped target, the same behaviour policy, and w7 goes flat rather than up.
          </div>
        </div>
      </div>

      <div className="note-ruled t-label">
        <div className="flex items-start gap-3">
          <div className="text-ink-soft">
            <strong className="text-ink">Bounded is not the same as solved:</strong> under TDC the
            values settle near 1.9 and stay there for the length of this run. That is not the
            answer — the answer is zero — and it is not a bug either. TDC descends the projected
            error, and on this problem that descent is slow enough that the values only approach
            zero after millions of updates rather than thousands. What five thousand steps shows is
            the claim the method actually makes, which is that the weights do not leave.
          </div>
        </div>
      </div>
    </div>
  );
}

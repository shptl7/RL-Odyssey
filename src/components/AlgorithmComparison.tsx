import { useMemo, useState } from 'react';
import { ALGORITHMS, DEFAULT_CONFIG, OPTIMAL_RETURN, runAveraged } from '../rl/tabular';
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
import { ACCENT, ACCENT_DEEP, FONT_BODY, HEAT, INK, SECOND_INK, PAPER_SUNK, withAlpha, textInkFor } from '../utils/palette';

const RUNS = 10;
const SMOOTHING = 10;

const DETAILS: Record<string, { description: string; pros: string[]; cons: string[] }> = {
  'Q-Learning': {
    description: 'Off-policy TD control that learns the optimal Q-function directly',
    pros: ['Off-policy: can use any behavior policy', 'Converges to optimal Q*', 'Simple to implement'],
    cons: ['Can diverge with function approximation', 'Overestimates values (maximization bias)'],
  },
  SARSA: {
    description: 'On-policy TD control that follows and improves the current policy',
    pros: ['On-policy: safer exploration', 'Better online return while exploring', 'Good for risky environments'],
    cons: ['Converges to ε-optimal (not truly optimal)', 'Sensitive to the exploration schedule'],
  },
  'Expected SARSA': {
    description: 'Uses the expectation over π(·|s′) instead of a single sampled action',
    pros: ['Lower variance than SARSA', 'Can be on- or off-policy', 'Smoother learning curves'],
    cons: ['Requires computing the expectation', 'More computation per step'],
  },
  'Double Q-Learning': {
    description: 'Uses two Q-tables so the maximising and evaluating estimates are independent',
    pros: ['Removes maximization bias', 'More accurate value estimates', 'Better online return than Q-Learning'],
    cons: ['Double the memory', 'Slightly slower early learning'],
  },
};

const COLORS: Record<string, string> = {
  'Q-Learning': ACCENT,
  SARSA: HEAT[3],
  'Expected SARSA': ACCENT_DEEP,
  'Double Q-Learning': INK,
};

const mean = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Which point the pointer or keyboard is inspecting. */
interface Cursor {
  name: string;
  episode: number;
}

export default function AlgorithmComparison() {
  const [alpha, setAlpha] = useState(DEFAULT_CONFIG.alpha);
  const [epsilon, setEpsilon] = useState(DEFAULT_CONFIG.epsilon);
  const [metric, setMetric] = useState<'return' | 'steps'>('return');
  const [selected, setSelected] = useState<Set<string>>(new Set(ALGORITHMS.map(a => a.name)));
  const [cursor, setCursor] = useState<Cursor | null>(null);
  const [seedBump, setSeedBump] = useState(0);

  // Real training runs. ~80 ms for all four algorithms averaged over 10 seeds, so this is
  // cheap enough to redo synchronously whenever a hyperparameter changes.
  const results = useMemo(() => {
    void seedBump;
    return ALGORITHMS.map(algo => {
      const result = runAveraged(algo.run, { ...DEFAULT_CONFIG, alpha, epsilon }, RUNS);
      return {
        name: algo.name,
        policy: algo.policy,
        color: COLORS[algo.name],
        returns: result.returns,
        steps: result.steps,
      };
    });
  }, [alpha, epsilon, seedBump]);

  const series = useMemo(
    () =>
      results.map(r => ({
        ...r,
        curve: runningAverage(metric === 'return' ? r.returns : r.steps, SMOOTHING),
        raw: metric === 'return' ? r.returns : r.steps,
      })),
    [results, metric]
  );

  const visible = useMemo(() => series.filter(s => selected.has(s.name)), [series, selected]);

  const PADDING = { top: 40, right: 20, bottom: 40, left: 52 };

  const range = useMemo(() => {
    const r = quantileRange(visible.flatMap(s => s.curve));
    // Keep the optimal line in frame so "how close to optimal" stays readable.
    return metric === 'return' ? { ...r, maxY: Math.max(r.maxY, OPTIMAL_RETURN) } : r;
  }, [visible, metric]);

  const canvasRef = useCanvas((ctx, size) => {
    drawBackground(ctx, size);

    if (visible.length === 0) {
      ctx.font = FONT_BODY(11);
      ctx.fillStyle = SECOND_INK;
      ctx.textAlign = 'center';
      ctx.fillText('Select at least one algorithm', size.width / 2, size.height / 2);
      return;
    }

    const plot = makePlot(size, PADDING, range.minY, range.maxY);

    drawHorizontalGrid(ctx, plot, 4);
    drawXTicks(ctx, plot, DEFAULT_CONFIG.episodes);
    drawAxisTitles(
      ctx,
      size,
      'Episode',
      metric === 'return' ? 'Return per episode' : 'Steps per episode'
    );

    if (metric === 'return') {
      drawReferenceLine(ctx, plot, OPTIMAL_RETURN, { label: `optimal ${OPTIMAL_RETURN}` });
    }

    withClip(ctx, plot, () => {
      for (const s of visible) drawSeries(ctx, plot, s.curve, { color: s.color });
    });

    if (range.clipped) {
      ctx.font = FONT_BODY(9);
      ctx.fillStyle = SECOND_INK;
      ctx.textAlign = 'left';
      ctx.fillText('↓ first episodes run off-scale', plot.left + 4, plot.top + plot.height - 6);
    }

    // Cursor marker + readout
    if (cursor) {
      const s = visible.find(v => v.name === cursor.name);
      if (s) {
        const value = s.curve[cursor.episode];
        const x = plot.x(cursor.episode, s.curve.length);
        const y = plot.y(value);

        ctx.beginPath();
        ctx.moveTo(x, plot.top);
        ctx.lineTo(x, plot.top + plot.height);
        ctx.strokeStyle = withAlpha(INK, 0.13);
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.fillStyle = s.color;
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.stroke();

        // Flip the tooltip when it would run off the right edge.
        const boxW = 132;
        const boxH = 32;
        const bx = x + boxW + 14 > size.width ? x - boxW - 10 : x + 10;
        const by = Math.max(plot.top, Math.min(plot.top + plot.height - boxH, y - boxH / 2));

        ctx.fillStyle = PAPER_SUNK;
        ctx.fillRect(bx, by, boxW, boxH);
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 1;
        ctx.strokeRect(bx, by, boxW, boxH);

        ctx.font = FONT_BODY(9);
        ctx.textAlign = 'left';
        ctx.fillStyle = s.color;
        ctx.fillText(s.name, bx + 6, by + 12);
        ctx.fillStyle = INK;
        ctx.fillText(`ep ${cursor.episode}: ${value.toFixed(1)}`, bx + 6, by + 25);
      }
    }

    drawTitle(
      ctx,
      `Cliff Walking — mean of ${RUNS} runs, ${SMOOTHING}-episode moving average`,
      PADDING.left,
      25
    );
  });

  /** Nearest series to a pointer position, or null if the pointer is far from every line. */
  const pickAt = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas || visible.length === 0) return null;

    const rect = canvas.getBoundingClientRect();
    const plot = makePlot(
      { width: canvas.clientWidth, height: canvas.clientHeight },
      PADDING,
      range.minY,
      range.maxY
    );

    const n = DEFAULT_CONFIG.episodes;
    const episode = Math.round(((clientX - rect.left - plot.left) / plot.width) * (n - 1));
    if (episode < 0 || episode > n - 1) return null;

    const y = clientY - rect.top;
    let best: Cursor | null = null;
    let bestDist = Infinity;
    for (const s of visible) {
      const dist = Math.abs(y - plot.y(s.curve[episode]));
      if (dist < bestDist) {
        bestDist = dist;
        best = { name: s.name, episode };
      }
    }

    return bestDist < 30 ? best : null;
  };

  // Pointer events cover mouse, pen and touch with one handler.
  const handlePointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    setCursor(pickAt(e.clientX, e.clientY));
  };

  /** Keyboard equivalent of hovering: arrows scrub episodes and switch series. */
  const handleKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    if (visible.length === 0) return;
    const lastEpisode = DEFAULT_CONFIG.episodes - 1;
    const stride = e.shiftKey ? 20 : 1;

    const currentIndex = cursor ? visible.findIndex(s => s.name === cursor.name) : -1;
    const at = cursor ?? { name: visible[0].name, episode: Math.round(lastEpisode / 2) };

    switch (e.key) {
      case 'ArrowLeft':
        e.preventDefault();
        setCursor({ ...at, episode: Math.max(0, at.episode - stride) });
        break;
      case 'ArrowRight':
        e.preventDefault();
        setCursor({ ...at, episode: Math.min(lastEpisode, at.episode + stride) });
        break;
      case 'ArrowUp':
      case 'ArrowDown': {
        e.preventDefault();
        const delta = e.key === 'ArrowDown' ? 1 : -1;
        const next = (currentIndex + delta + visible.length * 2) % visible.length;
        setCursor({ name: visible[next].name, episode: at.episode });
        break;
      }
      case 'Home':
        e.preventDefault();
        setCursor({ ...at, episode: 0 });
        break;
      case 'End':
        e.preventDefault();
        setCursor({ ...at, episode: lastEpisode });
        break;
      case 'Escape':
        // Innermost-first: clear the cursor without letting the dialog's own Escape handler
        // close the whole module. A second press, with no cursor to clear, closes it.
        if (cursor) e.stopPropagation();
        setCursor(null);
        break;
    }
  };

  const cursorSeries = cursor ? visible.find(s => s.name === cursor.name) : undefined;
  const hoveredDetails = cursor ? DETAILS[cursor.name] : null;

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex items-center gap-4 flex-wrap">
        <div role="group" aria-label="Metric" className="key-ruled">
          {(['return', 'steps'] as const).map(m => (
            <button
              key={m}
              onClick={() => setMetric(m)}
              aria-pressed={metric === m}
              className={`px-3 py-1.5 t-figure-note font-medium transition-colors cursor-pointer ${
                metric === m ? 'bg-accent/20 text-accent-deep' : 'text-ink-soft hover:text-ink'
              }`}
            >
              {m === 'return' ? 'Return' : 'Steps'}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <label className="t-figure-note text-ink-soft font-mono" htmlFor="cmp-alpha">α</label>
          <input
            id="cmp-alpha"
            type="range"
            min="0.1"
            max="1"
            step="0.1"
            value={alpha}
            onChange={e => setAlpha(parseFloat(e.target.value))}
            className="w-20 accent-accent"
          />
          <span className="t-caption text-accent-deep w-8">{alpha.toFixed(1)}</span>
        </div>

        <div className="flex items-center gap-2">
          <label className="t-figure-note text-ink-soft font-mono" htmlFor="cmp-epsilon">ε</label>
          <input
            id="cmp-epsilon"
            type="range"
            min="0.01"
            max="0.5"
            step="0.01"
            value={epsilon}
            onChange={e => setEpsilon(parseFloat(e.target.value))}
            className="w-20 accent-accent"
          />
          <span className="t-caption text-accent-deep w-8">{epsilon.toFixed(2)}</span>
        </div>

        <button
          onClick={() => setSeedBump(s => s + 1)}
          className="px-4 py-2 rounded-xl t-label bg-accent text-ink cursor-pointer"
        >
          ↻ Re-run
        </button>
      </div>

      {/* Algorithm toggles */}
      <div className="flex flex-wrap gap-2">
        {series.map(s => (
          <button
            key={s.name}
            onClick={() =>
              setSelected(prev => {
                const next = new Set(prev);
                if (next.has(s.name)) next.delete(s.name);
                else next.add(s.name);
                return next;
              })
            }
            aria-pressed={selected.has(s.name)}
            className={`t-figure-note flex items-center gap-2 px-4 py-2 cursor-pointer transition-opacity ${
              selected.has(s.name) ? '' : 'opacity-40'
            }`}
            /* The label takes the ink-safe partner rather than the series colour — two of these
               measure 3.38 and 2.41 against a 4.5 floor. The rule beside it carries the colour,
               and a rule is a graphic object held to 3:1 rather than to 4.5. */
            style={{ color: textInkFor(s.color) }}
          >
            <span
              aria-hidden="true"
              className="w-6 h-0 shrink-0"
              /* Solid, because `drawSeries` above is called without a dash for every curve here.
                 A dashed swatch would be keying to a line that does not exist. */
              style={{ borderTop: `2px solid ${s.color}` }}
            />
            {s.name}
          </button>
        ))}
      </div>

      {/* Chart. Focusable so the tooltip is reachable without a pointer. */}
      <canvas
        ref={canvasRef}
        className="w-full h-72 rounded-xl cursor-crosshair touch-none focus:outline-2 focus:outline-accent"
        onPointerMove={handlePointer}
        onPointerDown={handlePointer}
        onPointerLeave={() => setCursor(null)}
        onKeyDown={handleKeyDown}
        tabIndex={0}
        role="img"
        aria-label={`Learning curves on cliff walking. ${visible
          .map(s => `${s.name} final ${metric} ${mean(s.raw.slice(-50)).toFixed(1)}`)
          .join('; ')}. Focus this chart and use arrow keys to inspect individual episodes.`}
      />

      {/* Cursor readout — the same information the canvas tooltip shows, in the DOM. */}
      <div aria-live="polite" className="t-caption min-h-[1.25rem]">
        {cursor && cursorSeries ? (
          <span style={{ color: textInkFor(COLORS[cursor.name]) }}>
            {cursor.name} · episode {cursor.episode} ·{' '}
            {metric === 'return' ? 'return' : 'steps'}{' '}
            {cursorSeries.curve[cursor.episode].toFixed(1)}
          </span>
        ) : (
          <span className="text-ink-soft">
            Hover the chart, or focus it and use ← → (shift for ×20), ↑ ↓ to change algorithm.
          </span>
        )}
      </div>

      <p className="t-figure-note text-ink-soft">
        These are real training runs: each curve is {RUNS} independent seeds of the algorithm on
        the Cliff Walking grid above, averaged per episode. Nothing here is pre-baked — move α or ε
        and the agents retrain.
      </p>

      {/* Details for whichever algorithm the cursor is on */}
      {cursor && hoveredDetails && (
        <div className="note-ruled note-ruled--side" style={{ borderColor: COLORS[cursor.name] }}>
          <h4 className="font-medium mb-2" style={{ color: textInkFor(COLORS[cursor.name]) }}>{cursor.name}</h4>
          <p className="t-label text-ink-soft mb-3">{hoveredDetails.description}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 t-figure-note">
            <div>
              <div className="text-accent-deep font-medium mb-1">✓ Pros</div>
              <ul className="text-ink-soft space-y-1">
                {hoveredDetails.pros.map(p => <li key={p}>• {p}</li>)}
              </ul>
            </div>
            <div>
              <div className="text-accent-deep font-medium mb-1">✗ Cons</div>
              <ul className="text-ink-soft space-y-1">
                {hoveredDetails.cons.map(c => <li key={c}>• {c}</li>)}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Measured summary */}
      <div className="overflow-x-auto">
        <table className="table-ruled t-figure-note">
          <caption className="sr-only">Measured performance over the last 50 episodes</caption>
          <thead>
            <tr>
              <th scope="col" className="text-ink-soft">Algorithm</th>
              <th scope="col" className="text-right text-ink-soft">Type</th>
              <th scope="col" className="text-right text-ink-soft">Return (last 50)</th>
              <th scope="col" className="text-right text-ink-soft">Steps (last 50)</th>
              <th scope="col" className="text-right text-ink-soft">Gap to optimal</th>
            </tr>
          </thead>
          <tbody>
            {results.map(r => {
              const finalReturn = mean(r.returns.slice(-50));
              const gap = OPTIMAL_RETURN - finalReturn;
              return (
                <tr key={r.name} className="border-b border-ink/5">
                  <th scope="row" className="font-medium text-left" style={{ color: textInkFor(r.color) }}>{r.name}</th>
                  <td className="text-right text-ink-soft">{r.policy}</td>
                  <td className="text-right text-ink font-mono">{finalReturn.toFixed(1)}</td>
                  <td className="text-right text-ink font-mono">{mean(r.steps.slice(-50)).toFixed(1)}</td>
                  <td className="text-right font-mono text-ink-soft">{gap.toFixed(1)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="px-3 py-2 t-caption text-ink-soft border-t border-ink/5">
          * Expected SARSA is on-policy as configured here, but becomes off-policy if the
          expectation is taken under a target policy different from the behaviour policy.
        </div>
      </div>

      <div className="note-ruled t-label">
        <div className="flex items-start gap-3">
                    <div className="text-ink-soft">
            <strong className="text-ink">What to look for:</strong> Q-Learning learns the optimal
            edge path, yet its <em>online</em> return is usually the worst of the four — while
            exploring it keeps falling off the cliff. SARSA settles for the safer route and earns
            more during training. Expected SARSA gives the smoothest curve, and Double Q-Learning
            recovers much of Q-Learning's online loss by removing maximization bias. Push ε up and
            the gap between on- and off-policy widens.
          </div>
        </div>
      </div>
    </div>
  );
}

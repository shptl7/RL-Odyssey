import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DYNA_MAZE,
  NUM_ACTIONS,
  cellKey,
  isGoal,
  isWall,
  shortestPathLength,
} from '../rl/maze';
import {
  DEFAULT_DYNA_CONFIG,
  createDynaState,
  drawDyna,
  dynaStep,
  runDynaAveraged,
  type DynaConfig,
  type DynaState,
} from '../rl/dyna';
import { useCanvas } from '../hooks/useCanvas';
import { useRunLoop } from '../hooks/useRunLoop';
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
  withClip,
} from '../utils/chart';

const OPTIMAL = shortestPathLength(DYNA_MAZE);
const CHART_EPISODES = 50;
/**
 * `runDynaAveraged` was measured (Task 3) at ~400-900ms per curve and ~1.9-2.6s for three curves
 * at runs=10. That is far too slow to run during render or on mount without visibly freezing the
 * module dialog, so it only ever runs from an explicit button press here (see `computeCurves`),
 * and runs is kept small to keep that button press itself feel responsive.
 */
const CHART_RUNS = 5;
const CURVES = [
  { planningSteps: 0, color: '#fb7185', label: 'n = 0 (no planning)' },
  { planningSteps: 5, color: '#fbbf24', label: 'n = 5' },
  { planningSteps: 50, color: '#34d399', label: 'n = 50' },
];

type CurveResult = (typeof CURVES)[number] & { data: number[] };

export default function DynaMaze() {
  const [planningSteps, setPlanningSteps] = useState(5);
  const [alpha, setAlpha] = useState(DEFAULT_DYNA_CONFIG.alpha);
  const [epsilon, setEpsilon] = useState(DEFAULT_DYNA_CONFIG.epsilon);
  const [isRunning, setIsRunning] = useState(false);

  const config: DynaConfig = useMemo(
    () => ({ ...DEFAULT_DYNA_CONFIG, planningSteps, alpha, epsilon }),
    [planningSteps, alpha, epsilon]
  );

  const [agent, setAgent] = useState<DynaState>(() => createDynaState(DYNA_MAZE, config));
  const [planned, setPlanned] = useState<[number, number][]>([]);

  // Simulation state and config are read outside render, so the run loop is a stable callback.
  const agentRef = useRef(agent);
  const configRef = useRef(config);
  // Mirrored after commit rather than during render, per React's ref rules.
  useEffect(() => {
    agentRef.current = agent;
    configRef.current = config;
  });

  const step = useCallback(() => {
    // Draws are generated here, outside any state updater, and passed in as data. dynaStep must
    // stay a pure function of its arguments: React (especially StrictMode) may invoke an updater
    // more than once per dispatch, and a step that rolled its own randomness internally would
    // silently replay a different trajectory the second time.
    const current = configRef.current;
    const result = dynaStep(agentRef.current, DYNA_MAZE, current, drawDyna(current));
    agentRef.current = result.state;
    setAgent(result.state);
    setPlanned(result.plannedCells);
  }, []);

  useRunLoop(isRunning, 30, step);

  const reset = useCallback(() => {
    setIsRunning(false);
    const fresh = createDynaState(DYNA_MAZE, configRef.current);
    agentRef.current = fresh;
    setAgent(fresh);
    setPlanned([]);
  }, []);

  const modelCells = useMemo(() => {
    const seen = new Set<string>();
    for (const key of agent.model.keys()) {
      const [r, c] = key.split(',');
      seen.add(cellKey(Number(r), Number(c)));
    }
    return seen;
  }, [agent.model]);

  const plannedSet = useMemo(
    () => new Set(planned.map(([r, c]) => cellKey(r, c))),
    [planned]
  );

  const mazeRef = useCanvas((ctx, size) => {
    drawBackground(ctx, size, 12);

    const cell = Math.min(
      (size.width - 24) / DYNA_MAZE.cols,
      (size.height - 24) / DYNA_MAZE.rows
    );
    const originX = (size.width - cell * DYNA_MAZE.cols) / 2;
    const originY = (size.height - cell * DYNA_MAZE.rows) / 2;

    for (let r = 0; r < DYNA_MAZE.rows; r++) {
      for (let c = 0; c < DYNA_MAZE.cols; c++) {
        const x = originX + c * cell;
        const y = originY + r * cell;
        const key = cellKey(r, c);

        if (isWall(DYNA_MAZE, r, c, false)) ctx.fillStyle = '#2e2e52';
        else if (plannedSet.has(key)) ctx.fillStyle = '#fb923c66';
        else if (modelCells.has(key)) ctx.fillStyle = '#fb923c1f';
        else ctx.fillStyle = '#12121a';

        ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);

        if (isGoal(DYNA_MAZE, r, c)) {
          ctx.fillStyle = '#34d399';
          ctx.font = `${Math.round(cell * 0.5)}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText('★', x + cell / 2, y + cell * 0.68);
        }
      }
    }

    const [ar, ac] = agent.position;
    ctx.fillStyle = '#00d4ff';
    ctx.beginPath();
    ctx.arc(originX + ac * cell + cell / 2, originY + ar * cell + cell / 2, cell * 0.28, 0, Math.PI * 2);
    ctx.fill();

    drawTitle(ctx, `Dyna maze — episode ${agent.episode}, ${agent.steps} steps`, 12, 16);
  });

  // The Figure 8.2 comparison is expensive (measured at ~1-2.5s for three curves) and must never
  // run during render or on mount, or opening this lab would visibly freeze the module dialog.
  // It only runs from the "compute" button below, and the heavy work is deferred one tick so the
  // "computing" state actually paints before the synchronous simulation blocks the main thread.
  const [curves, setCurves] = useState<CurveResult[] | null>(null);
  const [curvesConfig, setCurvesConfig] = useState<{ alpha: number; epsilon: number } | null>(null);
  const [isComputingCurves, setIsComputingCurves] = useState(false);
  const computeTimeoutRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (computeTimeoutRef.current !== null) window.clearTimeout(computeTimeoutRef.current);
    },
    []
  );

  const computeCurves = useCallback(() => {
    setIsComputingCurves(true);
    if (computeTimeoutRef.current !== null) window.clearTimeout(computeTimeoutRef.current);
    computeTimeoutRef.current = window.setTimeout(() => {
      const next = CURVES.map(curve => ({
        ...curve,
        data: runDynaAveraged(
          DYNA_MAZE,
          { ...config, planningSteps: curve.planningSteps },
          CHART_EPISODES,
          CHART_RUNS
        ).stepsPerEpisode,
      }));
      setCurves(next);
      setCurvesConfig({ alpha: config.alpha, epsilon: config.epsilon });
      setIsComputingCurves(false);
      computeTimeoutRef.current = null;
    }, 0);
  }, [config]);

  const curvesStale =
    curves !== null &&
    curvesConfig !== null &&
    (curvesConfig.alpha !== alpha || curvesConfig.epsilon !== epsilon);

  const chartRef = useCanvas((ctx, size) => {
    drawBackground(ctx, size);

    if (!curves) {
      ctx.font = '12px Inter, sans-serif';
      ctx.fillStyle = '#64748b';
      ctx.textAlign = 'center';
      ctx.fillText(
        isComputingCurves
          ? 'Computing learning curves…'
          : 'Press "Compute learning curves" below to run Figure 8.2',
        size.width / 2,
        size.height / 2
      );
      return;
    }

    const all = curves.flatMap(c => c.data);
    const { minY, maxY } = quantileRange(all, 0.02);
    const plot = makePlot(size, { top: 40, right: 20, bottom: 40, left: 52 }, Math.min(minY, OPTIMAL), maxY);

    drawHorizontalGrid(ctx, plot, 4);
    drawXTicks(ctx, plot, CHART_EPISODES);
    drawAxisTitles(ctx, size, 'Episode', 'Steps per episode');
    drawReferenceLine(ctx, plot, OPTIMAL, { label: `optimal ${OPTIMAL}` });

    withClip(ctx, plot, () => {
      for (const curve of curves) drawSeries(ctx, plot, curve.data, { color: curve.color });
    });

    drawTitle(ctx, `Mean of ${CHART_RUNS} runs`, plot.left, 25);

    ctx.font = '10px Inter, sans-serif';
    ctx.textAlign = 'left';
    curves.forEach((curve, i) => {
      ctx.fillStyle = curve.color;
      ctx.fillText(curve.label, plot.left + 110 + i * 110, 25);
    });
  });

  const knownTransitions = agent.model.size;
  const maxTransitions = DYNA_MAZE.rows * DYNA_MAZE.cols * NUM_ACTIONS;

  const chartAriaLabel = !curves
    ? isComputingCurves
      ? 'Learning curve chart is computing.'
      : 'Learning curve chart has not been computed yet. Use the compute button below the chart.'
    : `Steps per episode, mean of ${CHART_RUNS} runs. ${curves
        .map(c => `${c.label} ends at ${Math.round(c.data[c.data.length - 1])} steps`)
        .join('; ')}. Optimal is ${OPTIMAL}.`;

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex items-center gap-4 flex-wrap">
        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-500 font-mono" htmlFor="dyna-n">
            planning steps n
          </label>
          <input
            id="dyna-n"
            type="range"
            min="0"
            max="50"
            value={planningSteps}
            onChange={e => setPlanningSteps(parseInt(e.target.value))}
            className="w-24 accent-orange-400"
          />
          <span className="text-xs font-mono text-accent-orange w-6">{planningSteps}</span>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-500 font-mono" htmlFor="dyna-alpha">α</label>
          <input
            id="dyna-alpha"
            type="range"
            min="0.05"
            max="0.5"
            step="0.05"
            value={alpha}
            onChange={e => setAlpha(parseFloat(e.target.value))}
            className="w-20 accent-cyan-400"
          />
          <span className="text-xs font-mono text-accent-cyan w-8">{alpha.toFixed(2)}</span>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-500 font-mono" htmlFor="dyna-epsilon">ε</label>
          <input
            id="dyna-epsilon"
            type="range"
            min="0.01"
            max="0.3"
            step="0.01"
            value={epsilon}
            onChange={e => setEpsilon(parseFloat(e.target.value))}
            className="w-20 accent-pink-400"
          />
          <span className="text-xs font-mono text-accent-pink w-8">{epsilon.toFixed(2)}</span>
        </div>
        <button
          onClick={() => setIsRunning(r => !r)}
          className="px-4 py-2 rounded-xl text-sm font-bold bg-gradient-to-r from-accent-orange to-accent-amber text-dark-900 hover:scale-105 transition-transform cursor-pointer"
        >
          {isRunning ? '⏸ Pause' : '▶ Run'}
        </button>
        <button
          onClick={step}
          disabled={isRunning}
          className="px-4 py-2 rounded-xl text-sm font-medium glass-card text-slate-300 hover:text-white transition-colors disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          Step →
        </button>
        <button
          onClick={reset}
          className="px-4 py-2 rounded-xl text-sm font-medium glass-card text-slate-300 hover:text-white transition-colors cursor-pointer"
        >
          ↻ Reset
        </button>
        <div className="text-sm text-slate-500 font-mono ml-auto">
          ep {agent.episode} | t {agent.steps}
        </div>
      </div>

      {/* Live maze */}
      <canvas
        ref={mazeRef}
        className="w-full h-56 rounded-xl"
        role="img"
        aria-label={`Dyna maze. Agent at row ${agent.position[0]}, column ${agent.position[1]}. Episode ${agent.episode}, ${agent.steps} total steps. The model holds ${knownTransitions} of ${maxTransitions} possible transitions.`}
      />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="glass-card rounded-xl p-3 text-center">
          <div className="text-xl font-black text-accent-orange">{agent.episode}</div>
          <div className="text-xs text-slate-500">Episodes</div>
        </div>
        <div className="glass-card rounded-xl p-3 text-center">
          <div className="text-xl font-black text-white">{agent.stepsThisEpisode}</div>
          <div className="text-xs text-slate-500">Steps this episode</div>
        </div>
        <div className="glass-card rounded-xl p-3 text-center">
          <div className="text-xl font-black text-accent-cyan">{knownTransitions}</div>
          <div className="text-xs text-slate-500">Model entries</div>
        </div>
        <div className="glass-card rounded-xl p-3 text-center">
          <div className="text-xl font-black text-accent-teal">{OPTIMAL}</div>
          <div className="text-xs text-slate-500">Optimal steps</div>
        </div>
      </div>

      {/* Figure 8.2 */}
      <canvas
        ref={chartRef}
        className="w-full h-64 rounded-xl"
        role="img"
        aria-label={chartAriaLabel}
      />
      <div className="flex items-center gap-3 flex-wrap">
        <button
          onClick={computeCurves}
          disabled={isComputingCurves}
          className="px-4 py-2 rounded-xl text-sm font-medium glass-card text-slate-300 hover:text-white transition-colors disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          {isComputingCurves
            ? 'Computing…'
            : curves
              ? '↻ Recompute learning curves'
              : '▶ Compute learning curves (Fig. 8.2)'}
        </button>
        <span className="text-xs text-slate-500 font-mono">
          n = 0, 5, 50 · {CHART_EPISODES} episodes · mean of {CHART_RUNS} runs · uses current α, ε
        </span>
        {curvesStale && (
          <span className="text-xs text-accent-amber">
            Shown curves used α = {curvesConfig!.alpha.toFixed(2)}, ε = {curvesConfig!.epsilon.toFixed(2)} — recompute to reflect the current sliders.
          </span>
        )}
      </div>

      <div className="glass-card rounded-xl p-4 text-sm">
        <div className="flex items-start gap-3">
          <span className="text-lg" aria-hidden="true">💡</span>
          <div className="text-slate-400">
            <strong className="text-white">Planning is replayed experience.</strong> Each real step
            also does <em>n</em> backups drawn from the model — remembered transitions, replayed
            for free. The orange tint shows which cells the model knows; the brighter flashes are
            the cells backed up by this step's planning. Raise n and the curve collapses toward the
            {' '}{OPTIMAL}-step optimum in a handful of episodes, while n = 0 is still wandering.
          </div>
        </div>
      </div>
    </div>
  );
}

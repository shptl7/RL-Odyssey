import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BLOCKING_MAZE, SHORTCUT_MAZE, shortestPathLength, type MazeLayout } from '../rl/maze';
import {
  CHANGING_MAZE_CONFIG,
  DYNA_PLUS_KAPPA,
  createDynaState,
  drawDyna,
  dynaStep,
  modelCellKeys,
  type DynaState,
} from '../rl/dyna';
import { useCanvas } from '../hooks/useCanvas';
import { useRunLoop } from '../hooks/useRunLoop';
import {
  drawBackground,
  drawHorizontalGrid,
  drawSeries,
  drawTitle,
  drawXTicks,
  makePlot,
} from '../utils/chart';
import { drawMaze } from '../utils/mazeCanvas';
import { ACCENT_DEEP, FONT_BODY, INK, INK_SOFT, withAlpha } from '../utils/palette';

type Scenario = 'blocking' | 'shortcut';

const SCENARIOS: Record<Scenario, { layout: MazeLayout; label: string; blurb: string }> = {
  blocking: {
    layout: BLOCKING_MAZE,
    label: 'Blocking',
    blurb:
      'The gap the agent relies on closes and a new one opens on the far side. Its model is now actively wrong, and both agents have to unlearn it. This is one run, not Figure 8.4\'s average over many — plain Dyna-Q recovering barely or not at all here is a data point, not proof it never does.',
  },
  shortcut: {
    layout: SHORTCUT_MAZE,
    label: 'Shortcut',
    blurb:
      'A second, much shorter route opens. Plain Dyna-Q has no reason to look — its model says there is a wall there — so it keeps walking the long way. Only the exploration bonus goes back to check.',
  },
};

const AGENTS = [
  { key: 'plain', label: 'Dyna-Q', kappa: 0, color: INK_SOFT },
  { key: 'plus', label: 'Dyna-Q+', kappa: DYNA_PLUS_KAPPA, color: INK },
] as const;

/**
 * Two agents, one clock: each tick draws this step's randomness once per agent and advances
 * both from the same `dynaStep`. The chart tracks cumulative reward so the moment Dyna-Q+'s
 * curve pulls ahead of Dyna-Q's — after the walls change — is visible rather than inferred.
 *
 * Both mazes run at CHANGING_MAZE_CONFIG (n = 10, alpha = 1), the parameters derived against
 * Figures 8.4 and 8.5 — see the comment on that constant for the sweep. DynaMaze already exposes n
 * and alpha as sliders, so this lab fixes them and only varies the one thing the chapter is about
 * here, kappa; the values are shown under the controls so the learner is not left guessing.
 */
export default function ModelIsWrong() {
  const [scenario, setScenario] = useState<Scenario>('shortcut');
  const [isRunning, setIsRunning] = useState(false);
  // The step count at which "Change the walls now" was clicked, or null if the switch hasn't
  // been forced. This is a step count, not a boolean, so it can be spliced straight into a
  // layout's `switchAtStep` below — see `layout` for why that matters.
  const [forcedSwitchStep, setForcedSwitchStep] = useState<number | null>(null);

  const { layout: scenarioLayout, blurb } = SCENARIOS[scenario];
  // The run length lives on the layout (src/rl/maze.ts) so this lab and its tests read the same
  // number. Every changing layout defines one; the fallback only exists to keep the type honest.
  const cap = scenarioLayout.runCap ?? 3000;

  // One source of truth for the maze phase. `dynaStep` derives its own `afterSwitch` flag from
  // `state.steps >= layout.switchAtStep` (dyna.ts) — it has no other way to know the walls
  // changed. Forcing the switch early used to only repaint the maze and update the caption while
  // the agents kept simulating against the *original* switchAtStep, so they'd walk straight
  // through cells drawn as walls (or into ones drawn open that were still blocked) until real
  // steps caught up to the book's step count. Rather than teach dynaStep a second way to be told
  // "switched", forcing the switch just moves the threshold itself to the step it was clicked at,
  // so every consumer — dynaStep, activeWalls/isWall, the canvas draw, the caption, the reference
  // line, the aria-labels — reads the same `switchAtStep` and can never disagree.
  //
  // Both agents share one step counter by construction: `step()` below advances every agent by
  // exactly one real environment step per tick, so states[0].steps and states[1].steps are always
  // equal. `steps` (states[0].steps, defined further down) is used as "the" counter for the click.
  const layout = useMemo(
    () =>
      forcedSwitchStep === null
        ? scenarioLayout
        : { ...scenarioLayout, switchAtStep: forcedSwitchStep },
    [scenarioLayout, forcedSwitchStep]
  );

  const configs = useMemo(
    () => AGENTS.map(a => ({ ...a, config: { ...CHANGING_MAZE_CONFIG, kappa: a.kappa } })),
    []
  );

  // Takes the layout explicitly rather than closing over `layout` above: resets must build fresh
  // states against the scenario's *unforced* layout, and at the moment reset() runs, `layout`
  // still reflects the forced switch from the render that is about to be superseded.
  const makeStates = useCallback(
    (l: MazeLayout) => configs.map(c => createDynaState(l, c.config)),
    [configs]
  );

  const [states, setStates] = useState<DynaState[]>(() => makeStates(scenarioLayout));
  const [rewardHistory, setRewardHistory] = useState<number[][]>(() => configs.map(() => [0]));

  const statesRef = useRef(states);
  const historyRef = useRef(rewardHistory);
  // Mirrored after commit rather than during render, per React's ref rules.
  useEffect(() => {
    statesRef.current = states;
    historyRef.current = rewardHistory;
  });

  // Both a plain reset and a scenario switch start the run over against a given (unforced)
  // layout: unlock the manual switch, zero the step count (which re-locks it — see
  // `switchUnlocksAt` below), rebuild both agents from scratch, and mirror the refs so the run
  // loop and the next render agree immediately.
  const startOver = useCallback(
    (freshLayout: MazeLayout) => {
      setIsRunning(false);
      setForcedSwitchStep(null);
      const freshStates = makeStates(freshLayout);
      const freshHistory = configs.map(() => [0]);
      statesRef.current = freshStates;
      historyRef.current = freshHistory;
      setStates(freshStates);
      setRewardHistory(freshHistory);
    },
    [configs, makeStates]
  );

  const reset = useCallback(() => startOver(scenarioLayout), [startOver, scenarioLayout]);

  // Switching scenario is a change of environment, so start over — from the handler, not an
  // effect, so state is never written from inside one.
  const changeScenario = (next: Scenario) => {
    setScenario(next);
    startOver(SCENARIOS[next].layout);
  };

  const step = useCallback(() => {
    // Draws are generated here, outside any state updater, and passed in as data — dynaStep must
    // stay a pure function of its arguments since React (StrictMode especially) can invoke an
    // updater more than once per dispatch.
    const nextStates = statesRef.current.map((s, i) => {
      const cfg = configs[i].config;
      return dynaStep(s, layout, cfg, drawDyna(cfg)).state;
    });
    const nextHistory = historyRef.current.map((h, i) => [...h, nextStates[i].cumulativeReward]);

    statesRef.current = nextStates;
    historyRef.current = nextHistory;
    setStates(nextStates);
    setRewardHistory(nextHistory);

    if (nextStates[0].steps >= cap) setIsRunning(false);
  }, [cap, configs, layout]);

  // 16ms (measured): the brief called for 8ms, but that is paced for dynaStep's own cost, which was
  // already negligible (~0.07ms per agent-pair at the n=35 this lab used to run, and n is now 10).
  // Planning is not what sets this interval. The per-tick cost here is two React state updates plus
  // three canvas repaints (two mazes, one chart whose series grows every tick), none of which
  // changed when n did. At 8ms a real-browser measurement showed the run loop sustaining only ~94
  // steps/sec against a nominal 125/sec, and the "walls change" dashed line and its label visibly
  // tore during a run; at 16ms it sustained ~59 of a nominal 62.5/sec with no tearing. So 16ms
  // stands — dropping it would re-introduce the tearing without making the simulation any faster.
  useRunLoop(isRunning && states[0].steps < cap, 16, step);

  const steps = states[0].steps;
  const switchStep = layout.switchAtStep ?? 0;
  const afterSwitch = steps >= switchStep;

  /**
   * Earliest step at which the walls may be changed by hand.
   *
   * Examples 8.2 and 8.3 are about a model that has gone *stale*: the agents have to have settled on
   * the current route before it stops working, or there is nothing stale to be wrong about and the
   * exploration bonus is pure overhead. This button used to be live from t = 0, which is also the
   * obvious moment to press it — the natural switch is 48 seconds of run away — and pressing it
   * there teaches the opposite of the lesson. Measured over 30 seeds at CHANGING_MAZE_CONFIG,
   * forcing the switch at step 200 leaves Dyna-Q+ ahead on cumulative reward on 16/30 seeds on the
   * blocking maze and 12/30 on the shortcut maze: a coin flip, and on the shortcut maze slightly
   * worse than one. Half way to the book's own switch step — 500 and 1500 — it is 26/30 and 30/30.
   * So that is where it unlocks. Derived from the scenario's own switchAtStep, not the forced one.
   */
  const switchUnlocksAt = Math.floor((scenarioLayout.switchAtStep ?? 0) / 2);
  const switchLocked = steps < switchUnlocksAt;
  // Covers both reasons the button is inert: locked (too early) and moot (already switched).
  const switchGateClosed = afterSwitch || switchLocked;
  const config = configs[0].config;

  const chartRef = useCanvas((ctx, size) => {
    drawBackground(ctx, size);
    const maxReward = Math.max(1, ...rewardHistory.map(h => h[h.length - 1] ?? 0));
    const plot = makePlot(size, { top: 34, right: 20, bottom: 34, left: 46 }, 0, maxReward);

    drawHorizontalGrid(ctx, plot, 3);
    drawXTicks(ctx, plot, Math.max(1, steps));

    // Mark the moment the walls changed.
    if (steps > switchStep && switchStep > 0) {
      const x = plot.left + (switchStep / Math.max(1, steps)) * plot.width;
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = withAlpha(ACCENT_DEEP, 0.53);
      ctx.beginPath();
      ctx.moveTo(x, plot.top);
      ctx.lineTo(x, plot.top + plot.height);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = FONT_BODY(9);
      ctx.fillStyle = ACCENT_DEEP;
      ctx.textAlign = 'left';
      ctx.fillText('walls change', x + 4, plot.top + 10);
    }

    rewardHistory.forEach((history, i) => {
      drawSeries(ctx, plot, history, { color: configs[i].color, width: 2 });
    });

    drawTitle(ctx, 'Cumulative reward', plot.left, 22);
  });

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex items-center gap-4 flex-wrap">
        <div role="group" aria-label="Scenario" className="flex items-center gap-1 glass-card rounded-xl overflow-hidden">
          {(Object.keys(SCENARIOS) as Scenario[]).map(key => (
            <button
              key={key}
              onClick={() => changeScenario(key)}
              aria-pressed={scenario === key}
              className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                scenario === key ? 'bg-accent-orange/20 text-accent-orange' : 'text-slate-400 hover:text-white'
              }`}
            >
              {SCENARIOS[key].label}
            </button>
          ))}
        </div>
        <button
          onClick={() => setIsRunning(r => !r)}
          disabled={steps >= cap}
          className="px-4 py-2 rounded-xl text-sm font-bold bg-accent text-dark-900 hover:scale-105 transition-transform cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {isRunning ? '⏸ Pause' : '▶ Run'}
        </button>
        <button
          onClick={() => {
            // aria-disabled (unlike the `disabled` attribute) does not stop the click from
            // firing, so the gate has to be enforced here too.
            if (switchGateClosed) return;
            setForcedSwitchStep(steps);
          }}
          aria-disabled={switchGateClosed}
          aria-describedby="wall-switch-explanation"
          title={
            switchLocked
              ? `Available from step ${switchUnlocksAt}, once both agents have settled on the current route.`
              : afterSwitch
                ? `The walls already moved at step ${switchStep}.`
                : 'Move the walls at the current step instead of waiting.'
          }
          className={`px-4 py-2 rounded-xl text-sm font-medium glass-card text-slate-300 hover:text-white transition-colors ${
            switchGateClosed ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
          }`}
        >
          Change the walls now
          {switchLocked && <span className="font-mono"> (from t {switchUnlocksAt})</span>}
        </button>
        <button
          onClick={reset}
          className="px-4 py-2 rounded-xl text-sm font-medium glass-card text-slate-300 hover:text-white transition-colors cursor-pointer"
        >
          ↻ Reset
        </button>
        <div className="text-sm text-slate-500 font-mono ml-auto">
          t {steps}/{cap} {afterSwitch && <span className="text-accent-amber">· walls changed</span>}
        </div>
      </div>

      {/* What the agents are running, and when the manual switch becomes meaningful. The inner
          span is the screen-reader-reachable explanation for the gated button above
          (aria-describedby) — scoped to just that sentence, not the whole paragraph, so a screen
          reader reaches the gate explanation directly instead of the parameter readout first. */}
      <p className="text-xs text-slate-500 leading-relaxed">
        <span className="font-mono text-slate-400">
          n = {config.planningSteps} · α = {config.alpha} · ε = {config.epsilon} · κ ={' '}
          {DYNA_PLUS_KAPPA} for Dyna-Q+, 0 for Dyna-Q
        </span>
        {' — '}
        fixed here, unlike the Dyna maze above, so the two agents differ in nothing but the
        exploration bonus. These are the values that reproduce Figures 8.4 and 8.5; the maze is
        deterministic, so α = 1 is the right step size for a one-step backup.{' '}
        {/* Deliberately not the words "walls changed" — that phrase belongs to the status readout
            above, and duplicating it would make it ambiguous to look up. */}
        <span id="wall-switch-explanation">
          {afterSwitch ? (
            <>The walls moved at step {switchStep}; everything after that is relearning.</>
          ) : switchLocked ? (
            <>
              The walls change on their own at step {switchStep}, and can be moved by hand from
              step {switchUnlocksAt}. Not before: the point of these examples is that the model
              has gone stale, so both agents need time to commit to the current route first —
              change the walls while they are still exploring and the bonus is pure overhead.
            </>
          ) : (
            <>
              The walls change on their own at step {switchStep}. Both agents have settled, so
              moving them now is the interesting experiment.
            </>
          )}
        </span>
      </p>

      {/* Two agents. Stacks on narrow screens. */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {states.map((agentState, i) => (
          <AgentPanel
            key={configs[i].key}
            label={configs[i].label}
            color={configs[i].color}
            layout={layout}
            state={agentState}
            afterSwitch={afterSwitch}
          />
        ))}
      </div>

      <canvas
        ref={chartRef}
        className="w-full h-48 rounded-xl"
        role="img"
        aria-label={`Cumulative reward after ${steps} steps: ${configs
          .map((c, i) => `${c.label} ${states[i].cumulativeReward}`)
          .join(', ')}.`}
      />

      <div className="glass-card rounded-xl p-4 text-sm">
        <div className="flex items-start gap-3">
          <span className="text-lg" aria-hidden="true">💡</span>
          <div className="text-slate-400">
            <strong className="text-white">A model is a memory, and memories go stale.</strong>{' '}
            {blurb} Dyna-Q+ adds κ√τ to the reward of any transition it has not tried lately, so
            staleness itself becomes worth investigating. Optimal path here:{' '}
            {shortestPathLength(layout, afterSwitch)} steps
            {afterSwitch ? ' (after the change)' : ' (before the change)'}.
          </div>
        </div>
      </div>
    </div>
  );
}

interface PanelProps {
  label: string;
  color: string;
  layout: MazeLayout;
  state: DynaState;
  afterSwitch: boolean;
}

function AgentPanel({ label, color, layout, state, afterSwitch }: PanelProps) {
  const modelCells = useMemo(() => modelCellKeys(state.model), [state.model]);

  const canvasRef = useCanvas((ctx, size) => {
    drawBackground(ctx, size, 10);
    drawMaze(ctx, size, layout, afterSwitch, modelCells, state.position, {
      // Space for the label drawn below, above the grid.
      topInset: 20,
      modelColor: color + '22',
      agentColor: color,
    });

    ctx.font = FONT_BODY(11, 500);
    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    ctx.fillText(`${label} — reward ${state.cumulativeReward}`, 10, 14);
  });

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-40 rounded-xl"
      role="img"
      aria-label={`${label}: agent at row ${state.position[0]}, column ${state.position[1]}, cumulative reward ${state.cumulativeReward}, ${state.episode} episodes completed.`}
    />
  );
}

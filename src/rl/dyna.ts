import {
  GAMMA,
  NUM_ACTIONS,
  cellKey,
  isGoal,
  stepMaze,
  type MazeLayout,
} from './maze';
import { argmaxTiesFromDraw, seededRng, type Rng } from './random';

/**
 * Tabular Dyna-Q and Dyna-Q+ (Sutton & Barto sections 8.2 and 8.3).
 *
 * Each call to `dynaStep` does three things, in the book's order: one real environment step with
 * a direct RL update, a model update recording what happened, then `planningSteps` updates drawn
 * from the model — simulated experience, replayed for free.
 *
 * All randomness arrives via `draws` so the function stays pure. This matters here beyond
 * tidiness: React may invoke a state updater more than once per dispatch, and a step function
 * that rolled its own dice would silently produce a different trajectory each time.
 */

export interface DynaConfig {
  /** n: model-based updates per real step. 0 makes this plain Q-learning. */
  planningSteps: number;
  alpha: number;
  gamma: number;
  epsilon: number;
  /** Dyna-Q+ exploration bonus weight. 0 means plain Dyna-Q. */
  kappa: number;
}

export const DEFAULT_DYNA_CONFIG: DynaConfig = {
  planningSteps: 5,
  alpha: 0.1,
  gamma: GAMMA,
  epsilon: 0.1,
  kappa: 0,
};

/**
 * Parameters for the two changing-maze scenarios — Examples 8.2 and 8.3, plotted as Figures 8.4
 * and 8.5. This is a *different experiment* from Figure 8.2, and it needs a different step size,
 * so it gets its own config rather than overriding fields on DEFAULT_DYNA_CONFIG.
 *
 * Derived empirically, sweeping alpha x n with kappa held at the 0.001 of section 8.3, measuring
 * cumulative reward for kappa=0 and kappa=0.001 over independent seeds on both layouts, run to the
 * caps the labs use (BLOCKING_MAZE.runCap = 3000, SHORTCUT_MAZE.runCap = 6000). The result the
 * figures claim, and therefore the thing being measured, is that Dyna-Q+ finishes *ahead on
 * cumulative reward* — not merely that it stumbles across the new opening.
 *
 * alpha first. Figure 8.2's alpha = 0.1 turns out to reverse the claim on the shortcut maze:
 * mean cumulative reward over 12 seeds was Dyna-Q 288 vs Dyna-Q+ 285 (n=35), with Dyna-Q+ ahead
 * on only 3 of 12 seeds, because the exploration bonus costs it roughly half its pre-switch reward
 * and 3000 post-switch steps are not enough to earn that back. The separation grows monotonically
 * with alpha (shortcut, n=10, 20 seeds, Dyna-Q -> Dyna-Q+ mean total): 0.1 -> 280/210,
 * 0.4 -> 282/315, 0.6 -> 282/338, 0.8 -> 281/342, 1.0 -> 282/349. That is expected: these mazes are
 * deterministic, so alpha = 1 is the correct step size for a tabular one-step backup — nothing needs
 * averaging — and a small alpha simply makes relearning after the switch slower than the bonus's
 * cost. alpha = 1.0 also matches the step size most reproductions of these figures use elsewhere;
 * the book itself does not state an alpha for the changing-maze experiments, so take this as
 * corroboration by convention, not confirmation from the text.
 *
 * n second, at alpha = 1.0, scoring "Dyna-Q+ ahead on cumulative reward" per seed over 30 seeds
 * (1-30) plus a 50-seed holdout (31-80) that took no part in the choice:
 *
 *     n     shortcut (1-30 / holdout)   blocking (1-30 / holdout)
 *     5      30/30  /  -                 23/30  /  -
 *     8      30/30  / 50/50              28/30  / 46/50
 *     10     30/30  / 50/50              30/30  / 43/50
 *     12      -     / 50/50                -    / 47/50
 *     15     30/30  /  -                 24/30  /  -
 *     20     30/30  /  -                 29/30  /  -
 *
 * n = 10 clears both scenarios comfortably — 80/80 on the shortcut maze, 73/80 pooled on the
 * blocking maze — against n = 5's 23/30 on blocking. It is not the smallest n with that property:
 * n = 8 pools to 80/80 on the shortcut maze and 74/80 on blocking, edging out n = 10 on this sample.
 * From n = 8 up, though, the blocking rate just moves within a noisy 80-97% band with no trend as n
 * grows — n=8 92.5% and n=10 91% pooled over all 80 seeds (1-30 plus the holdout, as above), n=12
 * 94% over the 50-seed holdout alone (it never had a 1-30 run), n=15 80% and n=20 97% over the
 * first 30 seeds alone (neither had a holdout run) — so there is nothing to be gained by
 * hunting for whichever small n happens to score highest on these particular 80 seeds. n = 10 is
 * kept because it sits solidly inside that band and is the planning-step count most reproductions of
 * Figures 8.4 and 8.5 use; as with alpha above, the book does not state one for these experiments.
 *
 * Note for anyone reading the branch history: the "n = 5 dead zone where Dyna-Q+ earns no reward at
 * all on the blocking maze" that an earlier version of this comment described at length was an
 * artefact of alpha = 0.1, not a property of small n. At alpha = 1.0, n = 5, Dyna-Q+'s mean
 * cumulative reward on the blocking maze is 123 against plain Dyna-Q's 74; at alpha = 0.1, n = 5 it
 * was 2 against 42. The dead zone was the step size all along.
 */
export const CHANGING_MAZE_CONFIG: DynaConfig = {
  planningSteps: 10,
  alpha: 1,
  gamma: GAMMA,
  epsilon: 0.1,
  kappa: 0,
};

/** The exploration-bonus weight section 8.3 quotes. Dyna-Q is the same agent with kappa = 0. */
export const DYNA_PLUS_KAPPA = 0.001;

export interface ModelEntry {
  reward: number;
  nextR: number;
  nextC: number;
}

export interface DynaState {
  /** Q[row][col][action] */
  Q: number[][][];
  /** "r,c,a" -> the transition observed (or seeded, for Dyna-Q+). */
  model: Map<string, ModelEntry>;
  /** "r,c,a" -> the step at which it was last actually taken. Drives Dyna-Q+'s tau. */
  lastTried: Map<string, number>;
  position: [number, number];
  steps: number;
  episode: number;
  stepsThisEpisode: number;
  /** Steps taken in each completed episode, for the Figure 8.2 chart. */
  episodeLengths: number[];
  cumulativeReward: number;
}

export interface DynaDraws {
  /** Compared against epsilon to decide explore vs greedy. */
  explore: number;
  /** Chooses the action when exploring. */
  exploreAction: number;
  /** Breaks ties in the greedy argmax. */
  tieBreak: number;
  /**
   * One uniform per planning step, each indexing into the model's flat (s,a) key list.
   *
   * This is a deliberate simplification of section 8.2 step (f), which samples in two levels —
   * `S <- random previously observed state; A <- random action previously taken in S`. Sampling one
   * uniform over the flattened key list instead weights each *state* by how many of its actions
   * have been tried, so planning leans toward heavily-explored cells rather than spreading evenly
   * over visited states. What that trades away is a slightly less uniform sweep of the model early
   * in a run, when some cells have one recorded action and others have four; it never plans a
   * transition the model has not recorded. For Dyna-Q+ the difference is exactly nil, because the
   * seeding below gives every visited state all four entries, and uniform-over-pairs is then
   * identical to uniform-over-states then uniform-over-4. It is kept because one draw per planning
   * step keeps `drawDyna` a fixed-length array, which is what lets `dynaStep` be replayed
   * byte-for-byte by a React state updater.
   */
  planning: readonly number[];
}

export interface DynaStepResult {
  state: DynaState;
  /** Cells that received a planning backup this step, for the live view to highlight. */
  plannedCells: [number, number][];
}

export function stateActionKey(r: number, c: number, action: number): string {
  return `${cellKey(r, c)},${action}`;
}

function parseStateActionKey(key: string): { r: number; c: number; action: number } {
  const [r, c, action] = key.split(',').map(Number);
  return { r, c, action };
}

/**
 * The `"r,c"` cells that appear anywhere in a model — every lab that draws the maze tints the
 * cells the agent's model has learned something about, and `stateActionKey`'s `"r,c,a"` encoding
 * is this module's business, not something a component should be parsing itself.
 */
export function modelCellKeys(model: ReadonlyMap<string, ModelEntry>): Set<string> {
  const seen = new Set<string>();
  for (const key of model.keys()) {
    const { r, c } = parseStateActionKey(key);
    seen.add(cellKey(r, c));
  }
  return seen;
}

function zeroQ(layout: MazeLayout): number[][][] {
  return Array.from({ length: layout.rows }, () =>
    Array.from({ length: layout.cols }, () => Array(NUM_ACTIONS).fill(0))
  );
}

export function createDynaState(layout: MazeLayout, _config: DynaConfig): DynaState {
  return {
    Q: zeroQ(layout),
    model: new Map(),
    lastTried: new Map(),
    position: [layout.start[0], layout.start[1]],
    steps: 0,
    episode: 0,
    stepsThisEpisode: 0,
    episodeLengths: [],
    cumulativeReward: 0,
  };
}

/** Build one step's worth of random numbers. Call this in an event handler, not in a reducer. */
export function drawDyna(config: DynaConfig, rng: Rng = Math.random): DynaDraws {
  return {
    explore: rng(),
    exploreAction: rng(),
    tieBreak: rng(),
    planning: Array.from({ length: config.planningSteps }, () => rng()),
  };
}

function chooseAction(Q: number[][][], r: number, c: number, config: DynaConfig, draws: DynaDraws) {
  if (draws.explore < config.epsilon) {
    return Math.min(NUM_ACTIONS - 1, Math.floor(draws.exploreAction * NUM_ACTIONS));
  }
  // Ties broken at random: an all-zero table would otherwise always pick "up".
  return argmaxTiesFromDraw(Q[r][c], draws.tieBreak);
}

/** One-step Q-learning backup, applied in place to an already-copied table. */
function backup(
  Q: number[][][],
  r: number,
  c: number,
  action: number,
  reward: number,
  nextR: number,
  nextC: number,
  done: boolean,
  config: DynaConfig
) {
  // Q of a terminal state is 0 by definition, so the target is just the reward.
  const bootstrap = done ? 0 : Math.max(...Q[nextR][nextC]);
  Q[r][c][action] += config.alpha * (reward + config.gamma * bootstrap - Q[r][c][action]);
}

export function dynaStep(
  state: DynaState,
  layout: MazeLayout,
  config: DynaConfig,
  draws: DynaDraws
): DynaStepResult {
  const Q = state.Q.map(row => row.map(cell => [...cell]));
  const model = new Map(state.model);
  const lastTried = new Map(state.lastTried);

  const [r, c] = state.position;
  const afterSwitch =
    layout.switchAtStep !== undefined && state.steps >= layout.switchAtStep;

  // 1. Act, and learn directly from the real transition.
  const action = chooseAction(Q, r, c, config, draws);
  const next = stepMaze(layout, r, c, action, afterSwitch);
  backup(Q, r, c, action, next.reward, next.r, next.c, next.done, config);

  const steps = state.steps + 1;

  // 2. Update the model with what actually happened.
  const key = stateActionKey(r, c, action);
  model.set(key, { reward: next.reward, nextR: next.r, nextC: next.c });
  lastTried.set(key, steps);

  // Dyna-Q+ additionally considers actions it has never tried from a visited state, modelling
  // them as self-loops with zero reward. Without this it can never be curious about them: an
  // untried (s,a) would not be in the model, so planning could never draw it, so the kappa*sqrt(tau)
  // bonus would never be applied to it and the agent would only ever re-check transitions it had
  // already taken. This branch is what makes the staleness bonus an exploration mechanism rather
  // than just a re-verification one — see the "seeds untried actions" tests in dyna.test.ts.
  if (config.kappa > 0) {
    for (let a = 0; a < NUM_ACTIONS; a++) {
      const seedKey = stateActionKey(r, c, a);
      if (!model.has(seedKey)) {
        model.set(seedKey, { reward: 0, nextR: r, nextC: c });
      }
    }
  }

  // 3. Plan: replay remembered transitions.
  const plannedCells: [number, number][] = [];
  const keys = [...model.keys()];
  if (keys.length > 0) {
    for (const draw of draws.planning) {
      const planKey = keys[Math.min(keys.length - 1, Math.floor(draw * keys.length))];
      const entry = model.get(planKey)!;
      const from = parseStateActionKey(planKey);

      // Dyna-Q+ pays a bonus for staleness, so long-untouched transitions become attractive
      // to re-check. tau is the number of steps since this (s,a) was last actually taken.
      let reward = entry.reward;
      if (config.kappa > 0) {
        const tau = steps - (lastTried.get(planKey) ?? 0);
        reward += config.kappa * Math.sqrt(tau);
      }

      const done = isGoal(layout, entry.nextR, entry.nextC);
      backup(Q, from.r, from.c, from.action, reward, entry.nextR, entry.nextC, done, config);
      plannedCells.push([from.r, from.c]);
    }
  }

  // 4. Advance, resetting on episode end.
  const stepsThisEpisode = state.stepsThisEpisode + 1;
  const finished = next.done;

  return {
    state: {
      Q,
      model,
      lastTried,
      position: finished ? [layout.start[0], layout.start[1]] : [next.r, next.c],
      steps,
      episode: state.episode + (finished ? 1 : 0),
      stepsThisEpisode: finished ? 0 : stepsThisEpisode,
      episodeLengths: finished
        ? [...state.episodeLengths, stepsThisEpisode]
        : state.episodeLengths,
      cumulativeReward: state.cumulativeReward + next.reward,
    },
    plannedCells,
  };
}

/**
 * Run whole episodes, returning the steps each took. Used by the Figure 8.2 chart.
 *
 * With a `maxStepsPerEpisode` tight enough for the guard to fire, `episodes` counts loop
 * iterations, not completed episodes: one long episode that gets chunked by the guard spans
 * several entries in the returned array before it actually finishes, each holding the steps taken
 * in that chunk rather than the episode's eventual total. See the comment in the loop below.
 */
export function runDynaEpisodes(
  layout: MazeLayout,
  config: DynaConfig,
  episodes: number,
  seed: number,
  maxStepsPerEpisode = 5000
): { stepsPerEpisode: number[] } {
  const rng = seededRng(seed);
  let state = createDynaState(layout, config);
  const stepsPerEpisode: number[] = [];

  while (stepsPerEpisode.length < episodes) {
    const before = state.episode;
    let guard = 0;
    while (state.episode === before && guard < maxStepsPerEpisode) {
      state = dynaStep(state, layout, config, drawDyna(config, rng)).state;
      guard++;
    }
    // The episode's true length is the entry the agent just appended. If the guard fired first the
    // episode is still running, so report the steps actually taken and let the next iteration carry
    // it on — indexing episodeLengths by output position would drift out of alignment from here.
    stepsPerEpisode.push(
      state.episode === before ? guard : state.episodeLengths[state.episode - 1]
    );
  }

  return { stepsPerEpisode };
}

/**
 * Mean curve over independent seeds. A single Dyna run is far too noisy to compare settings,
 * which is why Figure 8.2 is an average.
 */
export function runDynaAveraged(
  layout: MazeLayout,
  config: DynaConfig,
  episodes: number,
  runs: number
): { stepsPerEpisode: number[] } {
  const stepsPerEpisode = new Array<number>(episodes).fill(0);

  for (let run = 0; run < runs; run++) {
    const result = runDynaEpisodes(layout, config, episodes, 5000 + run * 7919);
    for (let ep = 0; ep < episodes; ep++) {
      stepsPerEpisode[ep] += result.stepsPerEpisode[ep] / runs;
    }
  }

  return { stepsPerEpisode };
}


import {
  GAMMA,
  NUM_ACTIONS,
  cellKey,
  isGoal,
  stepMaze,
  type MazeLayout,
} from './maze';
import { seededRng, type Rng } from './random';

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
 * Planning steps used for the changing-maze labs (Examples 8.2 and 8.3).
 *
 * The book does not state this value in a form I could rely on, so it was determined empirically
 * by sweeping candidate values and measuring, across many seeds, how often Dyna-Q+ (kappa = 0.001)
 * discovers the Example 8.3 shortcut and how often it actually recovers a working policy on the
 * Example 8.2 blocking maze, compared with plain Dyna-Q. See dyna.test.ts, which fails if either
 * separation stops holding.
 *
 * The naive answer — the smallest n that makes Dyna-Q+ find the shortcut reliably — is as low as
 * n=2: the untried-action bonus only has to beat plain epsilon-greedy's background luck, which it
 * does easily. But at low n the exploration bonus outruns real experience: with few planning
 * backups per step, the kappa*sqrt(tau) reward for a long-untried action can inflate its Q-value
 * (via self-loop bootstrapping) faster than genuine goal-reaching value propagates, and the agent
 * never settles into a real policy at all — at n=5 it earned zero reward in 3000 blocking-maze
 * steps on every seed tried, i.e. it never once reached the goal. More planning steps let real
 * experience keep pace with the bonus. A bootstrap over 20 seeds (resampling the committed test's
 * 3-seed comparison 500 times) put the blocking-maze recovery check's pass rate at 47% at n=20,
 * 54% at n=30, then 100% at n=35 and 98% at n=40 — so 35 is the smallest value with a reliable
 * (not just lucky) margin, not merely the smallest that happens to pass once.
 */
export const SHORTCUT_PLANNING_STEPS = 35;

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
  /** One uniform per planning step, each indexing into the model's key list. */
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

/**
 * argmax with ties broken uniformly using a single pre-drawn uniform.
 *
 * `argmaxRandomTies` in random.ts consumes one draw per tie via reservoir sampling, which needs a
 * live generator. `dynaStep` must be idempotent — a React state updater may replay the same draws —
 * so ties are collected and indexed with one number instead.
 */
function argmaxOneDraw(values: readonly number[], tieBreak: number): number {
  let best = -Infinity;
  for (const v of values) if (v > best) best = v;
  const ties: number[] = [];
  for (let i = 0; i < values.length; i++) if (values[i] === best) ties.push(i);
  return ties[Math.min(ties.length - 1, Math.floor(tieBreak * ties.length))];
}

function chooseAction(Q: number[][][], r: number, c: number, config: DynaConfig, draws: DynaDraws) {
  if (draws.explore < config.epsilon) {
    return Math.min(NUM_ACTIONS - 1, Math.floor(draws.exploreAction * NUM_ACTIONS));
  }
  // Ties broken at random: an all-zero table would otherwise always pick "up".
  return argmaxOneDraw(Q[r][c], draws.tieBreak);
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
  // them as self-loops with zero reward. Without this it can never be curious about them.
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

/** Run whole episodes, returning the steps each took. Used by the Figure 8.2 chart. */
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


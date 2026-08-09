import { seededRng } from '../rl/random';
import * as gw from '../rl/gridworld';
import * as cliff from '../rl/cliff';
import * as maze from '../rl/maze';
import * as baird from '../rl/baird';
import { getFeatures, predict, trueFn } from '../rl/approx';

/**
 * A plate for each chapter: a scalar field the chapter's own mathematics produces, screened as a
 * halftone and printed at the head of the chapter.
 *
 * The rule is that no field is invented. Every one of these runs the algorithm the chapter is
 * about — value iteration, Q-learning on the cliff, semi-gradient TD on Baird's counterexample —
 * and the plate is whatever came out. That is what makes it ornament the design permits: coral is
 * for data, and this is data.
 *
 * Each field keeps its own shape rather than being resampled to a common one, so a plate is
 * literally the dimensions of its problem: the cliff is 4x12 because the cliff is 4x12, and Baird's
 * is 8 weights across 90 updates because that is what diverging looks like. The renderer fits
 * whatever it is given into the same box.
 *
 * Everything here is deterministic. Seeded where it is stochastic, and computed once per chapter on
 * first use — the chapter template is a lazy chunk, so an unopened chapter costs nothing at all.
 */

export type Field = number[][];

/** Rescales to 0..1 so the screen can map a field to dot radii without knowing its units. */
function normalise(field: Field): Field {
  const flat = field.flat().filter(Number.isFinite);
  const lo = Math.min(...flat);
  const hi = Math.max(...flat);
  const span = hi - lo || 1;
  return field.map(row => row.map(v => (Number.isFinite(v) ? (v - lo) / span : 0)));
}

/**
 * Chapter 1 — the posterior over an arm's value, sharpening.
 *
 * Rows are the value axis from 0 to 1, columns are pulls. Each column is the Beta density that a
 * Bernoulli arm with p = 0.7 induces after that many pulls, which is the whole argument of the
 * chapter in one picture: the estimate does not merely move toward the truth, it becomes certain.
 */
function bandits(): Field {
  const P = 0.7;
  const COLUMNS = 44;
  const ROWS = 28;
  const rng = seededRng(7);

  /**
   * Pulls are spaced geometrically, not evenly.
   *
   * A Beta posterior's width falls off as 1/√n, so on a linear axis almost all of the collapse
   * happens in the first few columns and the remaining four-fifths of the plate is a straight line —
   * which is exactly what the first version printed. Doubling roughly every eleven columns spends
   * the width on the part that is changing, and the shape becomes the funnel the chapter is about.
   */
  const pullsAt = (column: number) => Math.round(2 * 1.15 ** column);

  let hits = 0;
  let misses = 0;
  let pulled = 0;
  const columns: number[][] = [];

  for (let t = 0; t < COLUMNS; t++) {
    for (let pull = pulled; pull < pullsAt(t); pull++) {
      if (rng() < P) hits++;
      else misses++;
    }
    pulled = Math.max(pulled, pullsAt(t));

    const a = hits + 1;
    const b = misses + 1;
    columns.push(
      Array.from({ length: ROWS }, (_, r) => {
        const x = (r + 0.5) / ROWS;
        // Log density, then exponentiated per column — a Beta with a few hundred observations
        // overflows a double long before the plate runs out of width.
        const logDensity = (a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x);
        return logDensity;
      })
    );
  }

  // Per column, because the density's peak grows by orders of magnitude as the posterior sharpens
  // and the last columns would otherwise be the only thing on the plate. Subtracting the column's
  // own maximum in log space is that same normalisation, done where it cannot overflow.
  const scaled = columns.map(col => {
    const peak = Math.max(...col);
    return col.map(v => Math.exp(v - peak));
  });

  return Array.from({ length: ROWS }, (_, r) => scaled.map(col => col[r]));
}

/**
 * The 5x5 board's value field over sweeps: one row per state, one column per sweep.
 *
 * The board itself is only 25 squares, which as a plate is 25 dots and not much of a picture. Its
 * *history* is 25 by 48, and it is also the more honest subject — these two chapters are about a
 * value function being computed, and the interesting thing is the information moving backward from
 * the goal, one sweep at a time, which a snapshot of the answer cannot show.
 */
function gridworldHistory(sweeps: number, greedy: boolean): Field {
  let values = gw.initValues();
  const history: number[][] = [];

  for (let sweep = 0; sweep < sweeps; sweep++) {
    const next = values.map(row => row.slice());
    for (let r = 0; r < gw.ROWS; r++) {
      for (let c = 0; c < gw.COLS; c++) {
        if (!gw.isDecisionState(r, c)) continue;
        const actions = Array.from({ length: gw.NUM_ACTIONS }, (_, a) =>
          gw.actionValue(values, r, c, a)
        );
        // The one line that separates the two chapters: the max is optimality, the mean is the
        // value of behaving uniformly at random.
        next[r][c] = greedy
          ? Math.max(...actions)
          : actions.reduce((sum, q) => sum + q, 0) / actions.length;
      }
    }
    values = next;
    history.push(values.flat());
  }

  /**
   * Walls and the goal are blanked rather than printed. Neither is ever swept, so both sit at the
   * zero `initValues` handed out — and a zero printed beside real values is not a small value, it
   * is a value that does not exist.
   */
  return Array.from({ length: gw.ROWS * gw.COLS }, (_, state) => {
    const r = Math.floor(state / gw.COLS);
    const c = state % gw.COLS;
    if (!gw.isDecisionState(r, c)) return history.map(() => NaN);
    return history.map(sweep => sweep[state]);
  });
}

/** Chapter 2 — the uniform random policy's values arriving, sweep by sweep. */
const mdps = () => gridworldHistory(48, false);

/** Chapter 3 — the same board under a max instead of a mean. It fills faster and reaches higher. */
const dp = () => gridworldHistory(48, true);

/**
 * Chapter 4 — the same value function again, this time averaged from sampled episodes.
 *
 * One row per state, one column per batch of episodes, so the plate is the estimate arriving the
 * way Monte Carlo actually delivers it: not a clean wave from the goal outward, but every state at
 * once, roughly right early and still grainy late. That contrast with chapter 3's plate is the
 * chapter's own argument about what sampling costs.
 */
function mc(): Field {
  const rng = seededRng(11);
  const BATCHES = 48;
  const PER_BATCH = 40;

  const totals = Array<number>(gw.ROWS * gw.COLS).fill(0);
  const counts = Array<number>(gw.ROWS * gw.COLS).fill(0);
  const history: number[][] = [];

  for (let batch = 0; batch < BATCHES; batch++) {
    for (let episode = 0; episode < PER_BATCH; episode++) {
      let r = Math.floor(rng() * gw.ROWS);
      let c = Math.floor(rng() * gw.COLS);
      if (!gw.isDecisionState(r, c)) continue;

      const visited: number[] = [];
      let returned = 0;
      let discount = 1;

      for (let step = 0; step < 60; step++) {
        visited.push(r * gw.COLS + c);
        const action = Math.floor(rng() * gw.NUM_ACTIONS);
        const [nr, nc] = gw.nextState(r, c, action);
        returned += discount * gw.rewardFor(nr, nc);
        discount *= gw.GAMMA;
        r = nr;
        c = nc;
        if (!gw.isDecisionState(r, c)) break;
      }

      // Every-visit, which is the simpler of the two and converges to the same place.
      for (const state of visited) {
        totals[state] += returned;
        counts[state] += 1;
      }
    }

    history.push(totals.map((sum, i) => (counts[i] ? sum / counts[i] : NaN)));
  }

  return Array.from({ length: gw.ROWS * gw.COLS }, (_, state) =>
    history.map(batchValues => batchValues[state])
  );
}

/**
 * Chapter 5 — Q-learning on the cliff, printed as the best action value in each square.
 *
 * The cliff itself comes out as the dark band along the bottom, which is the figure the chapter is
 * built around: the optimal path runs directly alongside the drop.
 */
function td(): Field {
  const rng = seededRng(5);
  const q = cliff.initQ();
  const EPSILON = 0.1;
  const ALPHA = 0.5;
  const GAMMA = 1;

  for (let episode = 0; episode < 600; episode++) {
    let [r, c] = cliff.START;

    for (let step = 0; step < 200; step++) {
      const here = q[r][c];
      const action = rng() < EPSILON ? Math.floor(rng() * 4) : here.indexOf(Math.max(...here));

      const outcome = cliff.stepEnv(r, c, action);
      const target = outcome.done
        ? outcome.reward
        : outcome.reward + GAMMA * Math.max(...q[outcome.r][outcome.c]);
      q[r][c][action] += ALPHA * (target - q[r][c][action]);

      r = outcome.r;
      c = outcome.c;
      if (outcome.done) break;
    }
  }

  // Same blanking, same reason: the agent never acts from the cliff or from the goal, so those
  // entries are still their initial zero — which normalised to the largest dots on the plate and
  // printed the drop as the best place on the board.
  return q.map((row, r) =>
    row.map((actions, c) =>
      cliff.isCliff(r, c) || cliff.isGoal(r, c) ? NaN : Math.max(...actions)
    )
  );
}

/**
 * Chapter 6 — the maze's optimal value field, γ^d by breadth-first search from the goal.
 *
 * Planning is the chapter where the agent gets to use a model, and this is exactly what having one
 * buys: the answer everywhere at once, rather than only along the paths experience happened to take.
 */
function planning(): Field {
  const layout = maze.DYNA_MAZE;
  const distance = Array.from({ length: maze.ROWS }, () => Array<number>(maze.COLS).fill(Infinity));

  let frontier: [number, number][] = [];
  for (let r = 0; r < maze.ROWS; r++) {
    for (let c = 0; c < maze.COLS; c++) {
      if (maze.isGoal(layout, r, c)) {
        distance[r][c] = 0;
        frontier.push([r, c]);
      }
    }
  }

  let d = 0;
  while (frontier.length > 0) {
    const next: [number, number][] = [];
    d += 1;
    for (const [r, c] of frontier) {
      for (const [dr, dc] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ]) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nc < 0 || nr >= maze.ROWS || nc >= maze.COLS) continue;
        if (maze.isWall(layout, nr, nc, false)) continue;
        if (distance[nr][nc] <= d) continue;
        distance[nr][nc] = d;
        next.push([nr, nc]);
      }
    }
    frontier = next;
  }

  return distance.map(row => row.map(v => (Number.isFinite(v) ? maze.GAMMA ** v : 0)));
}

/**
 * Chapter 7 — a linear approximator learning a function it cannot represent exactly.
 *
 * Rows are passes over the data, columns are the domain, and the value is the absolute error. The
 * plate is therefore the error surface collapsing: dense at the top, and never quite empty at the
 * bottom, which is the chapter's point about what approximation costs.
 */
function fa(): Field {
  const BASIS = 'fourier' as const;
  const COMPLEXITY = 6;
  const COLUMNS = 48;
  const PASSES = 24;
  const ALPHA = 0.02;

  const xs = Array.from({ length: COLUMNS }, (_, i) => (i + 0.5) / COLUMNS);
  let weights = Array<number>(getFeatures(0, BASIS, COMPLEXITY).length).fill(0);
  const rows: number[][] = [];

  for (let pass = 0; pass < PASSES; pass++) {
    for (const x of xs) {
      const features = getFeatures(x, BASIS, COMPLEXITY);
      const error = trueFn(x) - predict(x, weights, BASIS, COMPLEXITY);
      weights = weights.map((w, i) => w + ALPHA * error * features[i]);
    }
    rows.push(xs.map(x => Math.abs(trueFn(x) - predict(x, weights, BASIS, COMPLEXITY))));
  }

  return rows;
}

/**
 * Chapter 8 — Baird's counterexample, diverging.
 *
 * Rows are the eight weights, columns are updates, and the value is each weight's magnitude. The
 * plate fills from left to right and never settles, which is the entire content of the chapter:
 * bootstrapping, off-policy sampling and function approximation together do not merely converge
 * slowly, they leave.
 */
function triad(): Field {
  const rng = seededRng(3);
  let weights = [...baird.INITIAL_WEIGHTS];
  const UPDATES = 90;
  const rows: number[][] = [];

  for (let step = 0; step < UPDATES; step++) {
    // Behaviour picks the solid action rarely; the target policy always takes it. That mismatch is
    // the off-policy ingredient, and the importance ratio below is what it costs.
    const state = Math.floor(rng() * (baird.NUM_STATES - 1));
    const solid = rng() < baird.BEHAVIOUR_SOLID_PROB;
    const next = solid ? baird.SOLID_TARGET : Math.floor(rng() * (baird.NUM_STATES - 1));
    const ratio = solid ? 1 / baird.BEHAVIOUR_SOLID_PROB : 0;

    if (ratio > 0) {
      const features = baird.features(state, 'aliased');
      const error =
        0 +
        baird.GAMMA * baird.value(weights, next, 'aliased') -
        baird.value(weights, state, 'aliased');
      weights = weights.map((w, i) => w + baird.ALPHA * ratio * error * features[i]);
    }

    rows.push(weights.map(Math.abs));
  }

  // Transposed so a weight is a row and time runs across the plate.
  return Array.from({ length: baird.NUM_WEIGHTS }, (_, i) => rows.map(row => row[i]));
}

/**
 * Chapter 9 — eligibility traces decaying.
 *
 * Rows are states, columns are time. A visit sets a trace to one and every step multiplies what is
 * there by γλ, so the plate is a staircase of comet tails — which is what the mechanism is.
 */
function traces(): Field {
  const STATES = 16;
  const STEPS = 48;
  const DECAY = 0.92;
  const rng = seededRng(13);

  const field = Array.from({ length: STATES }, () => Array<number>(STEPS).fill(0));
  let at = 0;

  for (let t = 0; t < STEPS; t++) {
    for (let s = 0; s < STATES; s++) {
      const carried = t > 0 ? field[s][t - 1] * DECAY : 0;
      field[s][t] = s === at ? 1 : carried;
    }
    // A mostly-forward walk, so the tails lean the way an episode runs.
    at = Math.min(STATES - 1, at + (rng() < 0.82 ? 1 : 0));
  }

  return field;
}

/**
 * Chapter 10 — the return surface over a two-parameter softmax policy.
 *
 * Two actions worth 1 and 0, chosen by a softmax over two parameters, so the expected return is
 * σ(θ₁ − θ₂). The plate is the landscape a policy gradient climbs, and its flat corners are the
 * saturation the chapter warns about: where the surface is level, the gradient has nothing to say.
 */
function pg(): Field {
  const ROWS = 24;
  const COLUMNS = 40;

  return Array.from({ length: ROWS }, (_, r) =>
    Array.from({ length: COLUMNS }, (_, c) => {
      const theta1 = (c / (COLUMNS - 1)) * 8 - 4;
      const theta2 = (r / (ROWS - 1)) * 8 - 4;
      return 1 / (1 + Math.exp(-(theta1 - theta2)));
    })
  );
}

const GENERATORS: Record<string, () => Field> = {
  bandits,
  mdps,
  dp,
  mc,
  td,
  planning,
  fa,
  triad,
  traces,
  pg,
};

const cache = new Map<string, Field | null>();

/** The chapter's plate, computed once. `null` for a chapter that has no field defined. */
export function plateFor(moduleId: string): Field | null {
  if (!cache.has(moduleId)) {
    const make = GENERATORS[moduleId];
    cache.set(moduleId, make ? normalise(make()) : null);
  }
  return cache.get(moduleId) ?? null;
}

export const PLATE_IDS = Object.keys(GENERATORS);

import { seededRng, type Rng } from './random';

/**
 * Chapter 7 — n-step bootstrapping, on the 19-state random walk of Example 7.1.
 *
 * The chapter's claim is that one-step TD and Monte Carlo are the two ends of one dial and that the
 * interior of the range beats both ends. That is a claim about a measurement, so it needs a problem
 * where the answer is known exactly and the only thing varying is n.
 *
 * The 19-state walk is that problem. Nineteen states in a row, a coin flip at each one, a terminal
 * on either side paying -1 and +1, and every other reward zero. Its true values are linear in the
 * position, which the suite checks against the Bellman equation rather than against this comment —
 * so the error this module reports is error against the answer, not against another estimate.
 */

export const NUM_STATES = 19;
/** The middle state, where every episode begins. */
export const START = (NUM_STATES - 1) / 2;
/** Undiscounted, as the example is: the walk terminates on its own and every episode is finite. */
export const GAMMA = 1;

/**
 * The true state values.
 *
 * Linear from -0.9 to +0.9 across the row. That is not an approximation of the answer, it is the
 * answer: for a symmetric walk the value of a state is the probability of reaching the right
 * terminal minus the probability of reaching the left one, and for a fair walk on a line that
 * probability is linear in the distance between the two ends.
 */
export const TRUE_VALUES: readonly number[] = Array.from(
  { length: NUM_STATES },
  (_, i) => (2 * (i + 1)) / (NUM_STATES + 1) - 1
);

/** Root mean squared error across the whole row, which is the figure the chapter plots. */
export function rmsError(values: readonly number[]): number {
  let total = 0;
  for (let i = 0; i < NUM_STATES; i++) {
    const gap = values[i] - TRUE_VALUES[i];
    total += gap * gap;
  }
  return Math.sqrt(total / NUM_STATES);
}

/** The two payouts, named because the narrative states them and the suite checks it against these. */
export const LEFT_REWARD = -1;
export const RIGHT_REWARD = 1;

/** Off the left end pays -1, off the right pays +1, every step in between pays nothing. */
function walk(state: number, rng: Rng): { next: number; reward: number; terminal: boolean } {
  const next = rng() < 0.5 ? state - 1 : state + 1;
  if (next < 0) return { next, reward: LEFT_REWARD, terminal: true };
  if (next >= NUM_STATES) return { next, reward: RIGHT_REWARD, terminal: true };
  return { next, reward: 0, terminal: false };
}

/**
 * One episode of n-step TD, applied in place.
 *
 * Written as the book writes it, with the tail index tau trailing t by n, because the alternative —
 * collecting the whole episode first and then sweeping it — would quietly turn this into an offline
 * method and hide the one cost n-step methods actually have. The delay is the point: an update for
 * the state at tau cannot be made until the walk has taken n more steps, which is exactly what
 * eligibility traces exist to avoid paying.
 */
export function nStepTdEpisode(values: number[], n: number, alpha: number, rng: Rng): void {
  const states: number[] = [START];
  // Rewards are 1-indexed against `states` the way the book indexes them: rewards[t] arrives on the
  // transition out of states[t - 1].
  const rewards: number[] = [0];

  let terminalAt = Number.POSITIVE_INFINITY;
  let t = 0;

  for (;;) {
    if (t < terminalAt) {
      const { next, reward, terminal } = walk(states[t], rng);
      states.push(next);
      rewards.push(reward);
      if (terminal) terminalAt = t + 1;
    }

    const tau = t - n + 1;
    if (tau >= 0) {
      // The n rewards actually seen, or however many are left if the episode ended sooner.
      let target = 0;
      const last = Math.min(tau + n, terminalAt);
      for (let i = tau + 1; i <= last; i++) {
        target += GAMMA ** (i - tau - 1) * rewards[i];
      }
      // The bootstrap, and only when there is a non-terminal state to bootstrap from. A terminal
      // state's value is zero by definition, so adding a term for it would credit a future that
      // does not exist — the same bug the one-step chapter warns about, n steps out.
      if (tau + n < terminalAt) target += GAMMA ** n * values[states[tau + n]];

      values[states[tau]] += alpha * (target - values[states[tau]]);
    }

    if (tau === terminalAt - 1) break;
    t += 1;
  }
}

/**
 * Mean RMS error over the first `episodes` episodes, averaged over `runs` independent runs.
 *
 * Averaging over episodes rather than reporting the final error is what makes this a measure of
 * early learning, which is the regime the chapter's comparison is about: given a small budget of
 * experience, which n turns it into the most accurate values.
 */
export function meanRmsError(
  n: number,
  alpha: number,
  episodes: number,
  runs: number,
  seed: number
): number {
  const rng = seededRng(seed);
  let total = 0;
  for (let run = 0; run < runs; run++) total += singleRunError(n, alpha, episodes, rng);
  return total / runs;
}

/** One run from scratch: the mean RMS error across its first `episodes` episodes. */
export function singleRunError(n: number, alpha: number, episodes: number, rng: Rng): number {
  const values = new Array<number>(NUM_STATES).fill(0);
  let total = 0;
  for (let episode = 0; episode < episodes; episode++) {
    nStepTdEpisode(values, n, alpha, rng);
    total += rmsError(values);
  }
  return total / episodes;
}

/** The n values the figure plots. Six, because that is how many strokes the palette separates. */
export const N_VALUES: readonly number[] = [1, 2, 4, 8, 16, 32];

/** Step sizes across the whole usable range; above about 1 every method is unstable. */
export const ALPHAS: readonly number[] = Array.from({ length: 21 }, (_, i) => i / 20);

export interface NStepCurve {
  readonly n: number;
  readonly errors: readonly number[];
  /** The step size at which this n did best, which is the number the comparison turns on. */
  readonly bestAlpha: number;
  readonly bestError: number;
}

/** One curve per n: error against step size, which is Figure 7.2. */
export function alphaSweep(
  episodes: number,
  runs: number,
  seed: number,
  ns: readonly number[] = N_VALUES
): NStepCurve[] {
  return ns.map((n, index) => {
    // Each n gets its own seed so the curves are independent runs rather than the same walk
    // replayed, which would make them share their noise and look more separated than they are.
    const errors = ALPHAS.map(alpha => meanRmsError(n, alpha, episodes, runs, seed + index * 1000));
    return summarise(n, errors);
  });
}

function summarise(n: number, errors: readonly number[]): NStepCurve {
  let bestAlpha = ALPHAS[0];
  let bestError = Number.POSITIVE_INFINITY;
  for (let i = 0; i < ALPHAS.length; i++) {
    if (errors[i] < bestError) {
      bestError = errors[i];
      bestAlpha = ALPHAS[i];
    }
  }
  return { n, errors, bestAlpha, bestError };
}

/**
 * The same sweep, accumulated a few runs at a time.
 *
 * A hundred runs across six n and twenty-one step sizes is a few seconds of arithmetic, and doing
 * it in one call would freeze the tab on a figure the reader has only just opened. Accumulating
 * lets the curves come out of the noise while they are watched, which is also the more honest
 * picture: what the figure shows is an average, and at ten runs it visibly is not one yet.
 */
export interface SweepTotals {
  /** Summed per-run errors, indexed [n][alpha]. */
  readonly totals: readonly (readonly number[])[];
  readonly runs: number;
}

export function emptySweep(ns: readonly number[] = N_VALUES): SweepTotals {
  return { totals: ns.map(() => ALPHAS.map(() => 0)), runs: 0 };
}

export function addRuns(
  sweep: SweepTotals,
  batch: number,
  episodes: number,
  seed: number,
  ns: readonly number[] = N_VALUES
): SweepTotals {
  const totals = sweep.totals.map(row => [...row]);

  for (let run = 0; run < batch; run++) {
    // Seeded from the run index, so a given run contributes the same walks however it was batched:
    // two runs then three is the same result as five at once, and the figure cannot depend on how
    // busy the browser was while it filled.
    const index = sweep.runs + run;
    ns.forEach((n, i) => {
      ALPHAS.forEach((alpha, a) => {
        const rng = seededRng(seed + index * 7919 + i * 101 + a);
        totals[i][a] += singleRunError(n, alpha, episodes, rng);
      });
    });
  }

  return { totals, runs: sweep.runs + batch };
}

export function curvesOf(sweep: SweepTotals, ns: readonly number[] = N_VALUES): NStepCurve[] {
  if (sweep.runs === 0) return [];
  return ns.map((n, i) => summarise(n, sweep.totals[i].map(total => total / sweep.runs)));
}

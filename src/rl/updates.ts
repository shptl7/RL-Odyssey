import { gauss, seededRng, type Rng } from './random';

/**
 * Chapter 8.5 — expected updates against sample updates.
 *
 * An expected update sweeps every successor of a state-action pair and produces the exact value
 * under the current estimates. A sample update takes one successor and moves partway toward it.
 * With a branching factor of `b`, the expected update costs about `b` times as much computation,
 * and the chapter's question is which is the better use of a fixed budget.
 *
 * There is no environment here on purpose. This section is about the arithmetic of an update, not
 * about a maze, and the result is a statement about estimating a mean from samples: put a gridworld
 * around it and the machinery is louder than the point.
 *
 * Everything is seeded and pure.
 */

/**
 * RMS error in a pair's value after `t` sample updates, in closed form.
 *
 * The error in the mean of `t` draws from a population of `b` equally likely values with unit
 * variance falls as `sqrt((b-1)/(b*t))` — sampling with replacement, so the `(b-1)/b` is the
 * population variance of a discrete uniform over the `b` successors rather than a finite-population
 * correction.
 *
 * At `t = b`, the computation one expected update costs, this is `sqrt((b-1))/b`, which for b = 100
 * is under a tenth of where it started. That number is the whole argument of the section.
 */
export function analyticSampleError(b: number, t: number): number {
  if (b <= 1) return 0;
  if (t <= 0) return Number.POSITIVE_INFINITY;
  return Math.sqrt((b - 1) / (b * t));
}

/**
 * The same quantity, simulated rather than evaluated.
 *
 * Draws `b` successor values, takes their mean as the truth the expected update would compute
 * exactly, then samples successors with replacement and tracks the running mean's error at every
 * step. Repeated `trials` times and combined in quadrature — this is an RMS error, and averaging
 * `|error|` instead would produce a smaller, different number that no longer matches the closed
 * form the test compares it against.
 */
export function sampleUpdateCurve(
  b: number,
  maxT: number,
  trials: number,
  seed: number
): number[] {
  const squaredError = new Array<number>(maxT).fill(0);
  const rng: Rng = seededRng(seed);

  for (let trial = 0; trial < trials; trial++) {
    // The successors' true values. Unit variance, which is what makes the closed form comparable.
    const successors = Array.from({ length: b }, () => gauss(rng));
    const truth = successors.reduce((sum, v) => sum + v, 0) / b;

    let running = 0;
    for (let t = 0; t < maxT; t++) {
      running += successors[Math.floor(rng() * b)];
      const error = running / (t + 1) - truth;
      squaredError[t] += error * error;
    }
  }

  return squaredError.map(total => Math.sqrt(total / trials));
}

/**
 * The computation one expected update costs, in units of sample updates.
 *
 * It is `b` by definition, and it is a step rather than a curve: there is no such thing as a
 * partial expected update, so before `t = b` the expected update has produced nothing at all and
 * at `t = b` it produces the exact answer. Any figure that draws it as a descending line is drawing
 * something that does not happen.
 */
export function expectedUpdateCost(b: number): number {
  return b;
}

/** The branching factors the chapter's figure uses. */
export const BRANCHING_FACTORS = [2, 10, 100, 200] as const;

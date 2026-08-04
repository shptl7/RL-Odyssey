/** Deterministic RNG utilities, so demos can be reproducible when it matters. */

export type Rng = () => number;

/** mulberry32 — small, fast, good enough for visualisation. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standard normal via Box–Muller. */
export function gauss(rng: Rng = Math.random): number {
  let u = 0;
  while (u === 0) u = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}

/**
 * Gamma(shape, 1) via Marsaglia–Tsang. Runs in constant time, unlike summing
 * `shape` exponentials, which degrades badly once shape grows into the hundreds.
 */
export function sampleGamma(shape: number, rng: Rng = Math.random): number {
  if (shape < 1) {
    // Boost: Gamma(a) = Gamma(a+1) * U^(1/a)
    return sampleGamma(shape + 1, rng) * Math.pow(Math.max(1e-12, rng()), 1 / shape);
  }

  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);

  for (;;) {
    const x = gauss(rng);
    const v = 1 + c * x;
    if (v <= 0) continue;
    const v3 = v * v * v;
    const u = rng();
    if (u < 1 - 0.0331 * x * x * x * x) return d * v3;
    if (Math.log(Math.max(1e-12, u)) < 0.5 * x * x + d * (1 - v3 + Math.log(v3))) return d * v3;
  }
}

/** Beta(alpha, beta) built from two Gammas. Valid for any positive shapes. */
export function sampleBeta(alpha: number, beta: number, rng: Rng = Math.random): number {
  const x = sampleGamma(alpha, rng);
  const y = sampleGamma(beta, rng);
  if (x + y === 0) return 0.5;
  return x / (x + y);
}

/** argmax with ties broken uniformly at random. */
export function argmaxRandomTies(values: readonly number[], rng: Rng = Math.random): number {
  let best = -Infinity;
  let count = 0;
  let chosen = 0;
  // Reservoir sampling over the tied maxima: one pass, no allocation.
  for (let i = 0; i < values.length; i++) {
    if (values[i] > best) {
      best = values[i];
      count = 1;
      chosen = i;
    } else if (values[i] === best) {
      count++;
      if (rng() < 1 / count) chosen = i;
    }
  }
  return chosen;
}

/** Deterministic argmax — use for anything rendered, so it doesn't flicker. */
export function argmax(values: readonly number[]): number {
  let best = 0;
  for (let i = 1; i < values.length; i++) {
    if (values[i] > values[best]) best = i;
  }
  return best;
}

/**
 * argmax with ties broken uniformly using a single pre-drawn uniform `u`, rather than consuming
 * one draw per tie the way `argmaxRandomTies` does.
 *
 * `argmaxRandomTies`'s reservoir sampling needs a live generator — it draws again every time it
 * meets a new tie. That works fine for a caller that owns an RNG outright, but not for one that
 * must be idempotent: `dynaStep` (src/rl/dyna.ts) may be invoked more than once per dispatch by a
 * React state updater, and a function that pulled its own randomness from a generator each time
 * it ran would silently replay a different trajectory the second time. Taking one already-drawn
 * uniform as data instead sidesteps that: the same `u` always lands on the same tie.
 */
export function argmaxTiesFromDraw(values: readonly number[], u: number): number {
  let best = -Infinity;
  for (const v of values) if (v > best) best = v;
  const ties: number[] = [];
  for (let i = 0; i < values.length; i++) if (values[i] === best) ties.push(i);
  // Clamped: u approaching (or, defensively, reaching) 1 would otherwise index one past the end.
  return ties[Math.min(ties.length - 1, Math.floor(u * ties.length))];
}

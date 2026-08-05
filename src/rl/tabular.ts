import { ACTIONS, NUM_ACTIONS, START, initQ, stepEnv } from './cliff';
import { argmaxRandomTies, seededRng, type Rng } from './random';

export interface RunConfig {
  episodes: number;
  alpha: number;
  gamma: number;
  epsilon: number;
  /** Safety valve: a random early policy can wander for a very long time. */
  maxSteps: number;
  seed: number;
}

export interface RunResult {
  /** Undiscounted sum of rewards per episode. */
  returns: number[];
  /** Steps taken per episode. */
  steps: number[];
}

export const DEFAULT_CONFIG: Omit<RunConfig, 'seed'> = {
  episodes: 200,
  alpha: 0.5,
  gamma: 1.0,
  epsilon: 0.1,
  maxSteps: 1000,
};

/**
 * Exported so SARSA(lambda) in traces.ts can consume random draws in the identical order to
 * runSarsa. That equality is what its lambda = 0 test asserts, and it only holds if both use the
 * same selection routine — argmaxRandomTies consumes a variable number of draws per call.
 */
export function epsilonGreedy(values: readonly number[], epsilon: number, rng: Rng): number {
  if (rng() < epsilon) return Math.floor(rng() * NUM_ACTIONS) % NUM_ACTIONS;
  return argmaxRandomTies(values, rng);
}

/**
 * E_{a'~π}[Q(s',a')] for an ε-greedy π, with the greedy probability shared evenly across
 * tied maxima. This is what makes Expected SARSA *expected* rather than sampled.
 */
function expectedValue(values: readonly number[], epsilon: number): number {
  let best = -Infinity;
  for (const v of values) if (v > best) best = v;

  let tied = 0;
  for (const v of values) if (v === best) tied++;

  const explore = epsilon / values.length;
  const greedy = (1 - epsilon) / tied;

  let sum = 0;
  for (const v of values) {
    sum += (v === best ? explore + greedy : explore) * v;
  }
  return sum;
}

type Algorithm = (cfg: RunConfig) => RunResult;

/** Q-Learning: off-policy, bootstraps from max_a' Q(s',a'). */
export const runQLearning: Algorithm = cfg => {
  const rng = seededRng(cfg.seed);
  const Q = initQ();
  const returns: number[] = [];
  const steps: number[] = [];

  for (let ep = 0; ep < cfg.episodes; ep++) {
    let [r, c] = START;
    let total = 0;
    let t = 0;

    for (; t < cfg.maxSteps; t++) {
      const a = epsilonGreedy(Q[r][c], cfg.epsilon, rng);
      const next = stepEnv(r, c, a);
      total += next.reward;

      // Q of a terminal state is defined to be 0, so the target is just the reward.
      const target = next.done
        ? next.reward
        : next.reward + cfg.gamma * Math.max(...Q[next.r][next.c]);
      Q[r][c][a] += cfg.alpha * (target - Q[r][c][a]);

      r = next.r;
      c = next.c;
      if (next.done) {
        t++;
        break;
      }
    }

    returns.push(total);
    steps.push(t);
  }

  return { returns, steps };
};

/** SARSA: on-policy, bootstraps from the action actually taken next. */
export const runSarsa: Algorithm = cfg => {
  const rng = seededRng(cfg.seed);
  const Q = initQ();
  const returns: number[] = [];
  const steps: number[] = [];

  for (let ep = 0; ep < cfg.episodes; ep++) {
    let [r, c] = START;
    let a = epsilonGreedy(Q[r][c], cfg.epsilon, rng);
    let total = 0;
    let t = 0;

    for (; t < cfg.maxSteps; t++) {
      const next = stepEnv(r, c, a);
      total += next.reward;

      if (next.done) {
        Q[r][c][a] += cfg.alpha * (next.reward - Q[r][c][a]);
        t++;
        break;
      }

      const na = epsilonGreedy(Q[next.r][next.c], cfg.epsilon, rng);
      Q[r][c][a] += cfg.alpha * (next.reward + cfg.gamma * Q[next.r][next.c][na] - Q[r][c][a]);

      r = next.r;
      c = next.c;
      a = na;
    }

    returns.push(total);
    steps.push(t);
  }

  return { returns, steps };
};

/** Expected SARSA: same as SARSA but averages over π(·|s') instead of sampling it. */
export const runExpectedSarsa: Algorithm = cfg => {
  const rng = seededRng(cfg.seed);
  const Q = initQ();
  const returns: number[] = [];
  const steps: number[] = [];

  for (let ep = 0; ep < cfg.episodes; ep++) {
    let [r, c] = START;
    let total = 0;
    let t = 0;

    for (; t < cfg.maxSteps; t++) {
      const a = epsilonGreedy(Q[r][c], cfg.epsilon, rng);
      const next = stepEnv(r, c, a);
      total += next.reward;

      const target = next.done
        ? next.reward
        : next.reward + cfg.gamma * expectedValue(Q[next.r][next.c], cfg.epsilon);
      Q[r][c][a] += cfg.alpha * (target - Q[r][c][a]);

      r = next.r;
      c = next.c;
      if (next.done) {
        t++;
        break;
      }
    }

    returns.push(total);
    steps.push(t);
  }

  return { returns, steps };
};

/**
 * Double Q-Learning (Sutton & Barto §6.7). Two tables; behaviour is ε-greedy on their sum.
 * Each update uses one table to *select* the maximising action and the other to *evaluate*
 * it, which removes the upward bias of a single max.
 */
export const runDoubleQLearning: Algorithm = cfg => {
  const rng = seededRng(cfg.seed);
  const Q1 = initQ();
  const Q2 = initQ();
  const returns: number[] = [];
  const steps: number[] = [];
  const sum: number[] = new Array(NUM_ACTIONS);

  for (let ep = 0; ep < cfg.episodes; ep++) {
    let [r, c] = START;
    let total = 0;
    let t = 0;

    for (; t < cfg.maxSteps; t++) {
      for (let i = 0; i < NUM_ACTIONS; i++) sum[i] = Q1[r][c][i] + Q2[r][c][i];
      const a = epsilonGreedy(sum, cfg.epsilon, rng);

      const next = stepEnv(r, c, a);
      total += next.reward;

      // Pick which table to update; the other one evaluates.
      const updateFirst = rng() < 0.5;
      const active = updateFirst ? Q1 : Q2;
      const other = updateFirst ? Q2 : Q1;

      let target: number;
      if (next.done) {
        target = next.reward;
      } else {
        const best = argmaxRandomTies(active[next.r][next.c], rng);
        target = next.reward + cfg.gamma * other[next.r][next.c][best];
      }
      active[r][c][a] += cfg.alpha * (target - active[r][c][a]);

      r = next.r;
      c = next.c;
      if (next.done) {
        t++;
        break;
      }
    }

    returns.push(total);
    steps.push(t);
  }

  return { returns, steps };
};

export const ALGORITHMS = [
  { id: 'q', name: 'Q-Learning', run: runQLearning, policy: 'Off-policy' },
  { id: 'sarsa', name: 'SARSA', run: runSarsa, policy: 'On-policy' },
  { id: 'expected', name: 'Expected SARSA', run: runExpectedSarsa, policy: 'On-policy*' },
  { id: 'double', name: 'Double Q-Learning', run: runDoubleQLearning, policy: 'Off-policy' },
] as const;

export type AlgorithmId = (typeof ALGORITHMS)[number]['id'];

/** Mean curve over `runs` independent seeds — a single run is far too noisy to compare. */
export function runAveraged(algo: Algorithm, cfg: Omit<RunConfig, 'seed'>, runs: number): RunResult {
  const returns = new Array<number>(cfg.episodes).fill(0);
  const steps = new Array<number>(cfg.episodes).fill(0);

  for (let run = 0; run < runs; run++) {
    const result = algo({ ...cfg, seed: 1000 + run * 7919 });
    for (let ep = 0; ep < cfg.episodes; ep++) {
      returns[ep] += result.returns[ep] / runs;
      steps[ep] += result.steps[ep] / runs;
    }
  }

  return { returns, steps };
}

/** Sanity check used by the UI: the greedy path along the cliff edge returns -13. */
export const OPTIMAL_RETURN = -13;

export { ACTIONS };

import { gauss, seededRng, type Rng } from './random';

/**
 * Chapter 8.6 — trajectory sampling.
 *
 * Given a budget of updates, where should they go? Dynamic programming sweeps every state-action
 * pair equally. The alternative is to follow the agent: simulate trajectories from the start state
 * under the current policy and update whatever they visit, which distributes the effort the way the
 * on-policy distribution does.
 *
 * The book's experiment is on randomly generated MDPs, and it is the right one: on a maze the
 * result would be about the maze. Here every state has two actions, each leading to `b` successors
 * drawn uniformly from the whole state space, with expected rewards drawn from a standard normal
 * and a 0.1 chance of terminating on every transition.
 *
 * Everything is seeded, pure, and evaluated exactly — the value of the start state under the greedy
 * policy is computed by iterative policy evaluation on the known model rather than estimated by
 * rollouts, so the curves are not themselves noisy measurements of a noisy thing.
 */

export const TERMINATION = 0.1;
export const ACTIONS = 2;

export interface RandomMdp {
  readonly states: number;
  readonly branching: number;
  /** `next[s][a]` — the `b` successors of taking `a` in `s`. */
  readonly next: number[][][];
  /** `reward[s][a]` — the expected reward, one draw per pair, as the book specifies. */
  readonly reward: number[][];
}

export function makeRandomMdp(states: number, branching: number, seed: number): RandomMdp {
  const rng: Rng = seededRng(seed);
  const next: number[][][] = [];
  const reward: number[][] = [];

  for (let s = 0; s < states; s++) {
    const perAction: number[][] = [];
    const rewards: number[] = [];
    for (let a = 0; a < ACTIONS; a++) {
      perAction.push(
        Array.from({ length: branching }, () => Math.floor(rng() * states))
      );
      rewards.push(gauss(rng));
    }
    next.push(perAction);
    reward.push(rewards);
  }

  return { states, branching, next, reward };
}

/**
 * One expected update of a single pair: the mean over its successors, with termination folded in.
 *
 * Takes Q and maxes over each successor's own actions, rather than being handed a V built from Q.
 * The first version rebuilt that V on every update, which is O(states) per update — twenty million
 * operations for a thousand-state run, to compute a number that only b of the entries affect.
 */
function expectedUpdate(mdp: RandomMdp, Q: number[][], s: number, a: number): number {
  let total = 0;
  for (const s2 of mdp.next[s][a]) {
    let best = Q[s2][0];
    for (let a2 = 1; a2 < ACTIONS; a2++) if (Q[s2][a2] > best) best = Q[s2][a2];
    total += best;
  }
  // Every transition terminates with probability TERMINATION, and a terminal state is worth zero.
  return mdp.reward[s][a] + (1 - TERMINATION) * (total / mdp.branching);
}

function greedyAction(Q: number[][], s: number): number {
  let best = 0;
  for (let a = 1; a < ACTIONS; a++) if (Q[s][a] > Q[s][best]) best = a;
  return best;
}

/**
 * The start state's value under the greedy policy implied by `Q`, computed exactly.
 *
 * Iterative policy evaluation on the model, which converges quickly because every transition
 * terminates with probability 0.1 — the effective discount is 0.9, so a hundred sweeps is far more
 * than enough for the four decimal places a chart can show.
 */
export function greedyStartValue(mdp: RandomMdp, Q: number[][], sweeps = 60): number {
  const V = new Array<number>(mdp.states).fill(0);

  for (let sweep = 0; sweep < sweeps; sweep++) {
    for (let s = 0; s < mdp.states; s++) {
      const a = greedyAction(Q, s);
      let total = 0;
      for (const s2 of mdp.next[s][a]) total += V[s2];
      V[s] = mdp.reward[s][a] + (1 - TERMINATION) * (total / mdp.branching);
    }
  }

  return V[0];
}

export interface Curve {
  /** Updates performed at each sample point. */
  readonly updates: number[];
  /** Start-state value under the greedy policy at that point. */
  readonly value: number[];
}

function emptyQ(mdp: RandomMdp): number[][] {
  return Array.from({ length: mdp.states }, () => new Array<number>(ACTIONS).fill(0));
}

/**
 * Uniform: sweep every state-action pair in order, over and over.
 *
 * This is dynamic programming's distribution — every pair gets equal attention, including the ones
 * the agent will never reach from the start state, which is exactly the cost the section is about.
 */
export function uniformCurve(mdp: RandomMdp, budget: number, samples: number): Curve {
  const Q = emptyQ(mdp);
  const every = Math.max(1, Math.floor(budget / samples));
  const updates: number[] = [];
  const value: number[] = [];

  let done = 0;
  let s = 0;
  let a = 0;

  while (done < budget) {
    Q[s][a] = expectedUpdate(mdp, Q, s, a);
    done++;

    a++;
    if (a >= ACTIONS) {
      a = 0;
      s = (s + 1) % mdp.states;
    }

    if (done % every === 0) {
      updates.push(done);
      value.push(greedyStartValue(mdp, Q));
    }
  }

  return { updates, value };
}

/**
 * On-policy: walk from the start state under an epsilon-greedy policy, updating what you meet.
 *
 * The trajectory restarts whenever a transition terminates, so the states visited are distributed
 * the way the agent's own behaviour distributes them.
 */
export function onPolicyCurve(
  mdp: RandomMdp,
  budget: number,
  samples: number,
  epsilon: number,
  seed: number
): Curve {
  const rng: Rng = seededRng(seed);
  const Q = emptyQ(mdp);
  const every = Math.max(1, Math.floor(budget / samples));
  const updates: number[] = [];
  const value: number[] = [];

  let done = 0;
  let s = 0;

  while (done < budget) {
    const a = rng() < epsilon ? Math.floor(rng() * ACTIONS) : greedyAction(Q, s);

    Q[s][a] = expectedUpdate(mdp, Q, s, a);
    done++;

    // Follow the transition. A termination sends the trajectory back to the start.
    s = rng() < TERMINATION ? 0 : mdp.next[s][a][Math.floor(rng() * mdp.branching)];

    if (done % every === 0) {
      updates.push(done);
      value.push(greedyStartValue(mdp, Q));
    }
  }

  return { updates, value };
}

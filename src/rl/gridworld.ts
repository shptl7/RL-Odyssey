/**
 * A 5x5 gridworld solved by dynamic programming, as in Sutton & Barto chapter 4.
 *
 * Rewards are attached to the *arriving* state: entering the goal pays +1, every other
 * transition costs -0.04. Bumping into a wall or the boundary leaves you where you are and
 * still costs a step. The goal is terminal, so its value stays 0.
 *
 * Everything here is a pure function of its inputs, which is what lets the component apply a
 * step inside a `setState` updater without side effects.
 */

export const ROWS = 5;
export const COLS = 5;
export const GAMMA = 0.9;
export const STEP_REWARD = -0.04;
export const GOAL_REWARD = 1;
/** Evaluation sweeps per policy-iteration step; textbook PI would iterate to convergence. */
export const EVAL_SWEEPS = 10;
export const CONVERGENCE_THRESHOLD = 0.001;

export const GOAL: readonly [number, number] = [4, 4];
export const WALLS: readonly (readonly [number, number])[] = [
  [1, 1],
  [2, 1],
  [3, 1],
  [1, 3],
];

/** up, right, down, left */
export const ACTIONS: readonly (readonly [number, number])[] = [
  [-1, 0],
  [0, 1],
  [1, 0],
  [0, -1],
];
export const ARROWS = ['↑', '→', '↓', '←'];
export const NUM_ACTIONS = 4;

export type Grid = number[][];
export type Policy = number[][];

export function isWall(r: number, c: number): boolean {
  return WALLS.some(([wr, wc]) => wr === r && wc === c);
}

export function isGoal(r: number, c: number): boolean {
  return r === GOAL[0] && c === GOAL[1];
}

/** States the agent can actually be in and must evaluate. */
export function isDecisionState(r: number, c: number): boolean {
  return !isWall(r, c) && !isGoal(r, c);
}

export function nextState(r: number, c: number, a: number): [number, number] {
  const [dr, dc] = ACTIONS[a];
  const nr = r + dr;
  const nc = c + dc;
  if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS || isWall(nr, nc)) return [r, c];
  return [nr, nc];
}

export function rewardFor(nr: number, nc: number): number {
  return isGoal(nr, nc) ? GOAL_REWARD : STEP_REWARD;
}

/** q(s,a) for the deterministic dynamics: r(s') + γV(s'). */
export function actionValue(values: Grid, r: number, c: number, a: number): number {
  const [nr, nc] = nextState(r, c, a);
  return rewardFor(nr, nc) + GAMMA * values[nr][nc];
}

export function initValues(): Grid {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(0));
}

export function initPolicy(rng: () => number = Math.random): Policy {
  return Array.from({ length: ROWS }, () =>
    Array.from({ length: COLS }, () => Math.floor(rng() * NUM_ACTIONS))
  );
}

/** Deterministic argmax over actions — display and DP both want it stable. */
export function greedyAction(values: Grid, r: number, c: number): number {
  let best = 0;
  let bestVal = actionValue(values, r, c, 0);
  for (let a = 1; a < NUM_ACTIONS; a++) {
    const v = actionValue(values, r, c, a);
    if (v > bestVal) {
      bestVal = v;
      best = a;
    }
  }
  return best;
}

export interface DpState {
  values: Grid;
  policy: Policy;
  iteration: number;
  converged: boolean;
}

export function initDpState(rng: () => number = Math.random): DpState {
  return { values: initValues(), policy: initPolicy(rng), iteration: 0, converged: false };
}

/**
 * One synchronous sweep of value iteration: V(s) ← max_a [r + γV(s')], reading only the
 * previous values, and the greedy policy that falls out of it.
 */
export function valueIterationStep(state: DpState): DpState {
  const values = state.values.map(row => [...row]);
  const policy = state.policy.map(row => [...row]);
  let maxDelta = 0;

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (!isDecisionState(r, c)) continue;

      let bestVal = -Infinity;
      let bestAction = policy[r][c];
      for (let a = 0; a < NUM_ACTIONS; a++) {
        const v = actionValue(state.values, r, c, a);
        if (v > bestVal) {
          bestVal = v;
          bestAction = a;
        }
      }

      values[r][c] = bestVal;
      policy[r][c] = bestAction;
      maxDelta = Math.max(maxDelta, Math.abs(bestVal - state.values[r][c]));
    }
  }

  return {
    values,
    policy,
    iteration: state.iteration + 1,
    converged: maxDelta < CONVERGENCE_THRESHOLD,
  };
}

/** Iterative policy evaluation: V(s) ← r + γV(s') following the given policy. */
export function policyEvaluation(values: Grid, policy: Policy, sweeps: number): Grid {
  let current = values.map(row => [...row]);

  for (let sweep = 0; sweep < sweeps; sweep++) {
    const next = current.map(row => [...row]);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (!isDecisionState(r, c)) continue;
        next[r][c] = actionValue(current, r, c, policy[r][c]);
      }
    }
    current = next;
  }

  return current;
}

export function policyImprovement(values: Grid, policy: Policy): { policy: Policy; stable: boolean } {
  const next = policy.map(row => [...row]);
  let stable = true;

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (!isDecisionState(r, c)) continue;
      const best = greedyAction(values, r, c);
      if (best !== next[r][c]) stable = false;
      next[r][c] = best;
    }
  }

  return { policy: next, stable };
}

/**
 * One step of truncated policy iteration: EVAL_SWEEPS rounds of evaluation, then one round
 * of improvement. Converged means the improvement step changed nothing.
 */
export function policyIterationStep(state: DpState, sweeps = EVAL_SWEEPS): DpState {
  const values = policyEvaluation(state.values, state.policy, sweeps);
  const { policy, stable } = policyImprovement(values, state.policy);
  return { values, policy, iteration: state.iteration + 1, converged: stable };
}

/** Run value iteration to convergence — used by tests and as a reference solution. */
export function solve(maxIterations = 1000): DpState {
  let state: DpState = { values: initValues(), policy: initPolicy(() => 0), iteration: 0, converged: false };
  while (!state.converged && state.iteration < maxIterations) {
    state = valueIterationStep(state);
  }
  return state;
}

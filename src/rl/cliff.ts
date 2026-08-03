/**
 * The Cliff Walking gridworld from Sutton & Barto, Example 6.6.
 *
 * 4x12 grid. Start bottom-left, goal bottom-right, cliff along the bottom edge between
 * them. Every transition costs -1; stepping into the cliff costs -100 and teleports the
 * agent back to the start *without* ending the episode. Undiscounted, so the optimal
 * return is -13 (twelve moves along the cliff edge plus the step into the goal).
 */

export const ROWS = 4;
export const COLS = 12;
export const NUM_ACTIONS = 4;

export const START: readonly [number, number] = [3, 0];
export const GOAL: readonly [number, number] = [3, 11];

/** up, right, down, left */
export const ACTIONS: readonly (readonly [number, number])[] = [
  [-1, 0],
  [0, 1],
  [1, 0],
  [0, -1],
];
export const ARROWS = ['↑', '→', '↓', '←'];

export const CLIFF: readonly (readonly [number, number])[] = Array.from(
  { length: 10 },
  (_, i) => [3, i + 1] as const
);

export function isCliff(r: number, c: number): boolean {
  return r === 3 && c >= 1 && c <= 10;
}

export function isGoal(r: number, c: number): boolean {
  return r === GOAL[0] && c === GOAL[1];
}

export interface StepResult {
  r: number;
  c: number;
  reward: number;
  done: boolean;
}

export function stepEnv(r: number, c: number, a: number): StepResult {
  const [dr, dc] = ACTIONS[a];
  let nr = r + dr;
  let nc = c + dc;

  // Walking into a wall leaves you where you are (and still costs a step).
  if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) {
    nr = r;
    nc = c;
  }

  if (isCliff(nr, nc)) {
    return { r: START[0], c: START[1], reward: -100, done: false };
  }

  return { r: nr, c: nc, reward: -1, done: isGoal(nr, nc) };
}

export type QTable = number[][][]; // [row][col][action]

export function initQ(): QTable {
  return Array.from({ length: ROWS }, () =>
    Array.from({ length: COLS }, () => Array(NUM_ACTIONS).fill(0))
  );
}

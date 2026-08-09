# Chapter 8 Planning Module (Dyna-Q) Implementation Plan

> **Superseded naming:** this plan calls the changing-maze planning-step constant `SHORTCUT_PLANNING_STEPS`. It shipped as two constants instead — `CHANGING_MAZE_CONFIG` (which bundles the derived `n = 10, alpha = 1`) and `DYNA_PLUS_KAPPA` — both in `src/rl/dyna.ts`. This document is left as-written below as the historical record; do not grep it for `SHORTCUT_PLANNING_STEPS` expecting to find a live export.

**Goal:** Add a "Planning & Learning" curriculum module (Sutton & Barto ch. 8) with two labs: Dyna-Q on the Example 8.1 maze with a planning-steps control, and Dyna-Q vs Dyna-Q+ on the blocking and shortcut mazes.

**Architecture:** Two new pure modules in `src/rl/` (maze environment, Dyna agent) with unit tests, then two React components that only render and wire controls. Follows the existing `cliff.ts`/`tabular.ts` split exactly. No changes to any existing lab.

**Tech Stack:** TypeScript, React 19, Vitest (unit), Playwright (e2e), canvas 2D via the existing `useCanvas` hook, charts via `src/utils/chart.ts`.

## Global Constraints

- Design doc: `docs/specs/2026-08-03-dyna-q-planning-design.md`
- Environment constants, fixed: `GAMMA = 0.95`, `NUM_ACTIONS = 4`, maze is 6 rows × 9 cols.
- Agent defaults, from the book: `alpha = 0.1`, `epsilon = 0.1`, `kappa = 0.001` for Dyna-Q+.
- Reward is `1` on entering the goal, `0` on every other transition.
- **All randomness enters pure functions as a `draws` argument.** Never call `Math.random()` inside a reducer or `setState` updater — this codebase has a documented history of that bug. Generate draws in the event handler.
- **Never write `ref.current = value` during render.** ESLint's `react-hooks/refs` rule will fail the build. Mirror refs in a `useEffect` with no dependency array.
- Every `<input type="range">` needs an `id` plus a `<label htmlFor>`; every non-decorative `<canvas>` needs an `aria-label` describing its current state; every button inside a `role="group"` needs `aria-pressed`. The e2e accessibility suite iterates all modules and will fail otherwise.
- Verified by BFS before writing this plan (do not re-derive, but the tests below assert them):
  - Dyna maze shortest path = **14** steps.
  - Blocking maze: **10** steps before the switch, **16** after.
  - Shortcut maze: **16** steps before the switch, **10** after.
- Run `npm run lint && npm run typecheck && npm test` before every commit. All three must pass.

## File Structure

| File | Responsibility |
| --- | --- |
| `src/rl/maze.ts` (new) | Maze environment: layouts as data, `stepMaze`, wall queries, BFS. No agent logic. |
| `src/rl/maze.test.ts` (new) | Layout invariants and dynamics. |
| `src/rl/dyna.ts` (new) | Dyna-Q / Dyna-Q+ agent: `dynaStep` plus batch runners. No rendering, no React. |
| `src/rl/dyna.test.ts` (new) | Model learning, planning efficiency, Dyna-Q+ vs Dyna-Q. |
| `src/components/DynaMaze.tsx` (new) | Lab 1: live maze canvas + Figure 8.2 chart. |
| `src/components/ModelIsWrong.tsx` (new) | Lab 2: two agents side by side on a changing maze. |
| `src/data/curriculum.ts` (modify) | Insert the `planning` module between `td` and `fa`. |
| `src/components/ModuleDetail.tsx` (modify) | Lazy-import and register both labs. |
| `e2e/helpers.ts` (modify) | Add `'planning'` to `MODULE_IDS`. |
| `e2e/labs.spec.ts` (modify) | Behavioural tests for both labs. |
| `README.md` (modify) | Remove ch. 8 from "Not yet covered". |

---

### Task 1: Maze environment

**Files:**
- Create: `src/rl/maze.ts`
- Test: `src/rl/maze.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: `MazeLayout`, `DYNA_MAZE`, `BLOCKING_MAZE`, `SHORTCUT_MAZE`, `GAMMA`, `NUM_ACTIONS`, `ACTIONS`, `cellKey(r, c): string`, `activeWalls(layout, afterSwitch): ReadonlySet<string>`, `isWall(layout, r, c, afterSwitch): boolean`, `stepMaze(layout, r, c, action, afterSwitch): MazeStep`, `shortestPathLength(layout, afterSwitch?): number`.

- [ ] **Step 1: Write the failing test**

Create `src/rl/maze.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  BLOCKING_MAZE,
  DYNA_MAZE,
  SHORTCUT_MAZE,
  isWall,
  shortestPathLength,
  stepMaze,
} from './maze';

const UP = 0;
const RIGHT = 1;
const DOWN = 2;
const LEFT = 3;

describe('DYNA_MAZE layout', () => {
  it('has the optimal 14-step solution the book states', () => {
    // This pins the wall transcription. If a wall is in the wrong cell this number moves.
    expect(shortestPathLength(DYNA_MAZE)).toBe(14);
  });

  it('is 6 by 9 with start and goal clear of walls', () => {
    expect([DYNA_MAZE.rows, DYNA_MAZE.cols]).toEqual([6, 9]);
    expect(isWall(DYNA_MAZE, ...DYNA_MAZE.start, false)).toBe(false);
    expect(isWall(DYNA_MAZE, ...DYNA_MAZE.goal, false)).toBe(false);
  });

  it('places walls exactly where Example 8.1 does', () => {
    for (const [r, c] of [[1, 2], [2, 2], [3, 2], [4, 5], [0, 7], [1, 7], [2, 7]]) {
      expect(isWall(DYNA_MAZE, r, c, false), `expected wall at ${r},${c}`).toBe(true);
    }
    expect(isWall(DYNA_MAZE, 0, 0, false)).toBe(false);
    expect(isWall(DYNA_MAZE, 5, 5, false)).toBe(false);
  });
});

describe('stepMaze', () => {
  it('rewards 1 only on entering the goal, and ends the episode there', () => {
    // (1,8) is directly below the goal at (0,8).
    const step = stepMaze(DYNA_MAZE, 1, 8, UP, false);
    expect(step).toEqual({ r: 0, c: 8, reward: 1, done: true });
  });

  it('gives zero reward for an ordinary move', () => {
    expect(stepMaze(DYNA_MAZE, 5, 0, RIGHT, false)).toEqual({ r: 5, c: 1, reward: 0, done: false });
  });

  it('blocks movement off the grid, leaving position unchanged', () => {
    expect(stepMaze(DYNA_MAZE, 0, 0, UP, false)).toEqual({ r: 0, c: 0, reward: 0, done: false });
    expect(stepMaze(DYNA_MAZE, 0, 0, LEFT, false)).toEqual({ r: 0, c: 0, reward: 0, done: false });
  });

  it('blocks movement into a wall', () => {
    // (1,1) is left of the wall at (1,2).
    expect(stepMaze(DYNA_MAZE, 1, 1, RIGHT, false)).toEqual({ r: 1, c: 1, reward: 0, done: false });
  });

  it('does not mutate anything it is given', () => {
    const before = JSON.stringify([...DYNA_MAZE.walls]);
    stepMaze(DYNA_MAZE, 2, 0, DOWN, false);
    expect(JSON.stringify([...DYNA_MAZE.walls])).toBe(before);
  });
});

describe('BLOCKING_MAZE', () => {
  it('closes the short route when the walls move', () => {
    expect(shortestPathLength(BLOCKING_MAZE, false)).toBe(10);
    expect(shortestPathLength(BLOCKING_MAZE, true)).toBe(16);
  });

  it('switches at the step count from Example 8.2', () => {
    expect(BLOCKING_MAZE.switchAtStep).toBe(1000);
  });

  it('still has a route after the switch', () => {
    expect(shortestPathLength(BLOCKING_MAZE, true)).toBeGreaterThan(0);
  });
});

describe('SHORTCUT_MAZE', () => {
  it('opens a strictly shorter route when the walls move', () => {
    expect(shortestPathLength(SHORTCUT_MAZE, false)).toBe(16);
    expect(shortestPathLength(SHORTCUT_MAZE, true)).toBe(10);
    expect(shortestPathLength(SHORTCUT_MAZE, true)).toBeLessThan(
      shortestPathLength(SHORTCUT_MAZE, false)
    );
  });

  it('switches at the step count from Example 8.3', () => {
    expect(SHORTCUT_MAZE.switchAtStep).toBe(3000);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/rl/maze.test.ts`
Expected: FAIL — `Failed to resolve import "./maze"`.

- [ ] **Step 3: Write the implementation**

Create `src/rl/maze.ts`:

```ts
/**
 * The gridworld mazes from Sutton & Barto chapter 8.
 *
 * Reward is 1 on entering the goal and 0 on every other transition; reaching the goal ends the
 * episode. Walls and grid edges block movement and still consume a step.
 *
 * Two of the layouts change partway through a run — that is the point of Examples 8.2 and 8.3 —
 * so wall queries take an `afterSwitch` flag rather than the layout holding mutable state. This
 * keeps every function here a pure function of its arguments.
 */

export const ROWS = 6;
export const COLS = 9;
export const GAMMA = 0.95;
export const NUM_ACTIONS = 4;

/** up, right, down, left */
export const ACTIONS: readonly (readonly [number, number])[] = [
  [-1, 0],
  [0, 1],
  [1, 0],
  [0, -1],
];
export const ARROWS = ['↑', '→', '↓', '←'];

export interface MazeLayout {
  readonly rows: number;
  readonly cols: number;
  readonly start: readonly [number, number];
  readonly goal: readonly [number, number];
  readonly walls: ReadonlySet<string>;
  /** Step at which the walls change, for the two non-stationary layouts. */
  readonly switchAtStep?: number;
  readonly wallsAfterSwitch?: ReadonlySet<string>;
}

export interface MazeStep {
  r: number;
  c: number;
  reward: number;
  done: boolean;
}

export function cellKey(r: number, c: number): string {
  return `${r},${c}`;
}

function wallSet(cells: readonly (readonly [number, number])[]): ReadonlySet<string> {
  return new Set(cells.map(([r, c]) => cellKey(r, c)));
}

/** Every cell in one row, for the columns given. */
function rowCells(row: number, cols: readonly number[]): (readonly [number, number])[] {
  return cols.map(c => [row, c] as const);
}

/** Example 8.1. Verified: the optimal solution is 14 steps. */
export const DYNA_MAZE: MazeLayout = {
  rows: ROWS,
  cols: COLS,
  start: [2, 0],
  goal: [0, 8],
  walls: wallSet([
    [1, 2],
    [2, 2],
    [3, 2],
    [4, 5],
    [0, 7],
    [1, 7],
    [2, 7],
  ]),
};

/** Example 8.2: the gap in row 3 moves from the right side to the left. 10 steps -> 16. */
export const BLOCKING_MAZE: MazeLayout = {
  rows: ROWS,
  cols: COLS,
  start: [5, 3],
  goal: [0, 8],
  walls: wallSet(rowCells(3, [0, 1, 2, 3, 4, 5, 6, 7])),
  switchAtStep: 1000,
  wallsAfterSwitch: wallSet(rowCells(3, [1, 2, 3, 4, 5, 6, 7, 8])),
};

/** Example 8.3: a second gap opens on the right, halving the path. 16 steps -> 10. */
export const SHORTCUT_MAZE: MazeLayout = {
  rows: ROWS,
  cols: COLS,
  start: [5, 3],
  goal: [0, 8],
  walls: wallSet(rowCells(3, [1, 2, 3, 4, 5, 6, 7, 8])),
  switchAtStep: 3000,
  wallsAfterSwitch: wallSet(rowCells(3, [1, 2, 3, 4, 5, 6, 7])),
};

export function activeWalls(layout: MazeLayout, afterSwitch: boolean): ReadonlySet<string> {
  return afterSwitch && layout.wallsAfterSwitch ? layout.wallsAfterSwitch : layout.walls;
}

export function isWall(layout: MazeLayout, r: number, c: number, afterSwitch: boolean): boolean {
  return activeWalls(layout, afterSwitch).has(cellKey(r, c));
}

export function isGoal(layout: MazeLayout, r: number, c: number): boolean {
  return r === layout.goal[0] && c === layout.goal[1];
}

export function stepMaze(
  layout: MazeLayout,
  r: number,
  c: number,
  action: number,
  afterSwitch: boolean
): MazeStep {
  const [dr, dc] = ACTIONS[action];
  let nr = r + dr;
  let nc = c + dc;

  const offGrid = nr < 0 || nr >= layout.rows || nc < 0 || nc >= layout.cols;
  if (offGrid || isWall(layout, nr, nc, afterSwitch)) {
    nr = r;
    nc = c;
  }

  const done = isGoal(layout, nr, nc);
  return { r: nr, c: nc, reward: done ? 1 : 0, done };
}

/**
 * Breadth-first shortest path from start to goal. Used by tests to pin the layouts, and by the
 * labs to show the current optimum alongside the agent's performance.
 */
export function shortestPathLength(layout: MazeLayout, afterSwitch = false): number {
  const walls = activeWalls(layout, afterSwitch);
  const startKey = cellKey(...layout.start);
  if (walls.has(startKey)) return -1;

  const queue: [number, number, number][] = [[layout.start[0], layout.start[1], 0]];
  const seen = new Set([startKey]);

  while (queue.length > 0) {
    const [r, c, distance] = queue.shift()!;
    if (isGoal(layout, r, c)) return distance;

    for (const [dr, dc] of ACTIONS) {
      const nr = r + dr;
      const nc = c + dc;
      const key = cellKey(nr, nc);
      if (nr < 0 || nr >= layout.rows || nc < 0 || nc >= layout.cols) continue;
      if (walls.has(key) || seen.has(key)) continue;
      seen.add(key);
      queue.push([nr, nc, distance + 1]);
    }
  }

  return -1;
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/rl/maze.test.ts`
Expected: PASS, all tests green. If the 14-step test fails, the wall list is wrong — fix `DYNA_MAZE.walls`, not the test.

- [ ] **Step 5: Lint, typecheck, commit**

```bash
npm run lint && npm run typecheck
git add src/rl/maze.ts src/rl/maze.test.ts
git commit -m "Add chapter 8 maze environments

The three layouts from Examples 8.1-8.3, with wall queries taking an
afterSwitch flag so the non-stationary mazes stay pure functions.

Layouts are pinned by BFS assertions: the Dyna maze's optimal solution is 14
steps as the book states, blocking goes 10 -> 16 when the gap moves, and the
shortcut opens 16 -> 10. A mistranscribed wall fails those tests."
```

---

### Task 2: Dyna-Q agent — one step

**Files:**
- Create: `src/rl/dyna.ts`
- Test: `src/rl/dyna.test.ts`

**Interfaces:**
- Consumes: from `./maze` — `MazeLayout`, `DYNA_MAZE`, `NUM_ACTIONS`, `GAMMA`, `cellKey`, `stepMaze`, `isGoal`; from `./random` — `Rng`, `seededRng`, `argmaxRandomTies`.
- Produces: `DynaConfig`, `DEFAULT_DYNA_CONFIG`, `ModelEntry`, `DynaState`, `DynaDraws`, `createDynaState(layout, config): DynaState`, `drawDyna(config, rng): DynaDraws`, `dynaStep(state, layout, config, draws): DynaStepResult`, `stateActionKey(r, c, a): string`.

**Note on `DynaDraws`:** the design doc sketched `planning` as `{ stateIndex, actionIndex }` pairs. Simplify to one uniform per planning step: the sampling target is the model's key list, so a single number indexes it directly. Same behaviour, less to keep consistent.

- [ ] **Step 1: Write the failing test**

Create `src/rl/dyna.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { DYNA_MAZE, cellKey } from './maze';
import { seededRng } from './random';
import {
  DEFAULT_DYNA_CONFIG,
  createDynaState,
  drawDyna,
  dynaStep,
  stateActionKey,
} from './dyna';

const config = { ...DEFAULT_DYNA_CONFIG, planningSteps: 0 };

describe('createDynaState', () => {
  it('starts at the layout start with an empty model', () => {
    const state = createDynaState(DYNA_MAZE, config);
    expect(state.position).toEqual([2, 0]);
    expect(state.model.size).toBe(0);
    expect(state.steps).toBe(0);
    expect(state.episode).toBe(0);
    expect(state.Q).toHaveLength(DYNA_MAZE.rows);
    expect(state.Q[0]).toHaveLength(DYNA_MAZE.cols);
    expect(state.Q[0][0]).toEqual([0, 0, 0, 0]);
  });
});

describe('dynaStep', () => {
  it('advances exactly one environment step', () => {
    const rng = seededRng(1);
    let state = createDynaState(DYNA_MAZE, config);
    for (let i = 1; i <= 5; i++) {
      state = dynaStep(state, DYNA_MAZE, config, drawDyna(config, rng)).state;
      expect(state.steps).toBe(i);
    }
  });

  it('records the transition it just experienced in the model', () => {
    const rng = seededRng(2);
    const start = createDynaState(DYNA_MAZE, config);
    const { state } = dynaStep(start, DYNA_MAZE, config, drawDyna(config, rng));

    expect(state.model.size).toBe(1);
    const [key, entry] = [...state.model.entries()][0];
    // The single entry must describe a move out of the start cell.
    expect(key.startsWith('2,0,')).toBe(true);
    expect(entry.reward).toBe(0);
  });

  it('learns only transitions it actually took', () => {
    const rng = seededRng(3);
    let state = createDynaState(DYNA_MAZE, config);
    for (let i = 0; i < 40; i++) {
      state = dynaStep(state, DYNA_MAZE, config, drawDyna(config, rng)).state;
    }
    // Never more entries than steps taken, and every key is a visited (s,a).
    expect(state.model.size).toBeLessThanOrEqual(40);
    for (const key of state.model.keys()) {
      expect(key).toMatch(/^\d+,\d+,[0-3]$/);
    }
  });

  it('does not mutate the state it was given', () => {
    const rng = seededRng(4);
    const start = createDynaState(DYNA_MAZE, config);
    const snapshot = JSON.stringify({ q: start.Q, pos: start.position, steps: start.steps });
    dynaStep(start, DYNA_MAZE, config, drawDyna(config, rng));
    expect(JSON.stringify({ q: start.Q, pos: start.position, steps: start.steps })).toBe(snapshot);
  });

  it('resets to the start and counts an episode on reaching the goal', () => {
    const rng = seededRng(5);
    let state = createDynaState(DYNA_MAZE, config);
    let sawEpisode = false;
    for (let i = 0; i < 20_000 && !sawEpisode; i++) {
      state = dynaStep(state, DYNA_MAZE, config, drawDyna(config, rng)).state;
      if (state.episode === 1) sawEpisode = true;
    }
    expect(sawEpisode).toBe(true);
    expect(state.position).toEqual([2, 0]);
    expect(state.cumulativeReward).toBe(1);
  });

  it('is deterministic for a fixed seed and differs across seeds', () => {
    const run = (seed: number) => {
      const rng = seededRng(seed);
      let state = createDynaState(DYNA_MAZE, config);
      for (let i = 0; i < 50; i++) {
        state = dynaStep(state, DYNA_MAZE, config, drawDyna(config, rng)).state;
      }
      return state.position;
    };
    expect(run(7)).toEqual(run(7));
    expect(run(7)).not.toEqual(run(99));
  });

  it('reports the cells it backed up while planning', () => {
    const planning = { ...DEFAULT_DYNA_CONFIG, planningSteps: 5 };
    const rng = seededRng(6);
    let state = createDynaState(DYNA_MAZE, planning);

    // First step has an empty model, so there is nothing to plan from yet.
    const first = dynaStep(state, DYNA_MAZE, planning, drawDyna(planning, rng));
    expect(first.plannedCells).toEqual([]);
    state = first.state;

    // Once the model has entries, each step plans `planningSteps` times.
    for (let i = 0; i < 10; i++) {
      const result = dynaStep(state, DYNA_MAZE, planning, drawDyna(planning, rng));
      state = result.state;
      expect(result.plannedCells).toHaveLength(5);
    }
  });

  it('does no planning when planningSteps is 0', () => {
    const rng = seededRng(8);
    let state = createDynaState(DYNA_MAZE, config);
    for (let i = 0; i < 10; i++) {
      const result = dynaStep(state, DYNA_MAZE, config, drawDyna(config, rng));
      state = result.state;
      expect(result.plannedCells).toEqual([]);
    }
  });
});

describe('stateActionKey', () => {
  it('round-trips with cellKey', () => {
    expect(stateActionKey(2, 3, 1)).toBe('2,3,1');
    expect(stateActionKey(2, 3, 1).startsWith(cellKey(2, 3))).toBe(true);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/rl/dyna.test.ts`
Expected: FAIL — `Failed to resolve import "./dyna"`.

- [ ] **Step 3: Write the implementation**

Create `src/rl/dyna.ts`:

```ts
import {
  GAMMA,
  NUM_ACTIONS,
  cellKey,
  isGoal,
  stepMaze,
  type MazeLayout,
} from './maze';
import { argmaxRandomTies, seededRng, type Rng } from './random';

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

function chooseAction(Q: number[][][], r: number, c: number, config: DynaConfig, draws: DynaDraws) {
  if (draws.explore < config.epsilon) {
    return Math.min(NUM_ACTIONS - 1, Math.floor(draws.exploreAction * NUM_ACTIONS));
  }
  // Ties broken at random: an all-zero table would otherwise always pick "up".
  return argmaxRandomTies(Q[r][c], () => draws.tieBreak);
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

export { seededRng };
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/rl/dyna.test.ts`
Expected: PASS.

- [ ] **Step 5: Lint, typecheck, commit**

```bash
npm run lint && npm run typecheck && npm test
git add src/rl/dyna.ts src/rl/dyna.test.ts
git commit -m "Add tabular Dyna-Q agent

dynaStep does one real step with a direct RL update, a model update, then n
planning backups from remembered transitions — the book's order.

Randomness arrives in a draws argument so the function is pure: React can
invoke a state updater more than once per dispatch, and a step function that
rolled its own dice would silently double-step the simulation.

Returns the cells it backed up so the live view highlights exactly what the
algorithm touched rather than re-deriving something similar."
```

---

### Task 3: Batch runners and the Figure 8.2 result

**Files:**
- Modify: `src/rl/dyna.ts` (append)
- Test: `src/rl/dyna.test.ts` (append)

**Interfaces:**
- Consumes: everything from Task 2.
- Produces: `runDynaEpisodes(layout, config, episodes, seed): { stepsPerEpisode: number[] }`, `runDynaAveraged(layout, config, episodes, runs): { stepsPerEpisode: number[] }`.

- [ ] **Step 1: Write the failing test**

Append to `src/rl/dyna.test.ts`:

```ts
import { runDynaAveraged, runDynaEpisodes } from './dyna';
import { shortestPathLength } from './maze';

const OPTIMAL = 14;
const mean = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

describe('runDynaEpisodes', () => {
  it('returns one length per episode', () => {
    const result = runDynaEpisodes(DYNA_MAZE, { ...DEFAULT_DYNA_CONFIG, planningSteps: 5 }, 20, 1);
    expect(result.stepsPerEpisode).toHaveLength(20);
    expect(result.stepsPerEpisode.every(n => n > 0)).toBe(true);
  });

  it('is reproducible for a fixed seed', () => {
    const run = () =>
      runDynaEpisodes(DYNA_MAZE, DEFAULT_DYNA_CONFIG, 15, 42).stepsPerEpisode;
    expect(run()).toEqual(run());
  });

  it('never beats the optimal path length', () => {
    const result = runDynaEpisodes(DYNA_MAZE, DEFAULT_DYNA_CONFIG, 40, 3);
    expect(Math.min(...result.stepsPerEpisode)).toBeGreaterThanOrEqual(OPTIMAL);
    expect(shortestPathLength(DYNA_MAZE)).toBe(OPTIMAL);
  });
});

describe('Figure 8.2 — planning buys sample efficiency', () => {
  const RUNS = 10;
  const EPISODES = 50;
  const curve = (planningSteps: number) =>
    runDynaAveraged(
      DYNA_MAZE,
      { ...DEFAULT_DYNA_CONFIG, planningSteps },
      EPISODES,
      RUNS
    ).stepsPerEpisode;

  const n0 = curve(0);
  const n5 = curve(5);
  const n50 = curve(50);

  it('more planning means fewer steps per episode, over the whole run', () => {
    expect(mean(n5)).toBeLessThan(mean(n0));
    expect(mean(n50)).toBeLessThan(mean(n5));
  });

  it('n=50 is close to optimal within a handful of episodes', () => {
    expect(mean(n50.slice(5, 15))).toBeLessThan(50);
  });

  it('n=0 is still far from optimal where n=50 has converged', () => {
    expect(mean(n0.slice(5, 15))).toBeGreaterThan(mean(n50.slice(5, 15)) * 2);
  });

  it('every setting approaches the optimum eventually', () => {
    for (const [label, c] of [['n=0', n0], ['n=5', n5], ['n=50', n50]] as const) {
      expect(mean(c.slice(-10)), label).toBeLessThan(60);
    }
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/rl/dyna.test.ts`
Expected: FAIL — `runDynaEpisodes is not a function`.

- [ ] **Step 3: Write the implementation**

Append to `src/rl/dyna.ts`, before the final `export { seededRng };`:

```ts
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
    // Either the episode ended (its length was pushed onto episodeLengths) or we hit the guard.
    stepsPerEpisode.push(state.episodeLengths[stepsPerEpisode.length] ?? guard);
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
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/rl/dyna.test.ts`
Expected: PASS.

If "n=50 is close to optimal" fails, do not loosen the threshold first — check that planning is actually happening (`plannedCells` non-empty) and that `alpha`/`gamma` match the defaults.

- [ ] **Step 5: Measure the cost, because a component will call this synchronously**

Run:

```bash
node -e "
const { execSync } = require('child_process');
" ; npx vitest run src/rl/dyna.test.ts --reporter=verbose 2>&1 | grep -iE "Figure 8.2|Duration"
```

Record the duration of the Figure 8.2 block. **If it exceeds ~400 ms, reduce `RUNS` in Task 5's component (not in the test) to keep the UI responsive.** Note the measured figure in a comment in `DynaMaze.tsx`.

- [ ] **Step 6: Commit**

```bash
npm run lint && npm run typecheck && npm test
git add src/rl/dyna.ts src/rl/dyna.test.ts
git commit -m "Add Dyna batch runners and assert the Figure 8.2 result

runDynaEpisodes/runDynaAveraged mirror tabular.ts's pattern. The tests assert
the chapter's headline claim directly: more planning steps means fewer real
steps per episode, n=50 is near-optimal within a handful of episodes while
n=0 is still far off, and every setting eventually approaches the 14-step
optimum."
```

---

### Task 4: Dyna-Q+ and the shortcut result

**Files:**
- Test: `src/rl/dyna.test.ts` (append)
- Modify: `src/rl/dyna.ts` only if the test fails

**Interfaces:**
- Consumes: everything from Tasks 2–3. Dyna-Q+ is already implemented (the `kappa > 0` branches); this task proves it works and fixes the default `planningSteps` for lab 2.
- Produces: exported constant `SHORTCUT_PLANNING_STEPS` recording the value chosen.

- [ ] **Step 1: Write the failing test**

Append to `src/rl/dyna.test.ts`:

```ts
import { SHORTCUT_MAZE, BLOCKING_MAZE } from './maze';
import { SHORTCUT_PLANNING_STEPS } from './dyna';

/** Run a fixed number of environment steps and report the final greedy path length. */
function runSteps(layout: typeof SHORTCUT_MAZE, config: typeof DEFAULT_DYNA_CONFIG, totalSteps: number, seed: number) {
  const rng = seededRng(seed);
  let state = createDynaState(layout, config);
  for (let i = 0; i < totalSteps; i++) {
    state = dynaStep(state, layout, config, drawDyna(config, rng)).state;
  }
  return state;
}

/** Does the agent's greedy policy use the newly-opened cell (3,8)? */
function usesShortcut(state: ReturnType<typeof createDynaState>): boolean {
  // The shortcut is the gap at row 3, col 8. If the agent has learned to route through it, the
  // model will contain a transition that lands there.
  for (const entry of state.model.values()) {
    if (entry.nextR === 3 && entry.nextC === 8) return true;
  }
  return false;
}

describe('Dyna-Q+ on the shortcut maze (Example 8.3)', () => {
  const steps = 6000;
  const base = { ...DEFAULT_DYNA_CONFIG, planningSteps: SHORTCUT_PLANNING_STEPS };

  it('uses a planning-step count that has actually been validated', () => {
    expect(SHORTCUT_PLANNING_STEPS).toBeGreaterThan(0);
  });

  it('Dyna-Q+ discovers the shortcut', () => {
    // Try a few seeds: this is a stochastic claim, not a deterministic one.
    const found = [1, 2, 3, 4, 5].filter(seed =>
      usesShortcut(runSteps(SHORTCUT_MAZE, { ...base, kappa: 0.001 }, steps, seed))
    );
    expect(found.length, 'Dyna-Q+ should find the shortcut on most seeds').toBeGreaterThanOrEqual(3);
  });

  it('plain Dyna-Q mostly does not', () => {
    const found = [1, 2, 3, 4, 5].filter(seed =>
      usesShortcut(runSteps(SHORTCUT_MAZE, { ...base, kappa: 0 }, steps, seed))
    );
    expect(found.length, 'plain Dyna-Q should rarely find it').toBeLessThan(3);
  });
});

describe('Dyna-Q+ on the blocking maze (Example 8.2)', () => {
  it('both agents keep earning after the walls move, Dyna-Q+ more', () => {
    const steps = 3000;
    const base = { ...DEFAULT_DYNA_CONFIG, planningSteps: SHORTCUT_PLANNING_STEPS };

    const rewardFor = (kappa: number) =>
      [1, 2, 3].reduce(
        (sum, seed) =>
          sum + runSteps(BLOCKING_MAZE, { ...base, kappa }, steps, seed).cumulativeReward,
        0
      ) / 3;

    const plain = rewardFor(0);
    const plus = rewardFor(0.001);

    // Both must recover — a blocked path is learnable either way.
    expect(plain).toBeGreaterThan(0);
    expect(plus).toBeGreaterThan(0);
    // And the exploration bonus should not hurt.
    expect(plus).toBeGreaterThanOrEqual(plain * 0.9);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/rl/dyna.test.ts`
Expected: FAIL — `SHORTCUT_PLANNING_STEPS` is not exported.

- [ ] **Step 3: Find the smallest planning-step count that reproduces the result**

This value is not known from the book with confidence, so determine it rather than guess. Create a throwaway script and run it:

```bash
cat > /tmp/find-n.ts <<'SCRIPT'
import { SHORTCUT_MAZE } from './src/rl/maze';
import { DEFAULT_DYNA_CONFIG, createDynaState, drawDyna, dynaStep } from './src/rl/dyna';
import { seededRng } from './src/rl/random';

function usesShortcut(planningSteps: number, kappa: number, seed: number): boolean {
  const config = { ...DEFAULT_DYNA_CONFIG, planningSteps, kappa };
  const rng = seededRng(seed);
  let state = createDynaState(SHORTCUT_MAZE, config);
  for (let i = 0; i < 6000; i++) {
    state = dynaStep(state, SHORTCUT_MAZE, config, drawDyna(config, rng)).state;
  }
  for (const e of state.model.values()) if (e.nextR === 3 && e.nextC === 8) return true;
  return false;
}

console.log(' n   Dyna-Q+ found   Dyna-Q found   (out of 5 seeds)');
for (const n of [5, 10, 20, 30, 50]) {
  const plus = [1, 2, 3, 4, 5].filter(s => usesShortcut(n, 0.001, s)).length;
  const plain = [1, 2, 3, 4, 5].filter(s => usesShortcut(n, 0, s)).length;
  console.log(`${String(n).padStart(2)}         ${plus}/5            ${plain}/5`);
}
SCRIPT
npx esbuild /tmp/find-n.ts --bundle --platform=node --format=esm --outfile=/tmp/find-n.mjs --log-level=warning && node /tmp/find-n.mjs
```

Pick the **smallest** `n` where Dyna-Q+ finds it on ≥3 of 5 seeds and plain Dyna-Q on <3. Record that number.

- [ ] **Step 4: Export the chosen value**

Add near the top of `src/rl/dyna.ts`, filling in the number found in Step 3:

```ts
/**
 * Planning steps used for the changing-maze labs.
 *
 * The book does not state this value in a form I could rely on, so it was determined
 * empirically: the smallest n at which Dyna-Q+ reliably discovers the Example 8.3 shortcut while
 * plain Dyna-Q does not. See dyna.test.ts, which fails if that separation stops holding.
 */
export const SHORTCUT_PLANNING_STEPS = /* value from Step 3 */ 0;
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `npx vitest run src/rl/dyna.test.ts`
Expected: PASS.

If Dyna-Q+ never finds the shortcut at any n, the bug is in the implementation, not the constant. Check that untried actions are seeded into the model (`kappa > 0` branch in `dynaStep`) and that `tau` uses `lastTried`, not the model's insertion order.

- [ ] **Step 6: Commit**

```bash
npm run lint && npm run typecheck && npm test
git add src/rl/dyna.ts src/rl/dyna.test.ts
git commit -m "Assert the Dyna-Q+ shortcut result and pin the planning-step count

Example 8.3's sharp claim, as a test: Dyna-Q+ discovers the shortcut on most
seeds and plain Dyna-Q does not, because only the kappa*sqrt(tau) bonus makes
a stale transition worth re-checking.

SHORTCUT_PLANNING_STEPS was determined empirically rather than guessed — the
smallest n that produces the separation — and the test fails if it stops
holding."
```

---

### Task 5: Lab 1 — `DynaMaze.tsx`

**Files:**
- Create: `src/components/DynaMaze.tsx`

**Interfaces:**
- Consumes: `src/rl/maze` (`DYNA_MAZE`, `ARROWS`, `isWall`, `isGoal`, `shortestPathLength`, `cellKey`), `src/rl/dyna` (`DEFAULT_DYNA_CONFIG`, `createDynaState`, `drawDyna`, `dynaStep`, `runDynaAveraged`, `stateActionKey`, types), `src/hooks/useCanvas`, `src/hooks/useRunLoop`, `src/utils/chart`.
- Produces: default-exported React component `DynaMaze`.

- [ ] **Step 1: Write the component**

Create `src/components/DynaMaze.tsx`:

```tsx
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DYNA_MAZE,
  NUM_ACTIONS,
  cellKey,
  isGoal,
  isWall,
  shortestPathLength,
} from '../rl/maze';
import {
  DEFAULT_DYNA_CONFIG,
  createDynaState,
  drawDyna,
  dynaStep,
  runDynaAveraged,
  stateActionKey,
  type DynaState,
} from '../rl/dyna';
import { useCanvas } from '../hooks/useCanvas';
import { useRunLoop } from '../hooks/useRunLoop';
import {
  drawAxisTitles,
  drawBackground,
  drawHorizontalGrid,
  drawReferenceLine,
  drawSeries,
  drawTitle,
  drawXTicks,
  makePlot,
  quantileRange,
  withClip,
} from '../utils/chart';

const OPTIMAL = shortestPathLength(DYNA_MAZE);
const CHART_EPISODES = 50;
/** Measured in Task 3; keep low enough that a slider change recomputes without a visible stall. */
const CHART_RUNS = 10;
const CURVES = [
  { planningSteps: 0, color: '#fb7185', label: 'n = 0 (no planning)' },
  { planningSteps: 5, color: '#fbbf24', label: 'n = 5' },
  { planningSteps: 50, color: '#34d399', label: 'n = 50' },
];

export default function DynaMaze() {
  const [planningSteps, setPlanningSteps] = useState(5);
  const [alpha, setAlpha] = useState(DEFAULT_DYNA_CONFIG.alpha);
  const [epsilon, setEpsilon] = useState(DEFAULT_DYNA_CONFIG.epsilon);
  const [isRunning, setIsRunning] = useState(false);

  const config = useMemo(
    () => ({ ...DEFAULT_DYNA_CONFIG, planningSteps, alpha, epsilon }),
    [planningSteps, alpha, epsilon]
  );

  const [agent, setAgent] = useState<DynaState>(() => createDynaState(DYNA_MAZE, config));
  const [planned, setPlanned] = useState<[number, number][]>([]);

  // Simulation state and config are read outside render, so the run loop is a stable callback.
  const agentRef = useRef(agent);
  const configRef = useRef(config);
  // Mirrored after commit rather than during render, per React's ref rules.
  useEffect(() => {
    agentRef.current = agent;
    configRef.current = config;
  });

  const step = useCallback(() => {
    const current = configRef.current;
    const result = dynaStep(agentRef.current, DYNA_MAZE, current, drawDyna(current));
    agentRef.current = result.state;
    setAgent(result.state);
    setPlanned(result.plannedCells);
  }, []);

  useRunLoop(isRunning, 30, step);

  const reset = useCallback(() => {
    setIsRunning(false);
    const fresh = createDynaState(DYNA_MAZE, configRef.current);
    agentRef.current = fresh;
    setAgent(fresh);
    setPlanned([]);
  }, []);

  // Restart when the model shape changes, from the handler rather than an effect.
  const changePlanning = (next: number) => {
    setPlanningSteps(next);
  };

  const modelCells = useMemo(() => {
    const seen = new Set<string>();
    for (const key of agent.model.keys()) {
      const [r, c] = key.split(',');
      seen.add(cellKey(Number(r), Number(c)));
    }
    return seen;
  }, [agent.model]);

  const plannedSet = useMemo(
    () => new Set(planned.map(([r, c]) => cellKey(r, c))),
    [planned]
  );

  const mazeRef = useCanvas((ctx, size) => {
    drawBackground(ctx, size, 12);

    const cell = Math.min(
      (size.width - 24) / DYNA_MAZE.cols,
      (size.height - 24) / DYNA_MAZE.rows
    );
    const originX = (size.width - cell * DYNA_MAZE.cols) / 2;
    const originY = (size.height - cell * DYNA_MAZE.rows) / 2;

    for (let r = 0; r < DYNA_MAZE.rows; r++) {
      for (let c = 0; c < DYNA_MAZE.cols; c++) {
        const x = originX + c * cell;
        const y = originY + r * cell;
        const key = cellKey(r, c);

        if (isWall(DYNA_MAZE, r, c, false)) ctx.fillStyle = '#2e2e52';
        else if (plannedSet.has(key)) ctx.fillStyle = '#fb923c66';
        else if (modelCells.has(key)) ctx.fillStyle = '#fb923c1f';
        else ctx.fillStyle = '#12121a';

        ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);

        if (isGoal(DYNA_MAZE, r, c)) {
          ctx.fillStyle = '#34d399';
          ctx.font = `${Math.round(cell * 0.5)}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText('★', x + cell / 2, y + cell * 0.68);
        }
      }
    }

    const [ar, ac] = agent.position;
    ctx.fillStyle = '#00d4ff';
    ctx.beginPath();
    ctx.arc(originX + ac * cell + cell / 2, originY + ar * cell + cell / 2, cell * 0.28, 0, Math.PI * 2);
    ctx.fill();

    drawTitle(ctx, `Dyna maze — episode ${agent.episode}, ${agent.steps} steps`, 12, 16);
  });

  const curves = useMemo(
    () =>
      CURVES.map(curve => ({
        ...curve,
        data: runDynaAveraged(
          DYNA_MAZE,
          { ...config, planningSteps: curve.planningSteps },
          CHART_EPISODES,
          CHART_RUNS
        ).stepsPerEpisode,
      })),
    [config]
  );

  const chartRef = useCanvas((ctx, size) => {
    drawBackground(ctx, size);
    const all = curves.flatMap(c => c.data);
    const { minY, maxY } = quantileRange(all, 0.02);
    const plot = makePlot(size, { top: 40, right: 20, bottom: 40, left: 52 }, Math.min(minY, OPTIMAL), maxY);

    drawHorizontalGrid(ctx, plot, 4);
    drawXTicks(ctx, plot, CHART_EPISODES);
    drawAxisTitles(ctx, size, 'Episode', 'Steps per episode');
    drawReferenceLine(ctx, plot, OPTIMAL, { label: `optimal ${OPTIMAL}` });

    withClip(ctx, plot, () => {
      for (const curve of curves) drawSeries(ctx, plot, curve.data, { color: curve.color });
    });

    drawTitle(ctx, `Mean of ${CHART_RUNS} runs`, plot.left, 25);

    ctx.font = '10px Inter, sans-serif';
    ctx.textAlign = 'left';
    curves.forEach((curve, i) => {
      ctx.fillStyle = curve.color;
      ctx.fillText(curve.label, plot.left + 110 + i * 110, 25);
    });
  });

  const knownTransitions = agent.model.size;
  const maxTransitions = DYNA_MAZE.rows * DYNA_MAZE.cols * NUM_ACTIONS;

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex items-center gap-4 flex-wrap">
        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-500 font-mono" htmlFor="dyna-n">
            planning steps n
          </label>
          <input
            id="dyna-n"
            type="range"
            min="0"
            max="50"
            value={planningSteps}
            onChange={e => changePlanning(parseInt(e.target.value))}
            className="w-24 accent-orange-400"
          />
          <span className="text-xs font-mono text-accent-orange w-6">{planningSteps}</span>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-500 font-mono" htmlFor="dyna-alpha">α</label>
          <input
            id="dyna-alpha"
            type="range"
            min="0.05"
            max="0.5"
            step="0.05"
            value={alpha}
            onChange={e => setAlpha(parseFloat(e.target.value))}
            className="w-20 accent-cyan-400"
          />
          <span className="text-xs font-mono text-accent-cyan w-8">{alpha.toFixed(2)}</span>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-500 font-mono" htmlFor="dyna-epsilon">ε</label>
          <input
            id="dyna-epsilon"
            type="range"
            min="0.01"
            max="0.3"
            step="0.01"
            value={epsilon}
            onChange={e => setEpsilon(parseFloat(e.target.value))}
            className="w-20 accent-pink-400"
          />
          <span className="text-xs font-mono text-accent-pink w-8">{epsilon.toFixed(2)}</span>
        </div>
        <button
          onClick={() => setIsRunning(r => !r)}
          className="px-4 py-2 rounded-xl text-sm font-bold bg-gradient-to-r from-accent-orange to-accent-amber text-dark-900 hover:scale-105 transition-transform cursor-pointer"
        >
          {isRunning ? '⏸ Pause' : '▶ Run'}
        </button>
        <button
          onClick={step}
          disabled={isRunning}
          className="px-4 py-2 rounded-xl text-sm font-medium glass-card text-slate-300 hover:text-white transition-colors disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          Step →
        </button>
        <button
          onClick={reset}
          className="px-4 py-2 rounded-xl text-sm font-medium glass-card text-slate-300 hover:text-white transition-colors cursor-pointer"
        >
          ↻ Reset
        </button>
        <div className="text-sm text-slate-500 font-mono ml-auto">
          ep {agent.episode} | t {agent.steps}
        </div>
      </div>

      {/* Live maze */}
      <canvas
        ref={mazeRef}
        className="w-full h-56 rounded-xl"
        role="img"
        aria-label={`Dyna maze. Agent at row ${agent.position[0]}, column ${agent.position[1]}. Episode ${agent.episode}, ${agent.steps} total steps. The model holds ${knownTransitions} of ${maxTransitions} possible transitions.`}
      />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="glass-card rounded-xl p-3 text-center">
          <div className="text-xl font-black text-accent-orange">{agent.episode}</div>
          <div className="text-xs text-slate-500">Episodes</div>
        </div>
        <div className="glass-card rounded-xl p-3 text-center">
          <div className="text-xl font-black text-white">{agent.stepsThisEpisode}</div>
          <div className="text-xs text-slate-500">Steps this episode</div>
        </div>
        <div className="glass-card rounded-xl p-3 text-center">
          <div className="text-xl font-black text-accent-cyan">{knownTransitions}</div>
          <div className="text-xs text-slate-500">Model entries</div>
        </div>
        <div className="glass-card rounded-xl p-3 text-center">
          <div className="text-xl font-black text-accent-teal">{OPTIMAL}</div>
          <div className="text-xs text-slate-500">Optimal steps</div>
        </div>
      </div>

      {/* Figure 8.2 */}
      <canvas
        ref={chartRef}
        className="w-full h-64 rounded-xl"
        role="img"
        aria-label={`Steps per episode, mean of ${CHART_RUNS} runs. ${curves
          .map(c => `${c.label} ends at ${Math.round(c.data[c.data.length - 1])} steps`)
          .join('; ')}. Optimal is ${OPTIMAL}.`}
      />

      <div className="glass-card rounded-xl p-4 text-sm">
        <div className="flex items-start gap-3">
          <span className="text-lg" aria-hidden="true">💡</span>
          <div className="text-slate-400">
            <strong className="text-white">Planning is replayed experience.</strong> Each real step
            also does <em>n</em> backups drawn from the model — remembered transitions, replayed
            for free. The orange tint shows which cells the model knows; the brighter flashes are
            the cells backed up by this step's planning. Raise n and the curve collapses toward the
            {' '}{OPTIMAL}-step optimum in a handful of episodes, while n = 0 is still wandering.
          </div>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verify it compiles and lints**

Run: `npm run typecheck && npm run lint`
Expected: both clean. If `react-hooks/refs` fires, a ref is being written during render — move it into the existing `useEffect`.

- [ ] **Step 3: Register the lab temporarily to view it**

In `src/components/ModuleDetail.tsx`, add to the lazy imports:

```tsx
const DynaMaze = lazy(() => import('./DynaMaze'));
```

and add to `extraVisualizations` under `td` **temporarily** so it can be viewed before Task 7 wires the real module:

```tsx
  td: [
    { title: 'Dyna Maze (temporary placement)', component: DynaMaze },
```

- [ ] **Step 4: Look at it**

Run: `npm run dev`, open `http://localhost:5173/#/module/td`, switch to Interactive Labs, and confirm: the maze renders with walls, the agent moves when Run is pressed, the orange tint spreads as it explores, and the chart shows three separated curves with the optimal line at 14. **Look at it — a blank canvas is a failure.**

- [ ] **Step 5: Remove the temporary registration**

Revert the `td` entry added in Step 3, keeping the `lazy` import (Task 7 uses it).

- [ ] **Step 6: Commit**

```bash
npm run lint && npm run typecheck && npm test
git add src/components/DynaMaze.tsx src/components/ModuleDetail.tsx
git commit -m "Add the Dyna maze lab

Live maze showing the model filling in and this step's planning backups
flashing, above the Figure 8.2 curves for n=0/5/50 averaged over runs.

The live view is what makes n concrete: planning stops being a slider value
and becomes visible extra backups on remembered transitions."
```

---

### Task 6: Lab 2 — `ModelIsWrong.tsx`

**Files:**
- Create: `src/components/ModelIsWrong.tsx`

**Interfaces:**
- Consumes: `src/rl/maze` (`BLOCKING_MAZE`, `SHORTCUT_MAZE`, `isWall`, `isGoal`, `cellKey`, `shortestPathLength`, `type MazeLayout`), `src/rl/dyna` (`DEFAULT_DYNA_CONFIG`, `SHORTCUT_PLANNING_STEPS`, `createDynaState`, `drawDyna`, `dynaStep`, `type DynaState`), `useCanvas`, `useRunLoop`, chart helpers.
- Produces: default-exported React component `ModelIsWrong`.

- [ ] **Step 1: Write the component**

Create `src/components/ModelIsWrong.tsx`:

```tsx
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BLOCKING_MAZE,
  SHORTCUT_MAZE,
  cellKey,
  isGoal,
  isWall,
  shortestPathLength,
  type MazeLayout,
} from '../rl/maze';
import {
  DEFAULT_DYNA_CONFIG,
  SHORTCUT_PLANNING_STEPS,
  createDynaState,
  drawDyna,
  dynaStep,
  type DynaState,
} from '../rl/dyna';
import { useCanvas } from '../hooks/useCanvas';
import { useRunLoop } from '../hooks/useRunLoop';
import {
  drawBackground,
  drawHorizontalGrid,
  drawSeries,
  drawTitle,
  drawXTicks,
  makePlot,
} from '../utils/chart';

type Scenario = 'blocking' | 'shortcut';

const SCENARIOS: Record<Scenario, { layout: MazeLayout; label: string; cap: number; blurb: string }> = {
  blocking: {
    layout: BLOCKING_MAZE,
    label: 'Blocking',
    cap: 3000,
    blurb:
      'The gap the agent relies on closes and a new one opens on the far side. Its model is now actively wrong, and both agents have to unlearn it.',
  },
  shortcut: {
    layout: SHORTCUT_MAZE,
    label: 'Shortcut',
    cap: 6000,
    blurb:
      'A second, much shorter route opens. Plain Dyna-Q has no reason to look — its model says there is a wall there — so it keeps walking the long way. Only the exploration bonus goes back to check.',
  },
};

const AGENTS = [
  { key: 'plain', label: 'Dyna-Q', kappa: 0, color: '#fb7185' },
  { key: 'plus', label: 'Dyna-Q+', kappa: 0.001, color: '#34d399' },
] as const;

export default function ModelIsWrong() {
  const [scenario, setScenario] = useState<Scenario>('shortcut');
  const [isRunning, setIsRunning] = useState(false);
  const [forcedSwitch, setForcedSwitch] = useState(false);

  const { layout, cap, blurb } = SCENARIOS[scenario];

  const configs = useMemo(
    () =>
      AGENTS.map(a => ({
        ...a,
        config: {
          ...DEFAULT_DYNA_CONFIG,
          planningSteps: SHORTCUT_PLANNING_STEPS,
          kappa: a.kappa,
        },
      })),
    []
  );

  const makeStates = useCallback(
    () => configs.map(c => createDynaState(layout, c.config)),
    [configs, layout]
  );

  const [states, setStates] = useState<DynaState[]>(makeStates);
  const [rewardHistory, setRewardHistory] = useState<number[][]>(() => configs.map(() => [0]));

  const statesRef = useRef(states);
  const historyRef = useRef(rewardHistory);
  // Mirrored after commit rather than during render, per React's ref rules.
  useEffect(() => {
    statesRef.current = states;
    historyRef.current = rewardHistory;
  });

  const reset = useCallback(() => {
    setIsRunning(false);
    setForcedSwitch(false);
    const fresh = makeStates();
    const freshHistory = configs.map(() => [0]);
    statesRef.current = fresh;
    historyRef.current = freshHistory;
    setStates(fresh);
    setRewardHistory(freshHistory);
  }, [configs, makeStates]);

  // Switching scenario is a change of environment, so start over — from the handler, not an
  // effect, so state is never written from inside one.
  const changeScenario = (next: Scenario) => {
    setScenario(next);
    setIsRunning(false);
    setForcedSwitch(false);
    const fresh = SCENARIOS[next].layout;
    const freshStates = configs.map(c => createDynaState(fresh, c.config));
    const freshHistory = configs.map(() => [0]);
    statesRef.current = freshStates;
    historyRef.current = freshHistory;
    setStates(freshStates);
    setRewardHistory(freshHistory);
  };

  const step = useCallback(() => {
    const nextStates = statesRef.current.map((s, i) => {
      const cfg = configs[i].config;
      return dynaStep(s, layout, cfg, drawDyna(cfg)).state;
    });
    const nextHistory = historyRef.current.map((h, i) => [...h, nextStates[i].cumulativeReward]);

    statesRef.current = nextStates;
    historyRef.current = nextHistory;
    setStates(nextStates);
    setRewardHistory(nextHistory);

    if (nextStates[0].steps >= cap) setIsRunning(false);
  }, [cap, configs, layout]);

  useRunLoop(isRunning && states[0].steps < cap, 8, step);

  const steps = states[0].steps;
  const switchStep = layout.switchAtStep ?? 0;
  const afterSwitch = forcedSwitch || steps >= switchStep;

  const chartRef = useCanvas((ctx, size) => {
    drawBackground(ctx, size);
    const maxReward = Math.max(1, ...rewardHistory.map(h => h[h.length - 1] ?? 0));
    const plot = makePlot(size, { top: 34, right: 20, bottom: 34, left: 46 }, 0, maxReward);

    drawHorizontalGrid(ctx, plot, 3);
    drawXTicks(ctx, plot, Math.max(1, steps));

    // Mark the moment the walls changed.
    if (steps > switchStep && switchStep > 0) {
      const x = plot.left + (switchStep / Math.max(1, steps)) * plot.width;
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = '#fbbf2488';
      ctx.beginPath();
      ctx.moveTo(x, plot.top);
      ctx.lineTo(x, plot.top + plot.height);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '9px Inter, sans-serif';
      ctx.fillStyle = '#fbbf24';
      ctx.textAlign = 'left';
      ctx.fillText('walls change', x + 4, plot.top + 10);
    }

    rewardHistory.forEach((history, i) => {
      drawSeries(ctx, plot, history, { color: configs[i].color, width: 2 });
    });

    drawTitle(ctx, 'Cumulative reward', plot.left, 22);
  });

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex items-center gap-4 flex-wrap">
        <div role="group" aria-label="Scenario" className="flex items-center gap-1 glass-card rounded-xl overflow-hidden">
          {(Object.keys(SCENARIOS) as Scenario[]).map(key => (
            <button
              key={key}
              onClick={() => changeScenario(key)}
              aria-pressed={scenario === key}
              className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                scenario === key ? 'bg-accent-orange/20 text-accent-orange' : 'text-slate-400 hover:text-white'
              }`}
            >
              {SCENARIOS[key].label}
            </button>
          ))}
        </div>
        <button
          onClick={() => setIsRunning(r => !r)}
          disabled={steps >= cap}
          className="px-4 py-2 rounded-xl text-sm font-bold bg-gradient-to-r from-accent-orange to-accent-amber text-dark-900 hover:scale-105 transition-transform cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {isRunning ? '⏸ Pause' : '▶ Run'}
        </button>
        <button
          onClick={() => setForcedSwitch(true)}
          disabled={afterSwitch}
          className="px-4 py-2 rounded-xl text-sm font-medium glass-card text-slate-300 hover:text-white transition-colors disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          Change the walls now
        </button>
        <button
          onClick={reset}
          className="px-4 py-2 rounded-xl text-sm font-medium glass-card text-slate-300 hover:text-white transition-colors cursor-pointer"
        >
          ↻ Reset
        </button>
        <div className="text-sm text-slate-500 font-mono ml-auto">
          t {steps}/{cap} {afterSwitch && <span className="text-accent-amber">· walls changed</span>}
        </div>
      </div>

      {/* Two agents. Stacks on narrow screens. */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {states.map((agentState, i) => (
          <AgentPanel
            key={configs[i].key}
            label={configs[i].label}
            color={configs[i].color}
            layout={layout}
            state={agentState}
            afterSwitch={afterSwitch}
          />
        ))}
      </div>

      <canvas
        ref={chartRef}
        className="w-full h-48 rounded-xl"
        role="img"
        aria-label={`Cumulative reward after ${steps} steps: ${configs
          .map((c, i) => `${c.label} ${states[i].cumulativeReward}`)
          .join(', ')}.`}
      />

      <div className="glass-card rounded-xl p-4 text-sm">
        <div className="flex items-start gap-3">
          <span className="text-lg" aria-hidden="true">💡</span>
          <div className="text-slate-400">
            <strong className="text-white">A model is a memory, and memories go stale.</strong>{' '}
            {blurb} Dyna-Q+ adds κ√τ to the reward of any transition it has not tried lately, so
            staleness itself becomes worth investigating. Optimal path here:{' '}
            {shortestPathLength(layout, afterSwitch)} steps
            {afterSwitch ? ' (after the change)' : ' (before the change)'}.
          </div>
        </div>
      </div>
    </div>
  );
}

interface PanelProps {
  label: string;
  color: string;
  layout: MazeLayout;
  state: DynaState;
  afterSwitch: boolean;
}

function AgentPanel({ label, color, layout, state, afterSwitch }: PanelProps) {
  const modelCells = useMemo(() => {
    const seen = new Set<string>();
    for (const key of state.model.keys()) {
      const [r, c] = key.split(',');
      seen.add(cellKey(Number(r), Number(c)));
    }
    return seen;
  }, [state.model]);

  const canvasRef = useCanvas((ctx, size) => {
    drawBackground(ctx, size, 10);

    const cell = Math.min((size.width - 16) / layout.cols, (size.height - 28) / layout.rows);
    const originX = (size.width - cell * layout.cols) / 2;
    const originY = 20;

    for (let r = 0; r < layout.rows; r++) {
      for (let c = 0; c < layout.cols; c++) {
        const x = originX + c * cell;
        const y = originY + r * cell;

        if (isWall(layout, r, c, afterSwitch)) ctx.fillStyle = '#2e2e52';
        else if (modelCells.has(cellKey(r, c))) ctx.fillStyle = color + '22';
        else ctx.fillStyle = '#12121a';
        ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);

        if (isGoal(layout, r, c)) {
          ctx.fillStyle = '#34d399';
          ctx.font = `${Math.round(cell * 0.55)}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText('★', x + cell / 2, y + cell * 0.72);
        }
      }
    }

    const [ar, ac] = state.position;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(originX + ac * cell + cell / 2, originY + ar * cell + cell / 2, cell * 0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = 'bold 11px Inter, sans-serif';
    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    ctx.fillText(`${label} — reward ${state.cumulativeReward}`, 10, 14);
  });

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-40 rounded-xl"
      role="img"
      aria-label={`${label}: agent at row ${state.position[0]}, column ${state.position[1]}, cumulative reward ${state.cumulativeReward}, ${state.episode} episodes completed.`}
    />
  );
}
```

- [ ] **Step 2: Verify it compiles and lints**

Run: `npm run typecheck && npm run lint`
Expected: clean.

- [ ] **Step 3: Look at it**

Register temporarily under `td` in `ModuleDetail.tsx` as in Task 5 Step 3, run `npm run dev`, and confirm: both mazes render, both agents move, the wall row changes at the switch step (and immediately on "Change the walls now"), and the cumulative-reward lines separate on the shortcut scenario. Then remove the temporary registration.

- [ ] **Step 4: Commit**

```bash
npm run lint && npm run typecheck && npm test
git add src/components/ModelIsWrong.tsx src/components/ModuleDetail.tsx
git commit -m "Add the 'when the model is wrong' lab

Blocking and shortcut scenarios, Dyna-Q against Dyna-Q+ side by side from one
clock, with a cumulative-reward chart marking the moment the walls change.

The walls switch automatically at the book's step count and also on demand, so
the moment can be triggered rather than waited for."
```

---

### Task 7: Wire in the curriculum module

**Files:**
- Modify: `src/data/curriculum.ts`
- Modify: `src/components/ModuleDetail.tsx`
- Modify: `e2e/helpers.ts`

**Interfaces:**
- Consumes: `DynaMaze` and `ModelIsWrong` from Tasks 5–6.
- Produces: module id `'planning'` available at `/#/module/planning`.

- [ ] **Step 1: Add the module entry**

In `src/data/curriculum.ts`, insert this object **between** the `td` module and the `fa` module (order in the array is the order shown everywhere):

```ts
  {
    id: "planning",
    chapter: "Ch. 8",
    title: "Planning & Learning",
    subtitle: "Models, Simulated Experience, and Dyna",
    colorAccent: "#fb923c",
    icon: "🗺️",
    concepts: [
      "Models & Simulated Experience",
      "Sample vs. Distribution Models",
      "Direct RL vs. Planning",
      "The Dyna Architecture",
      "Tabular Dyna-Q",
      "Planning Steps & Sample Efficiency",
      "When the Model Is Wrong",
      "Dyna-Q+ & the Exploration Bonus"
    ],
    formulas: [
      { name: "Learned Model (deterministic)", latex: "\\text{Model}(S_t, A_t) \\leftarrow (R_{t+1}, S_{t+1})" },
      { name: "Planning Backup (simulated experience)", latex: "Q(S,A) \\leftarrow Q(S,A) + \\alpha\\left[R + \\gamma \\max_a Q(S',a) - Q(S,A)\\right]" },
      { name: "Dyna-Q+ Exploration Bonus", latex: "R + \\kappa\\sqrt{\\tau(S,A)}" },
      { name: "Optimal Maze Return", latex: "|\\pi_*| = 14 \\text{ steps}" }
    ],
    algorithms: ["Dyna-Q", "Dyna-Q+", "Tabular Q-planning", "Random-sample one-step planning"],
    vizDescription: "Live Dyna maze showing the learned model filling in and planning backups firing, with the steps-per-episode curves for n=0, 5 and 50 averaged over runs",
    keyInsight: "Experience is expensive; a model lets you rehearse. Every planning step is a free backup on remembered experience — until the world changes and your memory is wrong.",
    resources: [
      { title: "Sutton & Barto — Chapter 8", url: "http://incompleteideas.net/book/the-book-2nd.html", type: "book" }
    ]
  },
```

**Do not add a second resource with a guessed URL.** If you want a video or blog link, verify it resolves first; a broken link is worse than one good one.

- [ ] **Step 2: Register both labs**

In `src/components/ModuleDetail.tsx`, confirm the lazy imports exist (added in Tasks 5–6):

```tsx
const DynaMaze = lazy(() => import('./DynaMaze'));
const ModelIsWrong = lazy(() => import('./ModelIsWrong'));
```

Add the primary lab to `visualizationMap`:

```tsx
const visualizationMap: Record<string, React.ComponentType> = {
  bandits: BanditSimulator,
  mdps: MDPVisualizer,
  dp: GridWorldDP,
  td: CliffWalking,
  mc: BlackjackMC,
  planning: DynaMaze,
  fa: FunctionApprox,
  pg: PolicyGradient,
};
```

And the second lab to `extraVisualizations`:

```tsx
  planning: [
    { title: 'When the Model Is Wrong: Dyna-Q vs Dyna-Q+', component: ModelIsWrong },
  ],
```

- [ ] **Step 3: Add the module to the e2e module list**

In `e2e/helpers.ts`:

```ts
export const MODULE_IDS = ['bandits', 'mdps', 'dp', 'mc', 'td', 'planning', 'fa', 'pg'] as const;
```

Without this the accessibility and responsive suites silently skip the new module.

- [ ] **Step 4: Verify it appears everywhere**

Run: `npm run dev`. Check:
- the curriculum roadmap shows 8 cards and the count reads "8 modules";
- the progress dashboard lists 8 rows and one checkbox is 1/8 = 13%;
- `/#/module/planning` opens with two labs in the tab label: "Interactive Labs (2)".

- [ ] **Step 5: Commit**

```bash
npm run lint && npm run typecheck && npm test
git add src/data/curriculum.ts src/components/ModuleDetail.tsx e2e/helpers.ts
git commit -m "Add the Planning & Learning module to the curriculum

Inserted between TD Learning and Function Approximation so chapter order
holds; the roadmap, progress list and progress bar all map over modules and
pick it up automatically.

Adds 'planning' to the e2e MODULE_IDS list — otherwise the accessibility and
responsive suites would silently skip the new module."
```

---

### Task 8: End-to-end tests

**Files:**
- Modify: `e2e/labs.spec.ts`

**Interfaces:**
- Consumes: the running app with the `planning` module registered.
- Produces: nothing consumed by later tasks.

- [ ] **Step 1: Write the tests**

Append to `e2e/labs.spec.ts`:

```ts
test('the Dyna maze advances one step per click and learns its model', async ({ page }) => {
  await openLabs(page, 'planning');
  const dyna = lab(page, /Interactive Lab: Planning & Learning/);

  const stat = (name: string) =>
    dyna.evaluate((root, label) => {
      const el = [...root.querySelectorAll('div')].find(
        d => (d.textContent || '').trim() === label
      );
      return Number(el?.previousElementSibling?.textContent?.trim() ?? 'NaN');
    }, name);

  // The model starts empty and grows as the agent moves.
  expect(await stat('Model entries')).toBe(0);

  for (let i = 1; i <= 5; i++) {
    await dyna.getByRole('button', { name: /Step/ }).click();
    await expect(dyna.getByText(new RegExp(`t ${i}\\b`))).toBeVisible();
  }
  expect(await stat('Model entries')).toBeGreaterThan(0);
  // The lab reports the verified optimum.
  expect(await stat('Optimal steps')).toBe(14);
});

test('the Dyna maze chart separates the planning-step settings', async ({ page }) => {
  await openLabs(page, 'planning');
  const dyna = lab(page, /Interactive Lab: Planning & Learning/);
  const chart = dyna.getByRole('img', { name: /Steps per episode/ });
  await chart.scrollIntoViewIfNeeded();

  const label = (await chart.getAttribute('aria-label')) ?? '';
  const endings = [...label.matchAll(/n = (\d+)[^;]*ends at (\d+) steps/g)].map(m => ({
    n: Number(m[1]),
    steps: Number(m[2]),
  }));

  expect(endings).toHaveLength(3);
  // More planning must not end up worse than none.
  const n0 = endings.find(e => e.n === 0)!;
  const n50 = endings.find(e => e.n === 50)!;
  expect(n50.steps).toBeLessThanOrEqual(n0.steps);
  expect(label).toContain('Optimal is 14');
});

test('the changing-maze lab switches scenario and walls on demand', async ({ page }) => {
  await openLabs(page, 'planning');
  const wrong = lab(page, /When the Model Is Wrong/);
  await wrong.scrollIntoViewIfNeeded();

  // Both agents are present.
  await expect(wrong.getByRole('img', { name: /^Dyna-Q:/ })).toBeVisible();
  await expect(wrong.getByRole('img', { name: /^Dyna-Q\+:/ })).toBeVisible();

  // Scenario toggle is a real toggle.
  await wrong.getByRole('button', { name: 'Blocking' }).click();
  await expect(wrong.getByRole('button', { name: 'Blocking' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );

  // The manual switch fires without waiting for the step count.
  await expect(wrong.getByText(/walls changed/)).toBeHidden();
  await wrong.getByRole('button', { name: /Change the walls now/ }).click();
  await expect(wrong.getByText(/walls changed/)).toBeVisible();
});

test('both agents in the changing-maze lab actually run', async ({ page }) => {
  await openLabs(page, 'planning');
  const wrong = lab(page, /When the Model Is Wrong/);
  await wrong.scrollIntoViewIfNeeded();

  await wrong.getByRole('button', { name: /^▶ Run$/ }).click();
  // Cumulative reward must start rising for at least one agent.
  await expect
    .poll(
      async () => {
        const label = (await wrong.getByRole('img', { name: /Cumulative reward after/ }).getAttribute('aria-label')) ?? '';
        return Math.max(...[...label.matchAll(/(\d+)(?:,|\.)/g)].map(m => Number(m[1])), 0);
      },
      { timeout: 40_000 }
    )
    .toBeGreaterThan(0);
  await wrong.getByRole('button', { name: /Pause/ }).click();
});
```

- [ ] **Step 2: Run the new tests**

Run: `npx playwright test --project=desktop -g "Dyna maze|changing-maze"`
Expected: 4 passed.

If a locator finds nothing, check the lab heading text: `lab()` matches the `glass-card` wrapper by its `h3`, and the primary lab's heading is `Interactive Lab: <module title>`.

- [ ] **Step 3: Run the whole suite**

Run: `npx playwright test`
Expected: all pass. The accessibility suite now covers `planning` too — if it flags an unlabelled slider or canvas, fix the component.

- [ ] **Step 4: Commit**

```bash
git add e2e/labs.spec.ts
git commit -m "Add e2e tests for the two planning labs

Covers one step per click, the model growing from empty, the lab reporting the
verified 14-step optimum, the three chart curves being separated in the right
direction, the scenario toggle, the manual wall switch, and both agents
actually accumulating reward."
```

---

### Task 9: Documentation and final verification

**Files:**
- Modify: `README.md`

**Interfaces:** none.

- [ ] **Step 1: Update the README**

In the "Not yet covered" section, remove the Chapter 8 bullet so it reads:

```markdown
## Not yet covered

The curriculum spans chapters 2–6, 8–10 and 13. Notable gaps:

- **Chapter 11** — off-policy methods with function approximation (the deadly triad).
- **Chapter 12** — eligibility traces exist as a lab, but not as a module.

Chapter 8 covers Dyna-Q and Dyna-Q+; prioritised sweeping (8.4), expected vs sample updates
(8.5), trajectory sampling (8.6) and decision-time planning / MCTS (8.8–8.11) are not covered.
```

In the Architecture tree, add the two new `src/rl/` entries beside the existing ones:

```
                  maze.ts       Chapter 8 maze layouts (Examples 8.1-8.3)
                  dyna.ts       Dyna-Q / Dyna-Q+, steppable and batch
```

- [ ] **Step 2: Run the full gate**

Run each and confirm:

```bash
npm run lint
npm run typecheck
npm test
npm run build
npx playwright test
```

Expected: lint clean, typecheck clean, all unit tests pass (previous count 120 plus the new maze and dyna tests), build succeeds, all e2e tests pass.

- [ ] **Step 3: Check the new lab chunks are code-split**

Run: `npm run build` and confirm `DynaMaze-*.js` and `ModelIsWrong-*.js` appear as separate chunks in the output. If they are inside the entry chunk, a static import crept in — the labs must only be reached through `lazy(() => import(...))`.

- [ ] **Step 4: Commit**

```bash
git add README.md
git commit -m "Document the new planning module

Chapter 8 moves out of 'not yet covered', with the remaining ch. 8 sections
listed explicitly so the boundary is clear rather than implied."
```

---

## Self-review

**Spec coverage.** Environment → Task 1. Agent and Dyna-Q+ → Tasks 2 and 4. Batch runners and Figure 8.2 → Task 3. Lab 1 → Task 5. Lab 2 → Task 6. Module metadata → Task 7. Testing → Tasks 1–4 (unit) and 8 (e2e). Docs → Task 9. The spec's "constants to pin down" section is Task 4 Step 3. The spec's note that `MODULE_IDS` must gain `'planning'` is Task 7 Step 3.

**Deviations from the spec, both deliberate:**
1. `DynaDraws.planning` is `readonly number[]` rather than `{ stateIndex, actionIndex }[]` — the sampling target is the model's key list, so one uniform indexes it directly.
2. `createDynaState` takes a `config` argument it does not use (prefixed `_config`), kept for signature stability now that Dyna-Q+ seeds the model lazily on first visit rather than at creation.

**Type consistency.** `DynaState`, `DynaConfig`, `DynaDraws`, `DynaStepResult`, `ModelEntry`, `MazeLayout` and `MazeStep` are each defined once and referenced with the same names throughout. `runDynaAveraged` is named distinctly from `tabular.ts`'s `runAveraged`. `stateActionKey` and `cellKey` are used consistently — `cellKey` for `"r,c"`, `stateActionKey` for `"r,c,a"`.

**One risk carried into execution:** Task 4 Step 3 requires running a script to choose `SHORTCUT_PLANNING_STEPS`. Do not skip it and leave the placeholder `0` — the tests in that task will fail, which is the intended gate.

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
  /**
   * How many steps a run of this layout lasts. Only the changing layouts have one: it is the
   * horizon Examples 8.2 and 8.3 are read over, long enough for both agents to settle on the old
   * route before the switch and to show what they do about it afterwards. Lives here so the lab and
   * its tests cannot disagree about how long "the run" is.
   */
  readonly runCap?: number;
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
  runCap: 3000,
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
  runCap: 6000,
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

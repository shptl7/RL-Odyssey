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

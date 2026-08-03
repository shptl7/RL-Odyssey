import { describe, expect, it } from 'vitest';
import { COLS, GOAL, ROWS, START, initQ, isCliff, isGoal, stepEnv } from './cliff';

/** up, right, down, left */
const UP = 0;
const RIGHT = 1;
const DOWN = 2;
const LEFT = 3;

describe('cliff geometry', () => {
  it('marks exactly the ten cells between start and goal as cliff', () => {
    const cliffCells: string[] = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (isCliff(r, c)) cliffCells.push(`${r},${c}`);
      }
    }
    expect(cliffCells).toEqual([
      '3,1', '3,2', '3,3', '3,4', '3,5', '3,6', '3,7', '3,8', '3,9', '3,10',
    ]);
  });

  it('does not treat start or goal as cliff', () => {
    expect(isCliff(START[0], START[1])).toBe(false);
    expect(isCliff(GOAL[0], GOAL[1])).toBe(false);
  });
});

describe('stepEnv', () => {
  it('charges -1 for an ordinary move', () => {
    const s = stepEnv(0, 0, RIGHT);
    expect(s).toEqual({ r: 0, c: 1, reward: -1, done: false });
  });

  it('keeps the agent in place when it walks into a wall, still charging a step', () => {
    expect(stepEnv(0, 0, UP)).toEqual({ r: 0, c: 0, reward: -1, done: false });
    expect(stepEnv(0, 0, LEFT)).toEqual({ r: 0, c: 0, reward: -1, done: false });
    expect(stepEnv(3, 11, DOWN)).toEqual({ r: 3, c: 11, reward: -1, done: true });
  });

  it('charges -100 and teleports home for the cliff, without ending the episode', () => {
    const s = stepEnv(START[0], START[1], RIGHT);
    expect(s.reward).toBe(-100);
    expect([s.r, s.c]).toEqual([START[0], START[1]]);
    // Critical: falling in must NOT terminate, or the agent never learns to avoid it.
    expect(s.done).toBe(false);
  });

  it('terminates on reaching the goal and still charges -1 for that transition', () => {
    const s = stepEnv(2, 11, DOWN);
    expect(s.done).toBe(true);
    expect(s.reward).toBe(-1);
    expect(isGoal(s.r, s.c)).toBe(true);
  });
});

describe('optimal path', () => {
  it('returns exactly -13, matching Example 6.6', () => {
    // Up out of the start row, twelve steps along the edge, then down into the goal.
    const path = [UP, ...Array(11).fill(RIGHT), DOWN];
    let [r, c] = START;
    let total = 0;
    let done = false;

    for (const a of path) {
      expect(done).toBe(false);
      const s = stepEnv(r, c, a);
      total += s.reward;
      r = s.r;
      c = s.c;
      done = s.done;
    }

    expect(done).toBe(true);
    expect(isGoal(r, c)).toBe(true);
    expect(total).toBe(-13);
  });

  it('never touches the cliff on the safe top-row route', () => {
    const path = [UP, UP, UP, ...Array(11).fill(RIGHT), DOWN, DOWN, DOWN];
    let [r, c] = START;
    let total = 0;
    for (const a of path) {
      const s = stepEnv(r, c, a);
      expect(s.reward).toBe(-1); // no -100 anywhere
      total += s.reward;
      r = s.r;
      c = s.c;
      if (s.done) break;
    }
    // Three up, eleven right, three down = 17 steps.
    expect(total).toBe(-17);
  });
});

describe('initQ', () => {
  it('is a zeroed ROWS x COLS x 4 table', () => {
    const Q = initQ();
    expect(Q).toHaveLength(ROWS);
    expect(Q[0]).toHaveLength(COLS);
    expect(Q[0][0]).toEqual([0, 0, 0, 0]);
    expect(Q.flat().flat().every(v => v === 0)).toBe(true);
  });

  it('returns independent rows, not shared references', () => {
    const Q = initQ();
    Q[0][0][0] = 5;
    expect(Q[1][0][0]).toBe(0);
    expect(Q[0][1][0]).toBe(0);
  });
});

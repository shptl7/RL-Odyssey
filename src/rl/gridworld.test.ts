import { describe, expect, it } from 'vitest';
import {
  COLS,
  GAMMA,
  GOAL,
  GOAL_REWARD,
  ROWS,
  STEP_REWARD,
  actionValue,
  greedyAction,
  initDpState,
  initValues,
  isDecisionState,
  isWall,
  nextState,
  policyEvaluation,
  policyImprovement,
  policyIterationStep,
  solve,
  valueIterationStep,
} from './gridworld';
import { seededRng } from './random';

const zeroRng = () => 0;

describe('dynamics', () => {
  it('blocks movement into walls and boundaries', () => {
    expect(nextState(0, 0, 0)).toEqual([0, 0]); // up off the grid
    expect(nextState(0, 0, 3)).toEqual([0, 0]); // left off the grid
    expect(nextState(4, 4, 2)).toEqual([4, 4]); // down off the grid
    // (1,1) is a wall, so moving down from (0,1) is blocked.
    expect(isWall(1, 1)).toBe(true);
    expect(nextState(0, 1, 2)).toEqual([0, 1]);
  });

  it('moves normally into open cells', () => {
    expect(nextState(0, 0, 1)).toEqual([0, 1]);
    expect(nextState(0, 0, 2)).toEqual([1, 0]);
  });

  it('treats walls and the goal as non-decision states', () => {
    expect(isDecisionState(1, 1)).toBe(false);
    expect(isDecisionState(GOAL[0], GOAL[1])).toBe(false);
    expect(isDecisionState(0, 0)).toBe(true);
  });
});

describe('actionValue', () => {
  it('pays the goal reward for entering the goal', () => {
    const values = initValues();
    // (3,4) -> up -> (2,4)? No: goal is (4,4), so from (4,3) move right.
    expect(actionValue(values, 4, 3, 1)).toBeCloseTo(GOAL_REWARD, 10);
  });

  it('pays the step cost otherwise, discounting the successor value', () => {
    const values = initValues();
    values[0][1] = 10;
    expect(actionValue(values, 0, 0, 1)).toBeCloseTo(STEP_REWARD + GAMMA * 10, 10);
  });
});

describe('valueIterationStep', () => {
  it('leaves walls and the goal at zero', () => {
    let state = initDpState(zeroRng);
    for (let i = 0; i < 30; i++) state = valueIterationStep(state);
    expect(state.values[GOAL[0]][GOAL[1]]).toBe(0);
    expect(state.values[1][1]).toBe(0);
  });

  it('does not mutate the state it was given', () => {
    const state = initDpState(zeroRng);
    const before = JSON.stringify(state);
    valueIterationStep(state);
    expect(JSON.stringify(state)).toBe(before);
  });

  it('is a pure function — repeated calls on the same input match', () => {
    const state = initDpState(zeroRng);
    expect(valueIterationStep(state)).toEqual(valueIterationStep(state));
  });

  it('propagates value outward from the goal one ring per sweep', () => {
    let state = initDpState(zeroRng);

    state = valueIterationStep(state);
    // Neighbours of the goal see it immediately.
    expect(state.values[3][4]).toBeGreaterThan(0);
    expect(state.values[4][3]).toBeGreaterThan(0);
    // A far corner has not heard about it yet.
    expect(state.values[0][0]).toBeCloseTo(STEP_REWARD, 10);

    state = valueIterationStep(state);
    expect(state.values[2][4]).toBeGreaterThan(0);
  });

  it('converges and reports it', () => {
    const solved = solve();
    expect(solved.converged).toBe(true);
    expect(solved.iteration).toBeLessThan(500);
  });
});

describe('converged solution', () => {
  const solved = solve();

  it('gives every reachable decision state a positive value', () => {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (!isDecisionState(r, c)) continue;
        expect(solved.values[r][c]).toBeGreaterThan(0);
      }
    }
  });

  it('values states nearer the goal more highly', () => {
    // (3,4) is one step from the goal; (0,0) is the far corner.
    expect(solved.values[3][4]).toBeGreaterThan(solved.values[0][0]);
    expect(solved.values[4][3]).toBeGreaterThan(solved.values[2][2]);
  });

  it('satisfies the Bellman optimality equation at every decision state', () => {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (!isDecisionState(r, c)) continue;
        const best = Math.max(
          ...[0, 1, 2, 3].map(a => actionValue(solved.values, r, c, a))
        );
        expect(solved.values[r][c]).toBeCloseTo(best, 6);
      }
    }
  });

  it('yields a greedy policy that walks every state to the goal', () => {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (!isDecisionState(r, c)) continue;

        let [cr, cc] = [r, c];
        let steps = 0;
        while (!(cr === GOAL[0] && cc === GOAL[1]) && steps < 100) {
          [cr, cc] = nextState(cr, cc, greedyAction(solved.values, cr, cc));
          steps++;
        }
        expect([cr, cc], `from ${r},${c}`).toEqual([GOAL[0], GOAL[1]]);
      }
    }
  });
});

describe('policy iteration', () => {
  it('reaches the same value function as value iteration', () => {
    let state = initDpState(seededRng(4));
    for (let i = 0; i < 200 && !state.converged; i++) {
      state = policyIterationStep(state);
    }
    expect(state.converged).toBe(true);

    const vi = solve();
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (!isDecisionState(r, c)) continue;
        expect(state.values[r][c]).toBeCloseTo(vi.values[r][c], 3);
      }
    }
  });

  it('converges from any random initial policy', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      let state = initDpState(seededRng(seed));
      let i = 0;
      while (!state.converged && i < 300) {
        state = policyIterationStep(state);
        i++;
      }
      expect(state.converged, `seed ${seed}`).toBe(true);
    }
  });

  it('does not mutate its input', () => {
    const state = initDpState(seededRng(9));
    const before = JSON.stringify(state);
    policyIterationStep(state);
    expect(JSON.stringify(state)).toBe(before);
  });
});

describe('policyEvaluation', () => {
  it('is a no-op for zero sweeps', () => {
    const values = initValues();
    const policy = initDpState(zeroRng).policy;
    expect(policyEvaluation(values, policy, 0)).toEqual(values);
  });

  it('converges to the fixed point of the given policy', () => {
    const state = initDpState(zeroRng);
    const a = policyEvaluation(state.values, state.policy, 400);
    const b = policyEvaluation(a, state.policy, 50);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        expect(b[r][c]).toBeCloseTo(a[r][c], 6);
      }
    }
  });
});

describe('policyImprovement', () => {
  it('reports stability when the policy is already greedy', () => {
    const solved = solve();
    const { policy } = policyImprovement(solved.values, solved.policy);
    const second = policyImprovement(solved.values, policy);
    expect(second.stable).toBe(true);
  });
});

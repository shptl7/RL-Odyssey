import { describe, expect, it } from 'vitest';
import {
  ACTIONS,
  greedyStartValue,
  makeRandomMdp,
  onPolicyCurve,
  uniformCurve,
} from './trajectory';

/** The mean of one sample point across several MDPs — one random MDP is one sample, not a result. */
function meanAt(curves: { value: number[] }[], index: number): number {
  return curves.reduce((sum, c) => sum + c.value[index], 0) / curves.length;
}

describe('random MDPs', () => {
  it('gives every pair b successors drawn from the whole state space', () => {
    const mdp = makeRandomMdp(50, 3, 1);
    expect(mdp.next).toHaveLength(50);

    for (let s = 0; s < mdp.states; s++) {
      expect(mdp.next[s]).toHaveLength(ACTIONS);
      for (let a = 0; a < ACTIONS; a++) {
        expect(mdp.next[s][a]).toHaveLength(3);
        for (const s2 of mdp.next[s][a]) {
          expect(s2).toBeGreaterThanOrEqual(0);
          expect(s2).toBeLessThan(50);
        }
      }
    }
  });

  it('is deterministic for a seed', () => {
    expect(makeRandomMdp(20, 2, 4)).toEqual(makeRandomMdp(20, 2, 4));
    expect(makeRandomMdp(20, 2, 4)).not.toEqual(makeRandomMdp(20, 2, 5));
  });

  it('values the greedy policy by solving the model, not by sampling it', () => {
    // A single state whose two actions loop back to itself: v = r + 0.9 v, so v = r / 0.1 = 10r.
    const mdp = { states: 1, branching: 1, next: [[[0], [0]]], reward: [[1, -1]] };
    expect(greedyStartValue(mdp, [[0, 0]], 200)).toBeCloseTo(10, 3);
    // And the greedy policy is the one Q points at, so preferring the -1 action costs exactly that.
    expect(greedyStartValue(mdp, [[0, 1]], 200)).toBeCloseTo(-10, 3);
  });
});

describe('trajectory sampling against exhaustive sweeps', () => {
  /**
   * The chapter's result, and it needs averaging to be a result at all: a single random MDP is one
   * draw, and on one draw either distribution can win. Five, seeded, over 20,000 expected updates
   * on a thousand-state MDP with b = 1.
   */
  const SEEDS = [100, 101, 102, 103, 104];
  const uniform = SEEDS.map(s => uniformCurve(makeRandomMdp(1000, 1, s), 20000, 20));
  const onPolicy = SEEDS.map(s => onPolicyCurve(makeRandomMdp(1000, 1, s), 20000, 20, 0.1, s));

  it('puts the on-policy distribution ahead early', () => {
    // At 1,000 updates — one update per state, before uniform has finished a single sweep —
    // measured 6.07 against 3.41. The bound is loose enough to survive ordinary variation and
    // tight enough to fail if the advantage disappears.
    const early = 0;
    expect(
      meanAt(onPolicy, early),
      `on-policy ${meanAt(onPolicy, early).toFixed(2)} vs uniform ${meanAt(uniform, early).toFixed(2)}`
    ).toBeGreaterThan(meanAt(uniform, early) * 1.2);
  });

  it('and behind in the long run, which is the honest half of the result', () => {
    // At 20,000 updates: 8.55 for uniform against 7.90. Sampling the on-policy distribution stops
    // paying once the states it neglects start to matter, and the chapter says so.
    const late = 19;
    expect(
      meanAt(uniform, late),
      `uniform ${meanAt(uniform, late).toFixed(2)} vs on-policy ${meanAt(onPolicy, late).toFixed(2)}`
    ).toBeGreaterThan(meanAt(onPolicy, late));
  });

  it('shrinks as the branching factor grows', () => {
    /**
     * The advantage comes from concentrating updates where the agent actually goes. Raise b and each
     * state's successors are spread further across the space, so the on-policy distribution is less
     * concentrated and there is less to gain: measured at 1,000 updates, on-policy leads by 78% at
     * b = 1, by 19% at b = 3, and not at all at b = 10.
     */
    const advantageAt = (b: number) => {
      const u = SEEDS.map(s => uniformCurve(makeRandomMdp(1000, b, s), 5000, 5));
      const p = SEEDS.map(s => onPolicyCurve(makeRandomMdp(1000, b, s), 5000, 5, 0.1, s));
      return meanAt(p, 0) - meanAt(u, 0);
    };

    expect(advantageAt(1)).toBeGreaterThan(advantageAt(10));
  });

  it('is deterministic', () => {
    const mdp = makeRandomMdp(200, 2, 8);
    expect(onPolicyCurve(mdp, 2000, 10, 0.1, 8)).toEqual(onPolicyCurve(mdp, 2000, 10, 0.1, 8));
    expect(uniformCurve(mdp, 2000, 10)).toEqual(uniformCurve(mdp, 2000, 10));
  });
});

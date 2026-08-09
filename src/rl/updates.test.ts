import { describe, expect, it } from 'vitest';
import {
  BRANCHING_FACTORS,
  analyticSampleError,
  expectedUpdateCost,
  sampleUpdateCurve,
} from './updates';

/**
 * The point of this module is that the closed form is not asserted, it is checked. If the two ever
 * part company, one of them is wrong and the figure built on them is teaching something false.
 */

describe('sample updates', () => {
  it('lands on the closed form it is supposed to', () => {
    // 2,000 trials is where the simulation settles to within a few percent of the analytic curve
    // across this whole range; at 200 it is visibly noisy at small t, and at 20,000 it is slow and
    // no closer.
    for (const b of [2, 10, 100]) {
      const simulated = sampleUpdateCurve(b, 60, 2000, 7);

      // Skipping t = 1: a single draw has an error whose own sampling distribution is wide enough
      // that 2,000 trials still leaves several percent, and the interesting part of the curve is
      // not there anyway.
      for (const t of [4, 16, 32, 60]) {
        const analytic = analyticSampleError(b, t);
        const measured = simulated[t - 1];
        expect(
          Math.abs(measured - analytic) / analytic,
          `b=${b} t=${t}: simulated ${measured.toFixed(4)} against analytic ${analytic.toFixed(4)}`
        ).toBeLessThan(0.12);
      }
    }
  });

  it('falls, and keeps falling, with more computation', () => {
    const curve = sampleUpdateCurve(50, 40, 800, 11);
    for (let t = 8; t < curve.length; t++) {
      // Monotone in expectation rather than in every step, so this compares across a gap wide
      // enough that sampling noise cannot invert it.
      if (t + 8 < curve.length) {
        expect(curve[t + 8], `error rose between t=${t + 1} and t=${t + 9}`).toBeLessThan(curve[t]);
      }
    }
  });

  it('gets most of the way there in the time one expected update costs', () => {
    /**
     * The chapter's actual claim. At t = b the sample-update error is sqrt(b-1)/b, which falls as
     * b grows: at b = 100 it is under a tenth of a standard deviation, reached without ever
     * enumerating the hundred successors.
     */
    for (const b of [10, 100, 200]) {
      const atExpectedCost = analyticSampleError(b, expectedUpdateCost(b));
      expect(atExpectedCost, `b=${b}`).toBeLessThan(1 / Math.sqrt(b - 1) + 0.001);
      expect(atExpectedCost).toBeGreaterThan(0);
    }

    // And it improves with b, which is why the argument is about large branching factors.
    expect(analyticSampleError(200, 200)).toBeLessThan(analyticSampleError(10, 10));
  });

  it('never reaches zero, which the expected update does', () => {
    // An expected update is exact and a sample update is not, however much computation it gets.
    // The lab's caption has to say this, so the module had better mean it.
    expect(analyticSampleError(100, 1_000_000)).toBeGreaterThan(0);
    expect(analyticSampleError(1, 1), 'no branching means nothing to sample').toBe(0);
  });

  it('costs b sample updates to do one expected update', () => {
    for (const b of BRANCHING_FACTORS) {
      expect(expectedUpdateCost(b)).toBe(b);
    }
  });

  it('is deterministic for a given seed', () => {
    expect(sampleUpdateCurve(20, 10, 50, 3)).toEqual(sampleUpdateCurve(20, 10, 50, 3));
    expect(sampleUpdateCurve(20, 10, 50, 3)).not.toEqual(sampleUpdateCurve(20, 10, 50, 4));
  });
});

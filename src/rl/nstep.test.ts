import { describe, expect, it } from 'vitest';
import { seededRng, type Rng } from './random';
import {
  ALPHAS,
  GAMMA,
  NUM_STATES,
  N_VALUES,
  START,
  TRUE_VALUES,
  alphaSweep,
  meanRmsError,
  nStepTdEpisode,
  rmsError,
} from './nstep';

/**
 * n-step TD is checked against two things it is supposed to contain, not against itself.
 *
 * At n = 1 it must be TD(0), and at n past the length of any episode it must be constant-alpha
 * Monte Carlo. Both of those are written out below, independently, in a handful of lines each — so
 * if the tail-index bookkeeping in `nStepTdEpisode` is wrong, two of these fail rather than every
 * curve moving together and still looking plausible.
 */

/** TD(0) on the same walk, written directly. */
function td0Episode(values: number[], alpha: number, rng: Rng): void {
  let state = START;
  for (;;) {
    const next = rng() < 0.5 ? state - 1 : state + 1;
    const terminal = next < 0 || next >= NUM_STATES;
    const reward = next < 0 ? -1 : next >= NUM_STATES ? 1 : 0;
    const bootstrap = terminal ? 0 : values[next];
    values[state] += alpha * (reward + GAMMA * bootstrap - values[state]);
    if (terminal) return;
    state = next;
  }
}

/** Constant-alpha every-visit Monte Carlo on the same walk, written directly. */
function mcEpisode(values: number[], alpha: number, rng: Rng): void {
  const visited: number[] = [];
  let state = START;

  for (;;) {
    visited.push(state);
    const next = rng() < 0.5 ? state - 1 : state + 1;
    if (next < 0 || next >= NUM_STATES) {
      // Every reward before termination is zero and gamma is 1, so the return from every visited
      // state is the same terminal payout.
      const outcome = next < 0 ? -1 : 1;
      for (const s of visited) values[s] += alpha * (outcome - values[s]);
      return;
    }
    state = next;
  }
}

describe('the 19-state walk', () => {
  it('has true values that satisfy the Bellman equation', () => {
    /**
     * The source of truth for every error this module reports. Checked rather than asserted as a
     * literal: v(s) must be the average of its two neighbours' values, with a terminal counting as
     * its payout. A linear ramp is the only thing that does that, so this catches an off-by-one in
     * the endpoints — which would shift every reported error by a constant and be invisible.
     */
    for (let s = 0; s < NUM_STATES; s++) {
      const left = s - 1 < 0 ? -1 : TRUE_VALUES[s - 1];
      const right = s + 1 >= NUM_STATES ? 1 : TRUE_VALUES[s + 1];
      expect(TRUE_VALUES[s], `state ${s}`).toBeCloseTo(0.5 * left + 0.5 * right, 12);
    }
  });

  it('runs from -0.9 to 0.9 with zero in the middle', () => {
    expect(TRUE_VALUES[0]).toBeCloseTo(-0.9, 12);
    expect(TRUE_VALUES[NUM_STATES - 1]).toBeCloseTo(0.9, 12);
    expect(TRUE_VALUES[START]).toBeCloseTo(0, 12);
  });

  it('reports zero error for the true values and something for anything else', () => {
    expect(rmsError(TRUE_VALUES)).toBeCloseTo(0, 12);
    expect(rmsError(new Array<number>(NUM_STATES).fill(0))).toBeGreaterThan(0.5);
  });
});

describe('n-step TD contains the two methods it interpolates', () => {
  it('is exactly TD(0) at n = 1', () => {
    // Same seed on both sides, so both walk the identical episodes. Any difference is the update.
    const fromNStep = new Array<number>(NUM_STATES).fill(0);
    const fromTd0 = new Array<number>(NUM_STATES).fill(0);
    const a = seededRng(7);
    const b = seededRng(7);

    for (let episode = 0; episode < 25; episode++) {
      nStepTdEpisode(fromNStep, 1, 0.1, a);
      td0Episode(fromTd0, 0.1, b);
    }

    for (let s = 0; s < NUM_STATES; s++) {
      expect(fromNStep[s], `state ${s}`).toBeCloseTo(fromTd0[s], 12);
    }
  });

  it('is exactly Monte Carlo once n outruns the episode', () => {
    /**
     * With n larger than any episode this walk produces, no update ever bootstraps, so every state
     * is moved toward the actual terminal payout — which is constant-alpha MC. 5000 is far past the
     * length of a 19-state walk; the assertion below would fail loudly if an episode ever reached
     * it, because the bootstrap term would come back for that episode alone.
     */
    const fromNStep = new Array<number>(NUM_STATES).fill(0);
    const fromMc = new Array<number>(NUM_STATES).fill(0);
    const a = seededRng(11);
    const b = seededRng(11);

    for (let episode = 0; episode < 25; episode++) {
      nStepTdEpisode(fromNStep, 5000, 0.05, a);
      mcEpisode(fromMc, 0.05, b);
    }

    for (let s = 0; s < NUM_STATES; s++) {
      expect(fromNStep[s], `state ${s}`).toBeCloseTo(fromMc[s], 12);
    }
  });
});

describe('learning', () => {
  it('moves the values toward the answer', () => {
    const values = new Array<number>(NUM_STATES).fill(0);
    const before = rmsError(values);
    const rng = seededRng(13);
    for (let episode = 0; episode < 200; episode++) nStepTdEpisode(values, 4, 0.1, rng);
    expect(rmsError(values)).toBeLessThan(before / 2);
  });

  it('leaves the values alone at a step size of zero', () => {
    const values = new Array<number>(NUM_STATES).fill(0.5);
    const rng = seededRng(17);
    for (let episode = 0; episode < 10; episode++) nStepTdEpisode(values, 4, 0, rng);
    expect(values.every(v => v === 0.5)).toBe(true);
  });

  it('is deterministic for a seed', () => {
    expect(meanRmsError(4, 0.4, 10, 20, 19)).toBe(meanRmsError(4, 0.4, 10, 20, 19));
    expect(meanRmsError(4, 0.4, 10, 20, 19)).not.toBe(meanRmsError(4, 0.4, 10, 20, 23));
  });
});

describe('the comparison the chapter is about', () => {
  const curves = alphaSweep(10, 40, 29);

  it('sweeps every n over every step size', () => {
    expect(curves.map(c => c.n)).toEqual([...N_VALUES]);
    for (const curve of curves) {
      expect(curve.errors, `n = ${curve.n}`).toHaveLength(ALPHAS.length);
      expect(curve.errors.every(Number.isFinite), `n = ${curve.n} finite`).toBe(true);
    }
  });

  it('finds an interior n better than either end', () => {
    /**
     * The chapter's actual claim, and the reason this module exists. Each n is judged at its own
     * best step size, because comparing them at a shared alpha would only show that different n
     * want different alphas.
     */
    const best = new Map(curves.map(c => [c.n, c.bestError]));
    const oneStep = best.get(1)!;
    const longest = best.get(32)!;
    const interior = Math.min(best.get(2)!, best.get(4)!, best.get(8)!);

    expect(interior, 'beats one-step TD').toBeLessThan(oneStep);
    expect(interior, 'beats the longest n on offer').toBeLessThan(longest);
  });

  it('wants a smaller step size the longer the return is', () => {
    // A longer return carries more of the episode's noise, so the same alpha does more damage. The
    // curves' minima therefore march leftward, which is the shape of the figure.
    const bestAlphaFor = new Map(curves.map(c => [c.n, c.bestAlpha]));
    expect(bestAlphaFor.get(32)!).toBeLessThan(bestAlphaFor.get(1)!);
  });

  it('degrades at a step size of one, for every n', () => {
    // Alpha = 1 replaces the estimate with a single noisy target outright. Nothing should be at its
    // best there; if something were, the sweep is not reaching the range the figure is about.
    for (const curve of curves) {
      expect(curve.bestAlpha, `n = ${curve.n}`).toBeLessThan(1);
    }
  });
});

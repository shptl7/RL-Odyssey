import { describe, expect, it } from 'vitest';
import {
  ALPHA,
  DEFAULT_TRIAD_CONFIG,
  GAMMA,
  INITIAL_WEIGHTS,
  NUM_STATES,
  NUM_WEIGHTS,
  bairdStep,
  createBairdState,
  drawBaird,
  features,
  runBaird,
  value,
  type TriadConfig,
} from './baird';
import { seededRng } from './random';

const SEEDS = [1, 2, 3, 4, 5];
const STEPS = 5000;

describe('Baird features', () => {
  it('alias states onto shared weights', () => {
    // States 0-5 each own one weight at value 2 and share weight 7 at value 1.
    for (let s = 0; s < 6; s++) {
      const f = features(s, 'aliased');
      expect(f[s], `state ${s}`).toBe(2);
      expect(f[7], `state ${s} shared`).toBe(1);
      expect(f.filter(x => x !== 0)).toHaveLength(2);
    }
    // State 6 owns weight 6 at value 1 and takes a double share of weight 7.
    const last = features(6, 'aliased');
    expect(last[6]).toBe(1);
    expect(last[7]).toBe(2);
  });

  it('give every state its own weight in tabular mode', () => {
    for (let s = 0; s < NUM_STATES; s++) {
      const f = features(s, 'tabular');
      expect(f[s]).toBe(1);
      expect(f.filter(x => x !== 0)).toHaveLength(1);
    }
  });
});

describe('the true value function', () => {
  it('is zero everywhere and exactly representable', () => {
    // Every reward is zero, so every return is zero. The weights that express it exist — which is
    // what makes the divergence damning rather than a limitation of the approximator.
    const zero = new Array<number>(NUM_WEIGHTS).fill(0);
    for (let s = 0; s < NUM_STATES; s++) {
      expect(value(zero, s, 'aliased'), `state ${s}`).toBe(0);
      expect(value(zero, s, 'tabular'), `state ${s}`).toBe(0);
    }
  });
});

describe('off-policy semi-gradient TD on Baird', () => {
  it('diverges with all three ingredients present', () => {
    // The anchor. Measured on this machine: 6.6e6, 1.6e6, 6.8e6, 1.0e7, 6.2e6 over seeds 1-5. The
    // bound sits about 1.2 orders of magnitude below the smallest measurement (1.626e6, seed 2),
    // so it fails loudly if divergence stops without being so tight that ordinary variation trips
    // it.
    for (const seed of SEEDS) {
      const { maxAbsWeight } = runBaird(DEFAULT_TRIAD_CONFIG, STEPS, seed);
      expect(maxAbsWeight, `seed ${seed}`).toBeGreaterThan(1e5);
    }
  });

  it('stays bounded with tabular features', () => {
    const config: TriadConfig = { ...DEFAULT_TRIAD_CONFIG, featureMode: 'tabular' };
    for (const seed of SEEDS) {
      expect(runBaird(config, STEPS, seed).maxAbsWeight, `seed ${seed}`).toBeLessThan(100);
    }
  });

  it('stays bounded on-policy', () => {
    const config: TriadConfig = { ...DEFAULT_TRIAD_CONFIG, offPolicy: false };
    for (const seed of SEEDS) {
      expect(runBaird(config, STEPS, seed).maxAbsWeight, `seed ${seed}`).toBeLessThan(100);
    }
  });

  it('stays bounded without bootstrapping', () => {
    const config: TriadConfig = { ...DEFAULT_TRIAD_CONFIG, gamma: 0 };
    for (const seed of SEEDS) {
      expect(runBaird(config, STEPS, seed).maxAbsWeight, `seed ${seed}`).toBeLessThan(100);
    }
  });

  it('bounds the no-bootstrapping run by learning, not by doing nothing', () => {
    /**
     * This is the test that rejects the design that was nearly shipped. An n-step return was the
     * obvious way to remove bootstrapping, but off-policy importance sampling zeroes the ratio on
     * every dashed action, so an n-step update survives only if the behaviour policy picks solid n
     * times running — probability 3.5e-9 at n = 10. The weights would have stayed bounded because
     * nothing ever fired.
     *
     * gamma = 0 removes bootstrapping without that artefact, and this pins the difference: it must
     * perform comparably many updates to the diverging run, and it must reach the right answer.
     */
    const diverging = runBaird(DEFAULT_TRIAD_CONFIG, STEPS, 1);
    const noBootstrap = runBaird({ ...DEFAULT_TRIAD_CONFIG, gamma: 0 }, STEPS, 1);

    expect(noBootstrap.updates).toBeGreaterThan(diverging.updates * 0.5);
    for (let s = 0; s < NUM_STATES; s++) {
      expect(Math.abs(value(noBootstrap.weights, s, 'aliased')), `state ${s}`).toBeLessThan(0.5);
    }
  });
});

describe('bairdStep purity', () => {
  const config = DEFAULT_TRIAD_CONFIG;

  it('does not mutate the state it was given', () => {
    const rng = seededRng(4);
    let state = createBairdState();
    for (let i = 0; i < 10; i++) state = bairdStep(state, config, drawBaird(rng));

    const snapshot = JSON.stringify(state);
    bairdStep(state, config, drawBaird(rng));
    expect(JSON.stringify(state)).toBe(snapshot);
  });

  it('is idempotent — replaying the same draws gives the same result', () => {
    // The lab calls this from a React state updater, which StrictMode double-invokes.
    const rng = seededRng(9);
    let state = createBairdState();
    for (let i = 0; i < 40; i++) {
      const draws = drawBaird(rng);
      const a = bairdStep(state, config, draws);
      const b = bairdStep(state, config, draws);
      expect(b).toEqual(a);
      state = a;
    }
  });

  it('starts from the documented weights', () => {
    expect(createBairdState().weights).toEqual([...INITIAL_WEIGHTS]);
    expect(GAMMA).toBe(0.99);
    expect(ALPHA).toBe(0.01);
  });
});

/**
 * Chapter 11's second half, on the problem the first half is about.
 *
 * The claim these methods make is not "faster" but "does not leave" — so the assertions below are
 * about boundedness and about where the values end up, checked at the same 5000 steps, the same
 * seeds and the same three legs the divergence uses. Nothing about the problem is relaxed.
 */
describe('the methods that keep all three legs', () => {
  it('TDC stays bounded where the semi-gradient rule leaves', () => {
    /**
     * Measured on this machine: max |w| is 10 on every seed, which is w6's own starting value —
     * nothing ever exceeds where the run began. The semi-gradient rule reaches 10^6 to 10^7 on the
     * same seeds, so the bound below sits five orders of magnitude clear of that and still an order
     * clear of what TDC actually does.
     */
    for (const seed of SEEDS) {
      const { maxAbsWeight } = runBaird({ ...DEFAULT_TRIAD_CONFIG, method: 'tdc' }, STEPS, seed);
      expect(maxAbsWeight, `seed ${seed}`).toBeLessThan(100);
    }
  });

  it('TDC keeps going in the right direction rather than merely stalling', () => {
    /**
     * Bounded is not the same as learning, and a rule that did nothing would pass the test above.
     * The values must be closer to the truth — zero everywhere — after a long run than after a
     * short one. They are not close to zero at either length: on this problem TDC descends the
     * projected error very slowly, reaching about 0.05 only after millions of updates. Asserting it
     * had converged by 5000 steps would be asserting something false.
     */
    const short = runBaird({ ...DEFAULT_TRIAD_CONFIG, method: 'tdc' }, 2000, 1);
    const long = runBaird({ ...DEFAULT_TRIAD_CONFIG, method: 'tdc' }, 200000, 1);
    const worst = (weights: readonly number[]) =>
      Math.max(...Array.from({ length: NUM_STATES }, (_, s) => Math.abs(value(weights, s, 'aliased'))));

    expect(worst(long.weights)).toBeLessThan(worst(short.weights));
  });

  it('emphatic TD beats the semi-gradient rule and is still not usable here', () => {
    /**
     * Two measurements, both true, and the second is the one worth having.
     *
     * Emphatic TD converges in expectation on this problem. Its followon trace multiplies by about
     * seven every time the behaviour policy takes the target policy's action, and runs of those are
     * rare in exactly the proportion that makes the mean finite and the variance not — so a single
     * sampled run leaves anyway, later and from a lower altitude than the semi-gradient rule. That
     * is a reported property of the method rather than a defect in this implementation, and it is
     * why the figure does not offer it.
     */
    for (const seed of SEEDS) {
      const emphatic = runBaird({ ...DEFAULT_TRIAD_CONFIG, method: 'emphatic' }, STEPS, seed);
      const semiGradient = runBaird(DEFAULT_TRIAD_CONFIG, STEPS, seed);
      expect(emphatic.maxAbsWeight, `seed ${seed} vs semi-gradient`).toBeLessThan(
        semiGradient.maxAbsWeight
      );
    }

    // And left long enough, it goes anyway.
    expect(runBaird({ ...DEFAULT_TRIAD_CONFIG, method: 'emphatic' }, 50000, 1).maxAbsWeight)
      .toBeGreaterThan(1e10);
  });

  it('advances the followon trace on every step, including the ones that update nothing', () => {
    /**
     * The trace is a claim about the history, not about the updates. A dashed action contributes no
     * update at all off-policy, but it does reset how much the target policy would have followed
     * this way — so a version that only advanced the trace when an update fired would be counting
     * from a history that never happened.
     */
    const config: TriadConfig = { ...DEFAULT_TRIAD_CONFIG, method: 'emphatic' };
    const rng = seededRng(3);
    let state = createBairdState();
    let sawSkippedUpdate = false;

    for (let i = 0; i < 200; i++) {
      const before = state;
      state = bairdStep(before, config, drawBaird(rng));
      expect(state.followon, `step ${i}`).toBeCloseTo(
        1 + config.gamma * before.lastRho * before.followon,
        10
      );
      if (state.updates === before.updates) sawSkippedUpdate = true;
    }

    // Guards the guard: if every step updated, the assertion above never met the case it is for.
    expect(sawSkippedUpdate, 'a dashed action never came up in 200 steps').toBe(true);
  });

  it('leaves the helper vector alone unless TDC is the method', () => {
    const rng = seededRng(5);
    for (const method of ['semi-gradient', 'emphatic'] as const) {
      let state = createBairdState();
      for (let i = 0; i < 200; i++) {
        state = bairdStep(state, { ...DEFAULT_TRIAD_CONFIG, method }, drawBaird(rng));
      }
      expect(state.helper.every(h => h === 0), method).toBe(true);
    }
  });
});

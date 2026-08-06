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

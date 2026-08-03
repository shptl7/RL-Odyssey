import { describe, expect, it } from 'vitest';
import {
  drawSample,
  featureCount,
  getFeatures,
  gridError,
  hasDiverged,
  initWeights,
  meanSquaredError,
  predict,
  rbfCenters,
  rbfWidth,
  sgdStep,
  trueFn,
  type BasisType,
} from './approx';
import { seededRng } from './random';

const BASES: BasisType[] = ['fourier', 'polynomial', 'rbf'];

describe('feature vectors', () => {
  it('has a stable length for a given basis and complexity', () => {
    for (const basis of BASES) {
      for (let k = 1; k <= 8; k++) {
        const n = featureCount(basis, k);
        for (const x of [0, 0.25, 0.5, 1]) {
          expect(getFeatures(x, basis, k)).toHaveLength(n);
        }
      }
    }
  });

  it('fourier has 2k+1 features and starts with the bias term', () => {
    expect(featureCount('fourier', 3)).toBe(7);
    expect(getFeatures(0.3, 'fourier', 3)[0]).toBe(1);
  });

  it('polynomial has degree+1 features, ascending powers', () => {
    expect(featureCount('polynomial', 4)).toBe(5);
    const f = getFeatures(2, 'polynomial', 3);
    expect(f).toEqual([1, 2, 4, 8]);
  });

  it('rbf peaks at 1 on its own centre', () => {
    const k = 4;
    const centers = rbfCenters(k);
    const f = getFeatures(0, 'rbf', k); // first centre sits at x = 0
    expect(f[1]).toBeCloseTo(1, 10);
    expect(featureCount('rbf', k)).toBe(centers + 1);
  });

  it('never divides by zero when computing rbf spacing', () => {
    for (let k = 1; k <= 8; k++) {
      expect(Number.isFinite(rbfWidth(k))).toBe(true);
      expect(rbfWidth(k)).toBeGreaterThan(0);
      for (const v of getFeatures(0.5, 'rbf', k)) expect(Number.isFinite(v)).toBe(true);
    }
  });

  it('produces only finite features across the input range', () => {
    for (const basis of BASES) {
      for (let i = 0; i <= 20; i++) {
        for (const v of getFeatures(i / 20, basis, 8)) {
          expect(Number.isFinite(v)).toBe(true);
        }
      }
    }
  });
});

describe('predict', () => {
  it('is zero when all weights are zero', () => {
    expect(predict(0.4, [0, 0, 0, 0, 0, 0, 0], 'fourier', 3)).toBe(0);
  });

  it('is the plain dot product of weights and features', () => {
    const weights = [2, 3, 4, 5];
    const x = 0.7;
    const f = getFeatures(x, 'polynomial', 3);
    const expected = weights.reduce((s, w, i) => s + w * f[i], 0);
    expect(predict(x, weights, 'polynomial', 3)).toBeCloseTo(expected, 12);
  });
});

describe('sgdStep', () => {
  it('does not mutate the weights it was given', () => {
    const weights = initWeights('fourier', 3, seededRng(1));
    const before = [...weights];
    sgdStep(weights, { x: 0.5, y: 1 }, 'fourier', 3, 0.1);
    expect(weights).toEqual(before);
  });

  it('moves the prediction toward the sample', () => {
    const basis: BasisType = 'rbf';
    const k = 4;
    let weights = initWeights(basis, k, seededRng(2));
    const sample = { x: 0.5, y: 0.8 };

    const errBefore = Math.abs(sample.y - predict(sample.x, weights, basis, k));
    weights = sgdStep(weights, sample, basis, k, 0.2);
    const errAfter = Math.abs(sample.y - predict(sample.x, weights, basis, k));

    expect(errAfter).toBeLessThan(errBefore);
  });

  it('leaves weights untouched when the error is zero', () => {
    const basis: BasisType = 'fourier';
    const weights = initWeights(basis, 2, seededRng(3));
    const x = 0.33;
    const y = predict(x, weights, basis, 2);
    const next = sgdStep(weights, { x, y }, basis, 2, 0.5);
    next.forEach((w, i) => expect(w).toBeCloseTo(weights[i], 12));
  });
});

describe('learning the target function', () => {
  it('reduces true error substantially with a fourier basis', () => {
    const basis: BasisType = 'fourier';
    const k = 4;
    const rng = seededRng(1234);
    let weights = initWeights(basis, k, rng);

    const before = gridError(weights, basis, k);
    for (let i = 0; i < 20_000; i++) {
      weights = sgdStep(weights, drawSample(rng, 0.02), basis, k, 0.05);
    }
    const after = gridError(weights, basis, k);

    expect(after).toBeLessThan(before * 0.1);
    expect(after).toBeLessThan(0.01);
  });

  it('recovers the target closely enough to track its shape', () => {
    const basis: BasisType = 'fourier';
    const k = 4;
    const rng = seededRng(99);
    let weights = initWeights(basis, k, rng);
    for (let i = 0; i < 30_000; i++) {
      weights = sgdStep(weights, drawSample(rng, 0.01), basis, k, 0.05);
    }

    for (const x of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      expect(predict(x, weights, basis, k)).toBeCloseTo(trueFn(x), 1);
    }
  });

  it('an rbf basis also converges', () => {
    const basis: BasisType = 'rbf';
    const k = 8;
    const rng = seededRng(7);
    let weights = initWeights(basis, k, rng);
    const before = gridError(weights, basis, k);
    for (let i = 0; i < 30_000; i++) {
      weights = sgdStep(weights, drawSample(rng, 0.02), basis, k, 0.1);
    }
    expect(gridError(weights, basis, k)).toBeLessThan(before);
  });
});

describe('meanSquaredError', () => {
  it('is zero on an empty sample set', () => {
    expect(meanSquaredError([1, 2], [], 'polynomial', 1)).toBe(0);
  });

  it('matches a hand-computed value', () => {
    // With weights [0] on a degree-0 polynomial, v̂(x) = 0 for all x.
    const samples = [
      { x: 0, y: 2 },
      { x: 1, y: -4 },
    ];
    expect(meanSquaredError([0], samples, 'polynomial', 0)).toBeCloseTo((4 + 16) / 2, 10);
  });
});

describe('hasDiverged', () => {
  it('flags non-finite and enormous weights', () => {
    expect(hasDiverged([1, 2, 3])).toBe(false);
    expect(hasDiverged([1, Infinity])).toBe(true);
    expect(hasDiverged([NaN])).toBe(true);
    expect(hasDiverged([1e9])).toBe(true);
  });
});

describe('stability across the step sizes the UI exposes', () => {
  /** Train until divergence or the step budget runs out. */
  const train = (basis: BasisType, k: number, alpha: number, steps = 20_000) => {
    const rng = seededRng(1);
    let w = initWeights(basis, k, rng);
    for (let i = 0; i < steps; i++) {
      w = sgdStep(w, drawSample(rng, 0.1), basis, k, alpha);
      if (hasDiverged(w)) return { diverged: true, step: i, weights: w };
    }
    return { diverged: false, step: -1, weights: w };
  };

  // These pin the claims made in the lab's explanatory text.
  it('fourier diverges at the top of the alpha slider', () => {
    const result = train('fourier', 8, 0.5);
    expect(result.diverged).toBe(true);
    expect(result.step).toBeLessThan(200);
  });

  it('polynomial does NOT diverge at the top of the slider, it just fits badly', () => {
    const result = train('polynomial', 8, 0.5);
    expect(result.diverged).toBe(false);
    // Noticeably worse than a well-tuned run, but finite and bounded.
    expect(gridError(result.weights, 'polynomial', 8)).toBeGreaterThan(0.1);
  });

  it('rbf tolerates the largest step size of the three', () => {
    expect(train('rbf', 8, 0.5).diverged).toBe(false);
  });

  it('every basis is stable at the default alpha', () => {
    for (const basis of BASES) {
      expect(train(basis, 8, 0.1).diverged, basis).toBe(false);
    }
  });
});

describe('drawSample', () => {
  it('samples x in [0,1) and y near the target', () => {
    const rng = seededRng(5);
    for (let i = 0; i < 2000; i++) {
      const s = drawSample(rng, 0.1);
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.x).toBeLessThan(1);
      // Within a few noise standard deviations of the truth.
      expect(Math.abs(s.y - trueFn(s.x))).toBeLessThan(0.6);
    }
  });
});

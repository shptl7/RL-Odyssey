import { describe, expect, it } from 'vitest';
import {
  argmax,
  argmaxRandomTies,
  argmaxTiesFromDraw,
  gauss,
  sampleBeta,
  sampleGamma,
  seededRng,
} from './random';

describe('seededRng', () => {
  it('is deterministic for a given seed', () => {
    const a = seededRng(42);
    const b = seededRng(42);
    const first = Array.from({ length: 20 }, () => a());
    const second = Array.from({ length: 20 }, () => b());
    expect(first).toEqual(second);
  });

  it('differs between seeds', () => {
    const a = seededRng(1);
    const b = seededRng(2);
    expect(a()).not.toBe(b());
  });

  it('stays in [0,1)', () => {
    const rng = seededRng(7);
    for (let i = 0; i < 5000; i++) {
      const v = rng();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('argmax', () => {
  it('returns the index of the largest value', () => {
    expect(argmax([1, 5, 3])).toBe(1);
    expect(argmax([-2, -9, -1])).toBe(2);
  });

  it('is deterministic on ties, taking the first', () => {
    expect(argmax([0, 0, 0])).toBe(0);
    expect(argmax([3, 3, 1])).toBe(0);
  });
});

describe('argmaxRandomTies', () => {
  it('still picks the unique maximum', () => {
    const rng = seededRng(3);
    for (let i = 0; i < 100; i++) {
      expect(argmaxRandomTies([1, 9, 4], rng)).toBe(1);
    }
  });

  it('spreads uniformly across tied maxima', () => {
    const rng = seededRng(11);
    const counts = [0, 0, 0, 0];
    const draws = 40_000;
    for (let i = 0; i < draws; i++) counts[argmaxRandomTies([0, 0, 0, 0], rng)]++;

    // Each of the four should land near 25%.
    for (const c of counts) {
      expect(c / draws).toBeGreaterThan(0.22);
      expect(c / draws).toBeLessThan(0.28);
    }
  });

  it('only ties among the maxima, never a lower value', () => {
    const rng = seededRng(5);
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) seen.add(argmaxRandomTies([5, 5, 1, -3], rng));
    expect([...seen].sort()).toEqual([0, 1]);
  });
});

describe('argmaxTiesFromDraw', () => {
  it('still picks the unique maximum regardless of the draw', () => {
    for (const u of [0, 0.3, 0.5, 0.999999]) {
      expect(argmaxTiesFromDraw([1, 9, 4], u)).toBe(1);
    }
  });

  it('spreads uniformly across tied maxima as the draw sweeps [0,1)', () => {
    const rng = seededRng(41);
    const counts = [0, 0, 0, 0];
    const draws = 40_000;
    for (let i = 0; i < draws; i++) counts[argmaxTiesFromDraw([0, 0, 0, 0], rng())]++;

    // Each of the four should land near 25%.
    for (const c of counts) {
      expect(c / draws).toBeGreaterThan(0.22);
      expect(c / draws).toBeLessThan(0.28);
    }
  });

  it('only ties among the maxima, never a lower value', () => {
    const rng = seededRng(9);
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) seen.add(argmaxTiesFromDraw([5, 5, 1, -3], rng()));
    expect([...seen].sort()).toEqual([0, 1]);
  });

  it('clamps at the top end so a draw at (or approaching) 1 stays in range', () => {
    // Un-clamped, floor(u * ties.length) would equal ties.length here and index past the end.
    expect(argmaxTiesFromDraw([0, 0, 0, 0], 1)).toBe(3);
    expect(argmaxTiesFromDraw([7, 7, 7], 0.999999999999999)).toBe(2);
  });
});

describe('gauss', () => {
  it('has approximately zero mean and unit variance', () => {
    const rng = seededRng(99);
    const n = 200_000;
    let sum = 0;
    let sumSq = 0;
    for (let i = 0; i < n; i++) {
      const z = gauss(rng);
      sum += z;
      sumSq += z * z;
    }
    const mean = sum / n;
    const variance = sumSq / n - mean * mean;
    expect(Math.abs(mean)).toBeLessThan(0.02);
    expect(variance).toBeGreaterThan(0.95);
    expect(variance).toBeLessThan(1.05);
  });
});

describe('sampleGamma', () => {
  it('has mean approximately equal to its shape', () => {
    const rng = seededRng(1234);
    for (const shape of [0.5, 1, 3, 40]) {
      const n = 40_000;
      let sum = 0;
      for (let i = 0; i < n; i++) sum += sampleGamma(shape, rng);
      const mean = sum / n;
      // Var = shape, so the standard error is sqrt(shape/n); 4% tolerance is generous.
      expect(mean).toBeGreaterThan(shape * 0.96);
      expect(mean).toBeLessThan(shape * 1.04);
    }
  });

  it('is always positive', () => {
    const rng = seededRng(77);
    for (let i = 0; i < 5000; i++) {
      expect(sampleGamma(0.3, rng)).toBeGreaterThan(0);
    }
  });
});

describe('sampleBeta', () => {
  it('stays within [0,1]', () => {
    const rng = seededRng(2024);
    for (let i = 0; i < 20_000; i++) {
      const v = sampleBeta(2, 5, rng);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it('has mean a/(a+b)', () => {
    const rng = seededRng(31337);
    for (const [a, b] of [
      [1, 1],
      [3, 7],
      [20, 5],
    ]) {
      const n = 40_000;
      let sum = 0;
      for (let i = 0; i < n; i++) sum += sampleBeta(a, b, rng);
      expect(sum / n).toBeCloseTo(a / (a + b), 2);
    }
  });

  it('handles large shapes without slowing to a crawl', () => {
    const rng = seededRng(8);
    const start = performance.now();
    for (let i = 0; i < 20_000; i++) sampleBeta(900, 120, rng);
    // The old sum-of-exponentials implementation was O(a+b) per draw; this must not be.
    expect(performance.now() - start).toBeLessThan(1000);
  });
});

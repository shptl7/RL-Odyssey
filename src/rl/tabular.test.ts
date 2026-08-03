import { describe, expect, it } from 'vitest';
import {
  ALGORITHMS,
  DEFAULT_CONFIG,
  OPTIMAL_RETURN,
  runAveraged,
  runDoubleQLearning,
  runExpectedSarsa,
  runQLearning,
  runSarsa,
} from './tabular';

const mean = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

const CONFIG = { ...DEFAULT_CONFIG, episodes: 400 };

describe('every agent', () => {
  for (const algo of ALGORITHMS) {
    describe(algo.name, () => {
      const result = algo.run({ ...CONFIG, seed: 12345 });

      it('produces one return and one step count per episode', () => {
        expect(result.returns).toHaveLength(CONFIG.episodes);
        expect(result.steps).toHaveLength(CONFIG.episodes);
      });

      it('improves substantially from its first episodes to its last', () => {
        const early = mean(result.returns.slice(0, 20));
        const late = mean(result.returns.slice(-50));
        expect(late).toBeGreaterThan(early);
        // A random walk on this grid scores in the hundreds of negatives.
        expect(late).toBeGreaterThan(-80);
      });

      it('never beats the optimal return', () => {
        expect(Math.max(...result.returns)).toBeLessThanOrEqual(OPTIMAL_RETURN);
      });

      it('gets within striking distance of the optimal path length', () => {
        // Optimal is 13 steps; allow slack for the eps-greedy exploration still running.
        expect(mean(result.steps.slice(-50))).toBeLessThan(45);
      });

      it('is reproducible for a fixed seed', () => {
        const again = algo.run({ ...CONFIG, seed: 12345 });
        expect(again.returns).toEqual(result.returns);
      });

      it('produces different trajectories for different seeds', () => {
        const other = algo.run({ ...CONFIG, seed: 999 });
        expect(other.returns).not.toEqual(result.returns);
      });
    });
  }
});

describe('Example 6.6 — the on-policy / off-policy split', () => {
  const runs = 30;
  const q = runAveraged(runQLearning, CONFIG, runs);
  const sarsa = runAveraged(runSarsa, CONFIG, runs);

  it('gives SARSA a better online return than Q-Learning', () => {
    // The signature result: Q-Learning learns the optimal cliff-edge path but keeps falling
    // off while exploring, so its return *during training* is worse.
    expect(mean(sarsa.returns.slice(-100))).toBeGreaterThan(mean(q.returns.slice(-100)));
  });

  it('has Q-Learning take the shorter (riskier) route', () => {
    expect(mean(q.steps.slice(-100))).toBeLessThan(mean(sarsa.steps.slice(-100)));
  });
});

describe('Expected SARSA', () => {
  it('has lower episode-to-episode variance than sampled SARSA', () => {
    const runs = 30;
    const expected = runAveraged(runExpectedSarsa, CONFIG, runs);
    const sampled = runAveraged(runSarsa, CONFIG, runs);

    const variance = (xs: number[]) => {
      const m = mean(xs);
      return mean(xs.map(v => (v - m) ** 2));
    };

    expect(variance(expected.returns.slice(-150))).toBeLessThan(
      variance(sampled.returns.slice(-150))
    );
  });
});

describe('Double Q-Learning', () => {
  it('achieves a better online return than plain Q-Learning', () => {
    const runs = 30;
    const double = runAveraged(runDoubleQLearning, CONFIG, runs);
    const single = runAveraged(runQLearning, CONFIG, runs);
    expect(mean(double.returns.slice(-100))).toBeGreaterThan(mean(single.returns.slice(-100)));
  });
});

describe('epsilon = 0 (pure greedy)', () => {
  it('still terminates, because every reward is negative', () => {
    // Q starts at 0, which is optimistic against a -1 step cost, so tried actions become
    // pessimistic and the greedy agent works its way through the alternatives unaided.
    const result = runQLearning({ ...CONFIG, epsilon: 0, episodes: 60, seed: 5 });
    expect(Math.max(...result.steps)).toBeLessThan(CONFIG.maxSteps);
  });

  it('is still stochastic, because ties are broken at random', () => {
    // This is what pins the tie-breaking behaviour at the agent level: with ε=0 the ONLY
    // remaining source of randomness is the tie-break, so a deterministic argmax would make
    // every seed produce an identical trajectory.
    const a = runQLearning({ ...CONFIG, epsilon: 0, episodes: 40, seed: 1 });
    const b = runQLearning({ ...CONFIG, epsilon: 0, episodes: 40, seed: 2 });
    expect(a.returns).not.toEqual(b.returns);
  });
});

describe('runAveraged', () => {
  it('averages across seeds and keeps the episode count', () => {
    const averaged = runAveraged(runQLearning, { ...CONFIG, episodes: 50 }, 4);
    expect(averaged.returns).toHaveLength(50);

    const manual = [0, 1, 2, 3].map(i =>
      runQLearning({ ...CONFIG, episodes: 50, seed: 1000 + i * 7919 })
    );
    const expectedFirst = mean(manual.map(m => m.returns[0]));
    expect(averaged.returns[0]).toBeCloseTo(expectedFirst, 10);
  });
});

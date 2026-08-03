import { describe, expect, it } from 'vitest';
import {
  THETA_THRESHOLD,
  TAU,
  X_THRESHOLD,
  fromVector,
  initCartPole,
  stepCartPole,
  toVector,
  type CartPoleState,
} from './cartpole';
import { seededRng } from './random';

const upright: CartPoleState = { x: 0, xDot: 0, theta: 0, thetaDot: 0 };

describe('initCartPole', () => {
  it('starts near the origin, within Gym\'s ±0.05 window', () => {
    const rng = seededRng(1);
    for (let i = 0; i < 500; i++) {
      const s = initCartPole(rng);
      for (const v of toVector(s)) {
        expect(Math.abs(v)).toBeLessThanOrEqual(0.05);
      }
    }
  });
});

describe('stepCartPole', () => {
  it('always rewards +1, including the terminal step', () => {
    expect(stepCartPole(upright, 1).reward).toBe(1);
    const falling = stepCartPole({ ...upright, theta: THETA_THRESHOLD * 0.999, thetaDot: 5 }, 1);
    expect(falling.done).toBe(true);
    expect(falling.reward).toBe(1);
  });

  it('pushes the cart in the direction of the action', () => {
    expect(stepCartPole(upright, 1).nextState.xDot).toBeGreaterThan(0);
    expect(stepCartPole(upright, 0).nextState.xDot).toBeLessThan(0);
  });

  it('rotates the pole opposite to the push when starting upright', () => {
    // Pushing right accelerates the cart right, which tips the pole left (negative theta).
    expect(stepCartPole(upright, 1).nextState.thetaDot).toBeLessThan(0);
    expect(stepCartPole(upright, 0).nextState.thetaDot).toBeGreaterThan(0);
  });

  it('integrates position with the previous velocity (semi-implicit Euler)', () => {
    const s: CartPoleState = { x: 0, xDot: 0.5, theta: 0, thetaDot: 0 };
    expect(stepCartPole(s, 1).nextState.x).toBeCloseTo(0 + TAU * 0.5, 12);
  });

  it('lets an unbalanced pole fall over rather than righting itself', () => {
    let s: CartPoleState = { ...upright, theta: 0.05 };
    let steps = 0;
    // Always push the wrong way — the pole must eventually exceed the angle limit.
    while (steps < 500) {
      const r = stepCartPole(s, 0);
      s = r.nextState;
      steps++;
      if (r.done) break;
    }
    expect(steps).toBeLessThan(500);
    expect(Math.abs(s.theta)).toBeGreaterThan(THETA_THRESHOLD * 0.9);
  });

  it('terminates on the angle limit', () => {
    const s: CartPoleState = { ...upright, theta: THETA_THRESHOLD - 0.001, thetaDot: 1 };
    expect(stepCartPole(s, 1).done).toBe(true);
  });

  it('terminates on the position limit', () => {
    const s: CartPoleState = { ...upright, x: X_THRESHOLD - 0.001, xDot: 1 };
    expect(stepCartPole(s, 1).done).toBe(true);
  });

  it('does not mutate the state it was given', () => {
    const s: CartPoleState = { x: 0.1, xDot: 0.2, theta: 0.03, thetaDot: -0.1 };
    const before = { ...s };
    stepCartPole(s, 1);
    expect(s).toEqual(before);
  });

  it('is deterministic', () => {
    const s: CartPoleState = { x: 0.1, xDot: -0.2, theta: 0.02, thetaDot: 0.3 };
    expect(stepCartPole(s, 1)).toEqual(stepCartPole(s, 1));
  });
});

describe('the bang-bang controller used by the lab', () => {
  it('balances longer than always pushing one way', () => {
    const run = (policy: (s: CartPoleState) => number) => {
      let s = initCartPole(seededRng(3));
      let steps = 0;
      while (steps < 1000) {
        const r = stepCartPole(s, policy(s));
        s = r.nextState;
        steps++;
        if (r.done) break;
      }
      return steps;
    };

    // Push toward the lean: moving the pivot under the pole rotates it back upright.
    const smart = run(s => (s.theta > 0 ? 1 : 0));
    const dumb = run(() => 1);
    expect(smart).toBeGreaterThan(dumb);
  });
});

describe('vector conversion', () => {
  it('round-trips', () => {
    const s: CartPoleState = { x: 1, xDot: 2, theta: 3, thetaDot: 4 };
    expect(fromVector(toVector(s))).toEqual(s);
    expect(toVector(s)).toEqual([1, 2, 3, 4]);
  });
});

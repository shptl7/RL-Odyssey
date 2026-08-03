/**
 * CartPole-v1 dynamics, matching Gymnasium's implementation (Euler integration).
 * State is [x, ẋ, θ, θ̇]; two actions push the cart left (0) or right (1).
 */

export const GRAVITY = 9.8;
export const CART_MASS = 1.0;
export const POLE_MASS = 0.1;
/** Half the pole's length, as in Gym. */
export const POLE_LENGTH = 0.5;
export const FORCE_MAG = 10.0;
export const TAU = 0.02;
export const THETA_THRESHOLD = (12 * Math.PI) / 180;
export const X_THRESHOLD = 2.4;

export interface CartPoleState {
  x: number;
  xDot: number;
  theta: number;
  thetaDot: number;
}

export function initCartPole(rng: () => number = Math.random): CartPoleState {
  return {
    x: (rng() - 0.5) * 0.1,
    xDot: (rng() - 0.5) * 0.1,
    theta: (rng() - 0.5) * 0.1,
    thetaDot: (rng() - 0.5) * 0.1,
  };
}

export function stepCartPole(
  state: CartPoleState,
  action: number
): { nextState: CartPoleState; reward: number; done: boolean } {
  const force = action === 1 ? FORCE_MAG : -FORCE_MAG;
  const cosTheta = Math.cos(state.theta);
  const sinTheta = Math.sin(state.theta);

  const totalMass = CART_MASS + POLE_MASS;
  const poleMassLength = POLE_MASS * POLE_LENGTH;

  const temp = (force + poleMassLength * state.thetaDot * state.thetaDot * sinTheta) / totalMass;
  const thetaAcc =
    (GRAVITY * sinTheta - cosTheta * temp) /
    (POLE_LENGTH * (4 / 3 - (POLE_MASS * cosTheta * cosTheta) / totalMass));
  const xAcc = temp - (poleMassLength * thetaAcc * cosTheta) / totalMass;

  const nextState: CartPoleState = {
    x: state.x + TAU * state.xDot,
    xDot: state.xDot + TAU * xAcc,
    theta: state.theta + TAU * state.thetaDot,
    thetaDot: state.thetaDot + TAU * thetaAcc,
  };

  const done =
    Math.abs(nextState.x) > X_THRESHOLD || Math.abs(nextState.theta) > THETA_THRESHOLD;

  // Gym gives +1 for every step survived, including the one that ends the episode.
  return { nextState, reward: 1, done };
}

export function toVector(state: CartPoleState): number[] {
  return [state.x, state.xDot, state.theta, state.thetaDot];
}

export function fromVector(v: readonly number[]): CartPoleState {
  return { x: v[0], xDot: v[1], theta: v[2], thetaDot: v[3] };
}

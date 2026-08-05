import { seededRng, type Rng } from './random';

/**
 * Baird's counterexample — Sutton & Barto ch. 11, Figure 11.2.
 *
 * Seven states, eight weights, and every reward zero. The point is not that off-policy
 * semi-gradient TD performs badly here but that it performs badly on a problem it should find
 * trivial: the true value function is zero everywhere and `w = 0` expresses it exactly. The
 * approximator is not the bottleneck and the answer is not out of reach. The weights leave anyway.
 */

export const NUM_STATES = 7;
export const NUM_WEIGHTS = 8;
/** Every state's `solid` action leads here. */
export const SOLID_TARGET = 6;
/** The behaviour policy's chance of taking solid; the target policy always takes it. */
export const BEHAVIOUR_SOLID_PROB = 1 / 7;

export const GAMMA = 0.99;
export const ALPHA = 0.01;
export const INITIAL_WEIGHTS: readonly number[] = [1, 1, 1, 1, 1, 1, 10, 1];

export type FeatureMode = 'aliased' | 'tabular';

/**
 * `aliased` is Baird's layout: each of states 0-5 owns one weight and every state shares weight 7,
 * so no state can be adjusted without moving its neighbours. `tabular` gives each state a private
 * weight, which is what removing function approximation from the triad means.
 */
export function features(state: number, mode: FeatureMode): number[] {
  const f = new Array<number>(NUM_WEIGHTS).fill(0);
  if (mode === 'tabular') {
    f[state] = 1;
    return f;
  }
  if (state === SOLID_TARGET) {
    f[SOLID_TARGET] = 1;
    f[NUM_WEIGHTS - 1] = 2;
  } else {
    f[state] = 2;
    f[NUM_WEIGHTS - 1] = 1;
  }
  return f;
}

export function value(weights: readonly number[], state: number, mode: FeatureMode): number {
  const f = features(state, mode);
  let sum = 0;
  for (let i = 0; i < NUM_WEIGHTS; i++) sum += weights[i] * f[i];
  return sum;
}

export interface TriadConfig {
  /** Leg one: aliased features are the approximation; tabular removes it. */
  featureMode: FeatureMode;
  /** Leg two: gamma 0 makes the target the reward alone, which removes bootstrapping. */
  gamma: number;
  /** Leg three: false makes the behaviour policy the target policy. */
  offPolicy: boolean;
  alpha: number;
}

export const DEFAULT_TRIAD_CONFIG: TriadConfig = {
  featureMode: 'aliased',
  gamma: GAMMA,
  offPolicy: true,
  alpha: ALPHA,
};

export interface BairdState {
  weights: number[];
  state: number;
  step: number;
  /** Updates actually applied. Off-policy, a dashed action has ratio 0 and changes nothing. */
  updates: number;
}

export interface BairdDraws {
  /** Compared against the behaviour policy's solid probability. */
  action: number;
  /** Chooses which of states 0-5 a dashed action lands in. */
  dashedTarget: number;
  /** Chooses the starting state when the run begins. */
  start: number;
}

export function createBairdState(): BairdState {
  return { weights: [...INITIAL_WEIGHTS], state: 0, step: 0, updates: 0 };
}

export function drawBaird(rng: Rng = Math.random): BairdDraws {
  return { action: rng(), dashedTarget: rng(), start: rng() };
}

/**
 * One transition and one semi-gradient off-policy TD update. Pure: never mutates `state`, and every
 * random choice arrives in `draws`, so a React state updater may replay it safely.
 */
export function bairdStep(state: BairdState, config: TriadConfig, draws: BairdDraws): BairdState {
  const solid = config.offPolicy ? draws.action < BEHAVIOUR_SOLID_PROB : true;

  // The target policy always takes solid, so the ratio is 1/P(solid) on solid and 0 on dashed. A
  // dashed action therefore contributes nothing at all off-policy — which is exactly why the
  // rejected n-step design was inert.
  const rho = config.offPolicy ? (solid ? 1 / BEHAVIOUR_SOLID_PROB : 0) : 1;

  const next = solid
    ? SOLID_TARGET
    : Math.min(SOLID_TARGET - 1, Math.floor(draws.dashedTarget * (NUM_STATES - 1)));

  let weights = state.weights;
  let updates = state.updates;

  if (rho !== 0) {
    const current = features(state.state, config.featureMode);
    const delta =
      0 + config.gamma * value(state.weights, next, config.featureMode) -
      value(state.weights, state.state, config.featureMode);
    weights = state.weights.map((w, i) => w + config.alpha * rho * delta * current[i]);
    updates += 1;
  }

  return { weights, state: next, step: state.step + 1, updates };
}

/** Batch run, for the tests and for the lab's chart. `history` records the weights each step. */
export function runBaird(
  config: TriadConfig,
  steps: number,
  seed: number
): { weights: number[]; history: number[][]; updates: number; maxAbsWeight: number } {
  const rng = seededRng(seed);
  let state = createBairdState();
  state = { ...state, state: Math.min(SOLID_TARGET - 1, Math.floor(rng() * (NUM_STATES - 1))) };

  const history: number[][] = [];
  let maxAbsWeight = 0;

  for (let i = 0; i < steps; i++) {
    state = bairdStep(state, config, drawBaird(rng));
    history.push([...state.weights]);
    for (const w of state.weights) maxAbsWeight = Math.max(maxAbsWeight, Math.abs(w));
  }

  return { weights: state.weights, history, updates: state.updates, maxAbsWeight };
}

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

/**
 * Chapter 11's second half: the methods that keep all three legs and converge anyway.
 *
 * `semi-gradient` is the rule the counterexample breaks. The other two are what the field does
 * instead of giving an ingredient up, and both are on this problem for the same reason the
 * counterexample is — it is the case that is supposed to be impossible, so it is the case worth
 * checking a fix against.
 */
export type Method = 'semi-gradient' | 'tdc' | 'emphatic';

/** The secondary step size TDC's helper vector uses. Larger than alpha, as the method wants. */
export const BETA = 0.05;

export interface TriadConfig {
  /** Leg one: aliased features are the approximation; tabular removes it. */
  featureMode: FeatureMode;
  /** Leg two: gamma 0 makes the target the reward alone, which removes bootstrapping. */
  gamma: number;
  /** Leg three: false makes the behaviour policy the target policy. */
  offPolicy: boolean;
  alpha: number;
  /** Which update rule to apply. The legs above stay exactly as they are for all of them. */
  method: Method;
}

export const DEFAULT_TRIAD_CONFIG: TriadConfig = {
  featureMode: 'aliased',
  gamma: GAMMA,
  offPolicy: true,
  alpha: ALPHA,
  method: 'semi-gradient',
};

export interface BairdState {
  weights: number[];
  state: number;
  step: number;
  /** Updates actually applied. Off-policy, a dashed action has ratio 0 and changes nothing. */
  updates: number;
  /**
   * TDC's second weight vector, which estimates the part of the error the semi-gradient rule
   * leaves out. Unused by the other methods, and zero-initialised because it starts knowing
   * nothing about that correction.
   */
  helper: number[];
  /**
   * Emphatic TD's followon trace: how much this state's update should count, given how much the
   * target policy would have led here. Starts at one — the first state is followed by definition.
   */
  followon: number;
  /** The previous step's importance ratio, which the followon trace needs and nothing else does. */
  lastRho: number;
}

export interface BairdDraws {
  /** Compared against the behaviour policy's solid probability. */
  action: number;
  /** Chooses which of states 0-5 a dashed action lands in. */
  dashedTarget: number;
}

export function createBairdState(): BairdState {
  return {
    weights: [...INITIAL_WEIGHTS],
    state: 0,
    step: 0,
    updates: 0,
    helper: new Array<number>(NUM_WEIGHTS).fill(0),
    followon: 1,
    lastRho: 1,
  };
}

export function drawBaird(rng: Rng = Math.random): BairdDraws {
  return { action: rng(), dashedTarget: rng() };
}

/**
 * One transition and one update. Pure: never mutates `state`, and every random choice arrives in
 * `draws`, so a React state updater may replay it safely.
 *
 * Which update depends on `config.method`. The transition, the features, the importance ratio and
 * all three legs of the triad are identical across the three — the only thing that changes is what
 * is done with the error, which is the point: the fixes are not a different problem.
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

  const weights = [...state.weights];
  const helper = [...state.helper];
  let updates = state.updates;

  const current = features(state.state, config.featureMode);
  const successor = features(next, config.featureMode);
  const delta =
    0 + config.gamma * value(state.weights, next, config.featureMode) -
    value(state.weights, state.state, config.featureMode);

  /**
   * The followon trace, advanced every step whether or not an update lands.
   *
   * It is a running answer to "how much would the target policy have come this way", and a step
   * the target policy would never have taken sets it back to the interest alone. Advancing it only
   * on the steps that update would be counting from the wrong history.
   */
  const followon = 1 + config.gamma * state.lastRho * state.followon;

  if (rho !== 0) {
    if (config.method === 'semi-gradient') {
      for (let i = 0; i < weights.length; i++) {
        weights[i] += config.alpha * rho * delta * current[i];
      }
    } else if (config.method === 'tdc') {
      /**
       * TD with gradient correction. The first term is the semi-gradient update unchanged; the
       * second is the term it drops, estimated by `helper` rather than computed — which is the
       * whole trick, because the exact term needs an expectation over the next state that a single
       * sample cannot provide.
       *
       * `helper` tracks the error the features can explain, so `delta - helperᵀx` is what is left
       * over, and it is that leftover the correction is built from.
       */
      let helperDotCurrent = 0;
      for (let i = 0; i < helper.length; i++) helperDotCurrent += helper[i] * current[i];

      for (let i = 0; i < weights.length; i++) {
        weights[i] +=
          config.alpha * rho * (delta * current[i] - config.gamma * successor[i] * helperDotCurrent);
      }
      for (let i = 0; i < helper.length; i++) {
        helper[i] += BETA * rho * (delta - helperDotCurrent) * current[i];
      }
    } else {
      /**
       * Emphatic TD. The same semi-gradient update, weighted by the followon trace.
       *
       * That reweighting is what repairs the on-policy convergence argument: the argument needs
       * updates distributed the way the target policy would distribute them, and the trace supplies
       * the missing weight rather than changing where the data came from.
       */
      for (let i = 0; i < weights.length; i++) {
        weights[i] += config.alpha * followon * rho * delta * current[i];
      }
    }
    updates += 1;
  }

  return {
    weights,
    helper,
    state: next,
    step: state.step + 1,
    updates,
    followon,
    lastRho: rho,
  };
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

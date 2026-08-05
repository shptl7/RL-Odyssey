/**
 * Eligibility traces on a deterministic chain — Sutton & Barto ch. 12, plus SARSA(lambda).
 *
 * The prediction half was lifted out of src/components/EligibilityTraces.tsx, where it had lived
 * inline and untested. The chain is deterministic, which is what makes it a good teaching example:
 * there is one correct value function, `trueValues()` computes it exactly, and every method here
 * must converge to it whatever lambda or n is chosen.
 */

import { NUM_ACTIONS, START, initQ, stepEnv, type QTable } from './cliff';
import { seededRng } from './random';
import { epsilonGreedy, type RunConfig, type RunResult } from './tabular';

export const CHAIN_STATES = 6;
export const CHAIN_TERMINAL = CHAIN_STATES - 1;
export const CHAIN_GAMMA = 0.95;
export const CHAIN_STEP_REWARD = -0.1;
export const CHAIN_GOAL_REWARD = 10;

/** Reward for arriving in `nextState`. The goal pays; every other arrival costs a little. */
export function chainReward(nextState: number): number {
  return nextState === CHAIN_TERMINAL ? CHAIN_GOAL_REWARD : CHAIN_STEP_REWARD;
}

/**
 * The exact value function, by backward recurrence from the terminal state.
 *
 * Deliberately not a closed form: this is the reference every convergence test is checked against,
 * and a summation with an off-by-one in its bounds would be easy to write and hard to notice. The
 * recurrence is the definition of a value function, so there is nothing to get wrong.
 */
export function trueValues(): number[] {
  const v = new Array<number>(CHAIN_STATES).fill(0);
  for (let s = CHAIN_TERMINAL - 1; s >= 0; s--) {
    v[s] = chainReward(s + 1) + CHAIN_GAMMA * v[s + 1];
  }
  return v;
}

export type TraceMethod = 'td0' | 'tdlambda' | 'nstep';

export interface TraceConfig {
  method: TraceMethod;
  lambda: number;
  nSteps: number;
  alpha: number;
}

export const DEFAULT_TRACE_CONFIG: TraceConfig = {
  method: 'tdlambda',
  lambda: 0.8,
  nSteps: 3,
  alpha: 0.3,
};

export interface ChainState {
  values: number[];
  eligibility: number[];
  position: number;
  step: number;
  /**
   * Transitions awaiting an n-step update. Kept separate from `history`: the original conflated the
   * two, which is why the episode-end flush could not be expressed.
   */
  buffer: { state: number; reward: number }[];
  /** Recent transitions, for display only. Never read by the update rules. */
  history: { state: number; reward: number; tdError: number }[];
  lastTdError: number;
}

export function createChainState(): ChainState {
  return {
    values: new Array<number>(CHAIN_STATES).fill(0),
    eligibility: new Array<number>(CHAIN_STATES).fill(0),
    position: 0,
    step: 0,
    buffer: [],
    history: [],
    lastTdError: 0,
  };
}

/** Discounted return of a buffered run of transitions, bootstrapping from `tailValue`. */
function bufferedReturn(
  buffer: readonly { state: number; reward: number }[],
  tailValue: number
): number {
  let g = tailValue;
  for (let i = buffer.length - 1; i >= 0; i--) g = buffer[i].reward + CHAIN_GAMMA * g;
  return g;
}

/**
 * One transition of the chain under the chosen method. Pure: never mutates `state`, and the chain is
 * deterministic so nothing here needs a random draw.
 */
export function chainStep(state: ChainState, config: TraceConfig): ChainState {
  // Episode boundary. Position, traces and buffer reset; the values learned so far persist, which is
  // the whole point of running more than one episode.
  if (state.position >= CHAIN_TERMINAL) {
    return {
      ...state,
      position: 0,
      eligibility: new Array<number>(CHAIN_STATES).fill(0),
      buffer: [],
      history: [],
      lastTdError: 0,
    };
  }

  const current = state.position;
  const next = current + 1;
  const reward = chainReward(next);
  const values = [...state.values];
  const done = next === CHAIN_TERMINAL;

  if (config.method === 'nstep') {
    const buffer = [...state.buffer, { state: current, reward }];
    let lastTdError = 0;
    const contributing = new Array<number>(CHAIN_STATES).fill(0);

    /** Update the oldest buffered state from an n-step return, then drop it. */
    const flushOldest = (tailValue: number) => {
      const target = bufferedReturn(buffer, tailValue);
      const updated = buffer[0].state;
      lastTdError = target - values[updated];
      values[updated] += config.alpha * lastTdError;
      for (let i = 0; i < buffer.length; i++) {
        contributing[buffer[i].state] = Math.pow(CHAIN_GAMMA, i);
      }
      buffer.shift();
    };

    if (done) {
      // Episode over: every buffered state still owes an update, and there is no successor to
      // bootstrap from. Task 3 is what makes this loop drain the buffer rather than flush once.
      while (buffer.length > 0) flushOldest(0);
    } else if (buffer.length >= config.nSteps) {
      flushOldest(values[next]);
    }

    return {
      values,
      eligibility: contributing,
      position: next,
      step: state.step + 1,
      buffer,
      history: [...state.history, { state: current, reward, tdError: lastTdError }].slice(-10),
      lastTdError,
    };
  }

  // Q of a terminal state is 0 by definition, so on the last transition the target is the reward.
  const tdError =
    reward + (done ? 0 : CHAIN_GAMMA * state.values[next]) - state.values[current];

  let eligibility: number[];

  if (config.method === 'td0') {
    /**
     * Its own path on purpose. This is arithmetically the lambda = 0 case of the branch below, and
     * defining it that way would make the "they agree at lambda = 0" test a tautology. Keeping both
     * means that test compares two independent implementations.
     */
    values[current] += config.alpha * tdError;
    eligibility = new Array<number>(CHAIN_STATES).fill(0);
    eligibility[current] = 1;
  } else {
    // Accumulating traces: decay everything by gamma * lambda, then credit the state just left.
    eligibility = state.eligibility.map((e, i) => {
      const decayed = CHAIN_GAMMA * config.lambda * e;
      return i === current ? decayed + 1 : decayed;
    });
    for (let i = 0; i < CHAIN_STATES; i++) {
      values[i] += config.alpha * tdError * eligibility[i];
    }
  }

  return {
    values,
    eligibility,
    position: next,
    step: state.step + 1,
    buffer: [],
    history: [...state.history, { state: current, reward, tdError }].slice(-10),
    lastTdError: tdError,
  };
}

export type SarsaLambdaConfig = RunConfig & { lambda: number };

/** Zeroed traces, shaped like the Q table. */
function initTraces(): QTable {
  return initQ();
}

/**
 * SARSA(lambda) with accumulating traces on Cliff Walking.
 *
 * The loop mirrors runSarsa's exactly — same order of action selections, same terminal handling —
 * because at lambda = 0 the two must produce identical trajectories, and any difference in how
 * random draws are consumed would break that.
 */
export function runSarsaLambda(cfg: SarsaLambdaConfig): RunResult {
  const rng = seededRng(cfg.seed);
  const Q = initQ();
  const returns: number[] = [];
  const steps: number[] = [];

  for (let ep = 0; ep < cfg.episodes; ep++) {
    const E = initTraces();
    let [r, c] = START;
    let a = epsilonGreedy(Q[r][c], cfg.epsilon, rng);
    let total = 0;
    let t = 0;

    for (; t < cfg.maxSteps; t++) {
      const next = stepEnv(r, c, a);
      total += next.reward;

      // Terminal states have value 0, so the target is the reward alone.
      let delta: number;
      let nextAction = -1;
      if (next.done) {
        delta = next.reward - Q[r][c][a];
      } else {
        nextAction = epsilonGreedy(Q[next.r][next.c], cfg.epsilon, rng);
        delta = next.reward + cfg.gamma * Q[next.r][next.c][nextAction] - Q[r][c][a];
      }

      E[r][c][a] += 1;

      for (let i = 0; i < E.length; i++) {
        for (let j = 0; j < E[i].length; j++) {
          for (let k = 0; k < NUM_ACTIONS; k++) {
            if (E[i][j][k] === 0) continue;
            Q[i][j][k] += cfg.alpha * delta * E[i][j][k];
            E[i][j][k] *= cfg.gamma * cfg.lambda;
          }
        }
      }

      if (next.done) {
        t++;
        break;
      }
      r = next.r;
      c = next.c;
      a = nextAction;
    }

    returns.push(total);
    steps.push(t);
  }

  return { returns, steps };
}

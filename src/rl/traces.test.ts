import { describe, expect, it } from 'vitest';
import {
  CHAIN_GAMMA,
  CHAIN_STATES,
  CHAIN_TERMINAL,
  DEFAULT_TRACE_CONFIG,
  chainReward,
  chainStep,
  createChainState,
  runSarsaLambda,
  trueValues,
  type ChainState,
  type TraceConfig,
} from './traces';
import { DEFAULT_CONFIG, OPTIMAL_RETURN, runSarsa } from './tabular';

/** Step the chain `n` times under one config. */
function run(config: TraceConfig, steps: number): ChainState {
  let state = createChainState();
  for (let i = 0; i < steps; i++) state = chainStep(state, config);
  return state;
}

const maxAbsDiff = (a: readonly number[], b: readonly number[]) =>
  Math.max(...a.map((x, i) => Math.abs(x - b[i])));

describe('the chain', () => {
  it('has six states with the last one terminal', () => {
    expect(CHAIN_STATES).toBe(6);
    expect(CHAIN_TERMINAL).toBe(5);
  });

  it('pays the goal reward only on entering the terminal state', () => {
    expect(chainReward(CHAIN_TERMINAL)).toBe(10);
    for (let s = 0; s < CHAIN_TERMINAL; s++) expect(chainReward(s)).toBe(-0.1);
  });
});

describe('trueValues', () => {
  it('satisfies the Bellman recurrence it is defined by', () => {
    const v = trueValues();
    expect(v[CHAIN_TERMINAL]).toBe(0);
    for (let s = 0; s < CHAIN_TERMINAL; s++) {
      expect(v[s]).toBeCloseTo(chainReward(s + 1) + CHAIN_GAMMA * v[s + 1], 12);
    }
  });

  it('gives S4 exactly the goal reward, being one transition away', () => {
    // The one value checkable by hand, which is why it is asserted exactly rather than closely.
    expect(trueValues()[4]).toBe(10);
  });
});

describe('TD(0) and TD(lambda)', () => {
  it('agree exactly when lambda is 0', () => {
    /**
     * The anchor. At lambda = 0 the accumulating trace is exactly 1 at the current state and 0
     * everywhere else, so the two updates are the same arithmetic reached by different code. They
     * are kept as separate code paths precisely so this comparison means something — if either
     * path drifts during extraction, this fails.
     */
    const steps = 200;
    const td0 = run({ ...DEFAULT_TRACE_CONFIG, method: 'td0' }, steps);
    const lambda0 = run({ ...DEFAULT_TRACE_CONFIG, method: 'tdlambda', lambda: 0 }, steps);

    expect(lambda0.values).toEqual(td0.values);
    expect(lambda0.position).toBe(td0.position);
  });

  it('decays traces by exactly gamma * lambda each step', () => {
    const config: TraceConfig = { ...DEFAULT_TRACE_CONFIG, method: 'tdlambda', lambda: 0.8 };
    const before = run(config, 3);
    const after = chainStep(before, config);

    // Every state except the one just visited simply decays.
    for (let s = 0; s < CHAIN_STATES; s++) {
      if (s === before.position) continue;
      expect(after.eligibility[s]).toBeCloseTo(CHAIN_GAMMA * config.lambda * before.eligibility[s], 12);
    }
    // The visited state decays and then gains 1.
    expect(after.eligibility[before.position]).toBeCloseTo(
      CHAIN_GAMMA * config.lambda * before.eligibility[before.position] + 1,
      12
    );
  });

  it('converges to the true values for every lambda', () => {
    // The chain is deterministic, so there is a single correct answer to converge to and no
    // averaging over seeds is needed. Tolerance is generous because alpha is constant, so the
    // estimates keep jittering rather than settling exactly.
    const v = trueValues();
    for (const lambda of [0, 0.5, 0.8, 1]) {
      const state = run({ ...DEFAULT_TRACE_CONFIG, method: 'tdlambda', lambda, alpha: 0.1 }, 20_000);
      expect(maxAbsDiff(state.values, v), `lambda=${lambda}`).toBeLessThan(0.5);
    }
  });
});

describe('n-step TD', () => {
  it('converges to the true values for every n', () => {
    const v = trueValues();
    for (const nSteps of [1, 2, 3, 5]) {
      const state = run({ ...DEFAULT_TRACE_CONFIG, method: 'nstep', nSteps, alpha: 0.1 }, 20_000);
      expect(maxAbsDiff(state.values, v), `n=${nSteps}`).toBeLessThan(0.5);
    }
  });
});

describe('n-step at the episode boundary', () => {
  it('updates every state, including the last n-1 before the goal', () => {
    /**
     * The original flushed a single n-step return when the goal was reached and discarded the rest
     * of the buffer, so with n = 3 the two states nearest the goal were never updated in the first
     * episode — exactly where all the reward is. One episode is enough to see it: S3 and S4 stay at
     * zero if the buffer is not drained.
     */
    const config: TraceConfig = { ...DEFAULT_TRACE_CONFIG, method: 'nstep', nSteps: 3 };
    let state = createChainState();
    while (state.position !== CHAIN_TERMINAL) state = chainStep(state, config);

    for (let s = 0; s < CHAIN_TERMINAL; s++) {
      expect(state.values[s], `S${s} was never updated in the first episode`).not.toBe(0);
    }
  });

  it('empties the buffer once the goal is reached', () => {
    const config: TraceConfig = { ...DEFAULT_TRACE_CONFIG, method: 'nstep', nSteps: 4 };
    let state = createChainState();
    while (state.position !== CHAIN_TERMINAL) state = chainStep(state, config);
    expect(state.buffer).toEqual([]);
  });
});

describe('chainStep purity', () => {
  it('does not mutate the state it was given', () => {
    const config: TraceConfig = { ...DEFAULT_TRACE_CONFIG, method: 'tdlambda' };
    const state = run(config, 4);
    const snapshot = JSON.stringify(state);
    chainStep(state, config);
    expect(JSON.stringify(state)).toBe(snapshot);
  });

  it('is idempotent — the same input twice gives the same output', () => {
    // The component calls this from a React state updater, which StrictMode double-invokes.
    const config: TraceConfig = { ...DEFAULT_TRACE_CONFIG, method: 'nstep', nSteps: 3 };
    let state = createChainState();
    for (let i = 0; i < 40; i++) {
      const a = chainStep(state, config);
      const b = chainStep(state, config);
      expect(b).toEqual(a);
      state = a;
    }
  });

  it('resets position, traces and buffer at the episode boundary but keeps the values', () => {
    const config: TraceConfig = { ...DEFAULT_TRACE_CONFIG, method: 'tdlambda' };
    let state = createChainState();
    while (state.position !== CHAIN_TERMINAL) state = chainStep(state, config);

    const learned = [...state.values];
    const afterReset = chainStep(state, config);

    expect(afterReset.position).toBe(0);
    expect(afterReset.eligibility.every(e => e === 0)).toBe(true);
    expect(afterReset.buffer).toEqual([]);
    expect(afterReset.values).toEqual(learned);
  });
});

const mean = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

describe('SARSA(lambda) on Cliff Walking', () => {
  const base = { ...DEFAULT_CONFIG, seed: 7 };

  it('reduces to one-step SARSA when lambda is 0', () => {
    /**
     * The control-side counterpart of the TD(0) anchor, and a strict one: identical returns episode
     * for episode. It only holds if both routines draw randomness in the same order, which is why
     * epsilonGreedy is shared rather than reimplemented.
     */
    expect(runSarsaLambda({ ...base, lambda: 0 }).returns).toEqual(runSarsa(base).returns);
  });

  it('learns a policy approaching the optimal return', () => {
    // alpha: 0.1, not base's 0.5. Accumulating traces spread one update across every eligible
    // state-action pair, so the cliff's -100 penalty gets amplified by whatever the trace has
    // accumulated to. At alpha 0.5 (tuned for the one-step methods in DEFAULT_CONFIG) that
    // occasionally corrupts the Q table badly enough to produce a handful of very long, very
    // negative episodes even late in training — reproducible, not flaky, but it swamps the mean of
    // the last 50 and is not what this test is checking for. 0.1 is the same alpha already used for
    // the chain's own lambda convergence test above, for the same reason.
    const { returns } = runSarsaLambda({ ...base, lambda: 0.9, alpha: 0.1 });
    const settled = mean(returns.slice(-50));
    // SARSA is on-policy, so exploration keeps it short of the optimum; it must get close without
    // claiming to reach it.
    expect(settled).toBeGreaterThan(OPTIMAL_RETURN - 25);
    expect(settled).toBeLessThanOrEqual(0);
  });

  it('does not diverge for any lambda, and keeps learning at DEFAULT_CONFIG alpha', () => {
    /**
     * The only test here that runs at `base`'s alpha of 0.5 — the regime STABLE_ALPHA in
     * SarsaLambda.tsx, that lab's caption and callout, and section 5 of the narrative all make
     * claims about — so finiteness alone is far too weak to be the whole of it: every return is a
     * sum of at most `maxSteps` bounded rewards, so it is finite whatever the Q table does.
     *
     * Measured (seed 7, alpha 0.5, mean of the last 50 returns): lambda 0 gives -30.1, lambda 0.5
     * gives -24.4, lambda 0.9 gives -64.5. Two ways of breaking the algorithm were measured against
     * the same seed: dropping the per-episode trace reset moves lambda 0.9 to -2427.9, and dropping
     * the `gamma * lambda` trace decay pins every lambda at -948.9. Both stay finite, so both pass
     * the check above. A floor of -500 sits an order of magnitude clear of every healthy value and
     * comfortably below every broken one.
     *
     * lambda = 1 is excluded from that floor deliberately, not overlooked. Cliff Walking's gamma is
     * 1, so gamma * lambda = 1 and the traces never decay at all: every pair visited keeps full
     * credit for the whole episode, and the run genuinely fails to learn (-948.9 settled, the same
     * as the no-decay mutant, because at lambda = 1 that is not a mutation). That is the real
     * behaviour of SARSA(1) here rather than a regression, and it is why the lab charts 0.9 as its
     * longest trace, so finiteness is all that can honestly be asserted of it.
     */
    for (const lambda of [0, 0.5, 0.9, 1]) {
      const { returns } = runSarsaLambda({ ...base, lambda });
      expect(returns.every(Number.isFinite), `lambda=${lambda}`).toBe(true);
      if (lambda < 1) {
        expect(mean(returns.slice(-50)), `lambda=${lambda} settled`).toBeGreaterThan(-500);
      }
    }
  });

  it('propagates credit faster with a longer trace', () => {
    /**
     * The claim the lab's caption and callout both make — lambda 0.9 climbs toward the optimum
     * sooner than the one-step baseline — asserted rather than left to the eye.
     *
     * Measured around episode 25 (the mean of episodes 20-29) at the lab's alpha of 0.1, seed 7:
     * lambda 0 sits at -125.4 and lambda 0.9 at -30.0, a gap of 95. Ignoring the traces entirely
     * (updating only the pair just taken) collapses lambda 0.9 onto lambda 0's -125.4 for a gap of
     * zero, which the 40-point margin below rejects with room to spare. Measured early on purpose:
     * by the last 50 episodes both have settled (-48.5 against -19.3) and the gap has mostly closed,
     * which is the point — traces buy speed, not a better destination.
     */
    const early = (lambda: number) =>
      mean(runSarsaLambda({ ...base, lambda, alpha: 0.1 }).returns.slice(20, 30));

    expect(early(0.9)).toBeGreaterThan(early(0) + 40);
  });

  it('is reproducible from its seed', () => {
    const a = runSarsaLambda({ ...base, lambda: 0.9 });
    const b = runSarsaLambda({ ...base, lambda: 0.9 });
    expect(a.returns).toEqual(b.returns);
    expect(runSarsaLambda({ ...base, seed: 8, lambda: 0.9 }).returns).not.toEqual(a.returns);
  });
});

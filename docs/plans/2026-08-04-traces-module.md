# Chapter 12 Module (Eligibility Traces) Implementation Plan

**Goal:** Add a `traces` module for Sutton & Barto ch. 12, extracting the existing eligibility-traces lab's untested inline algorithm into a tested pure module and adding a SARSA(λ) control lab beside it.

**Architecture:** A new pure `src/rl/traces.ts` holds the six-state chain, its analytically-known value function, the three prediction methods lifted out of `EligibilityTraces.tsx`, and SARSA(λ) over the existing `cliff.ts`. The component becomes render-only. The module is registered between `fa` and `pg`.

**Tech Stack:** TypeScript, React 19, Vitest (unit), Playwright (e2e), canvas 2D via `useCanvas`, charts via `src/utils/chart.ts`.

## Global Constraints

- Design doc: `docs/specs/2026-08-04-eligibility-traces-module-design.md`
- Chain constants, fixed: six states S0–S5 with S5 terminal, the only transition is `s -> s + 1`, reward `-0.1` per transition except `10` on entering S5, `gamma = 0.95`.
- `trueValues()` is computed by backward recurrence, never a closed form. `v(S5) = 0`, `v(s) = r + gamma * v(s+1)`. Verified before this plan was written: the recurrence yields `7.7741, 8.2885, 8.83, 9.4, 10, 0`, and `v(S4)` is exactly `10`.
- **`src/rl/` stays pure**: no React, no DOM, no imports outside `src/rl/`. The chain is deterministic and needs no randomness at all; SARSA(λ) needs ε-greedy, and there **all randomness enters as a seeded `rng` threaded through the batch runner**, matching `tabular.ts`. Never call `Math.random()` inside a React state updater.
- **Never write `ref.current` during render.** Mirror refs in a `useEffect` with no dependency array.
- Every `<input type="range">` needs an `id` plus a matching `<label htmlFor>`; every non-decorative `<canvas>` an `aria-label` describing its current state; every button inside a `role="group"` an `aria-pressed`.
- Theory bodies contain **no backslash and no control characters** — `src/data/theory/theory.test.ts` enforces both, at runtime and by reading the source. Cited figures are declared in `cites` and checked against the live constant.
- Run `npm run lint && npm run typecheck && npm test` before every commit. All three must pass. The suite currently has 183 tests and must stay green.

## File Structure

| File | Responsibility |
| --- | --- |
| `src/rl/traces.ts` (new) | Chain constants, `trueValues`, the three prediction methods, SARSA(λ). Pure. |
| `src/rl/traces.test.ts` (new) | The reference behaviours. |
| `src/rl/tabular.ts` (modify) | Export `epsilonGreedy` so SARSA(λ) consumes randomness in the identical order to `runSarsa`. |
| `src/components/EligibilityTraces.tsx` (modify) | Render and controls only. |
| `src/components/SarsaLambda.tsx` (new) | The control lab. |
| `src/data/theory/traces.ts` (new) | Narrative, registered in `src/data/theory/index.ts`. |
| `src/data/theory/td.ts` (modify) | Forward link from its closing section to the new module. |
| `src/data/curriculum.ts` (modify) | Insert `traces` between `fa` and `pg`. |
| `src/components/ModuleDetail.tsx` (modify) | Register module and labs; drop `EligibilityTraces` from `td`'s extras. |
| `e2e/helpers.ts`, `e2e/labs.spec.ts`, `README.md` (modify) | `MODULE_IDS`, behavioural tests, gap list. |

## Two design decisions, with reasons

**TD(0) keeps its own code path.** Implementing it as TD(λ) with `lambda = 0` is tempting and would
be shorter. Don't: the anchor test asserts λ=0 is bit-identical to TD(0), and if one is defined as the
other the test becomes a tautology that guards nothing. Two independent paths are what give it teeth.

**`buffer` and `history` are separate fields.** The original uses one `history` array as both the
n-step pending-update buffer and the display log, which is the structural reason the episode-end
flush was never expressible. Splitting them is a prerequisite for Task 3, not a stylistic choice.

---

### Task 1: The chain, its true values, and the prediction methods

**Files:**
- Create: `src/rl/traces.ts`, `src/rl/traces.test.ts`

**Interfaces:**
- Consumes: nothing outside `src/rl/`.
- Produces: `CHAIN_STATES`, `CHAIN_TERMINAL`, `CHAIN_GAMMA`, `CHAIN_STEP_REWARD`, `CHAIN_GOAL_REWARD`, `chainReward(nextState: number): number`, `trueValues(): number[]`, `TraceMethod = 'td0' | 'tdlambda' | 'nstep'`, `TraceConfig`, `ChainState`, `DEFAULT_TRACE_CONFIG`, `createChainState(): ChainState`, `chainStep(state: ChainState, config: TraceConfig): ChainState`.

- [ ] **Step 1: Write the failing test**

Create `src/rl/traces.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  CHAIN_GAMMA,
  CHAIN_STATES,
  CHAIN_TERMINAL,
  DEFAULT_TRACE_CONFIG,
  chainReward,
  chainStep,
  createChainState,
  trueValues,
  type ChainState,
  type TraceConfig,
} from './traces';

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
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/rl/traces.test.ts`
Expected: FAIL — cannot resolve `./traces`.

- [ ] **Step 3: Write the implementation**

Create `src/rl/traces.ts`:

```ts
/**
 * Eligibility traces on a deterministic chain — Sutton & Barto ch. 12, plus SARSA(lambda).
 *
 * The prediction half was lifted out of src/components/EligibilityTraces.tsx, where it had lived
 * inline and untested. The chain is deterministic, which is what makes it a good teaching example:
 * there is one correct value function, `trueValues()` computes it exactly, and every method here
 * must converge to it whatever lambda or n is chosen.
 */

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
```

- [ ] **Step 4: Run the tests**

Run: `npx vitest run src/rl/traces.test.ts`
Expected: PASS.

If the convergence tests fail, do **not** widen the tolerance first. Measure the actual final error
with a throwaway script and establish whether the method or the tolerance is wrong. Report the
numbers either way. A tolerance loosened to get green is a test that proves nothing.

- [ ] **Step 5: Prove the anchor has teeth**

Temporarily change the TD(0) branch's `values[current] += config.alpha * tdError;` to
`values[current] += config.alpha * tdError * 0.999;`.

Run: `npx vitest run src/rl/traces.test.ts`
Expected: FAIL on "agree exactly when lambda is 0".

Restore it and confirm PASS. If that mutation passes, the two paths are not independent and the
anchor is worthless — fix that before continuing.

- [ ] **Step 6: Full gate and commit**

```bash
npm run lint && npm run typecheck && npm test
git add src/rl/traces.ts src/rl/traces.test.ts
git commit -m "Extract the eligibility-traces algorithms into a tested module"
```

---

### Task 2: Make the lab consume the extracted module

**Files:**
- Modify: `src/components/EligibilityTraces.tsx`

**Interfaces:**
- Consumes: everything Task 1 produced.
- Produces: nothing new. The component's rendered output must be unchanged.

This task must not change behaviour. It is the extraction's proof.

- [ ] **Step 1: Record the current behaviour**

Start `npm run dev`. Open the `td` module's labs tab, find "Eligibility Traces". For each of the
three methods, press Step exactly 12 times from a fresh Reset and write down the canvas
`aria-label` verbatim — it reports the position, all six values and all six traces, which is
precisely the state that must not move. Keep these three strings.

- [ ] **Step 2: Rewire the component**

Delete the local `NUM_STATES`, `TERMINAL`, `GAMMA`, `getReward`, the `TraceState` interface and the
whole body of the `step` callback. Import from the pure module instead:

```tsx
import {
  CHAIN_STATES,
  CHAIN_TERMINAL,
  DEFAULT_TRACE_CONFIG,
  chainStep,
  createChainState,
  trueValues,
  type TraceMethod,
} from '../rl/traces';
```

Hold the state and drive it:

```tsx
  const [state, setState] = useState(createChainState);
  const config = { method, lambda, nSteps, alpha };

  const step = useCallback(() => {
    // chainStep is pure and the chain is deterministic, so this updater is safe to double-invoke.
    setState(prev => chainStep(prev, { method, lambda, nSteps, alpha }));
  }, [method, lambda, nSteps, alpha]);
```

Keep `mode`/`lambda`/`nSteps`/`alpha` as component state and keep every control, label, `id`,
`htmlFor`, `role="group"` and `aria-pressed` exactly as they are. Replace uses of the deleted
constants with the imported ones. The rendering code reads `state.values`, `state.eligibility`,
`state.position` and `state.history`, all of which `ChainState` still provides.

- [ ] **Step 3: Compare against the recorded behaviour**

Restart the dev server if needed. Repeat Step 1 exactly — same method, same 12 presses from Reset —
and diff the three `aria-label` strings against what you recorded.

They must match character for character. If any differs, the extraction changed behaviour: find out
why rather than accepting the new numbers. The one exception is `nstep`, which Task 3 is about to
change deliberately — if `nstep` differs *now*, that is still a bug, because Task 3 has not landed.

- [ ] **Step 4: Full gate and commit**

```bash
npm run lint && npm run typecheck && npm test
git add src/components/EligibilityTraces.tsx
git commit -m "Make the eligibility-traces lab render-only"
```

---

### Task 3: Fix the n-step episode-end flush

**Files:**
- Modify: `src/rl/traces.ts` only if the test fails
- Test: `src/rl/traces.test.ts` (append)

**Interfaces:**
- Consumes: Task 1's exports.
- Produces: no new exports. Behaviour of `chainStep` under `method: 'nstep'` changes at episode end.

The implementation in Task 1 already drains the buffer. This task exists to prove that the drain is
load-bearing and to pin it, because the original implementation flushed once and the states nearest
the goal were therefore never updated.

- [ ] **Step 1: Write the test**

Append to `src/rl/traces.test.ts`:

```ts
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
```

- [ ] **Step 2: Prove the test catches the original bug**

Temporarily replace the drain loop in the `done` branch with the single flush the original did:

```ts
    if (done) {
      if (buffer.length > 0) flushOldest(0);
    } else if (buffer.length >= config.nSteps) {
```

Run: `npx vitest run src/rl/traces.test.ts`
Expected: FAIL on both new cases — `S3`/`S4` still zero, and a non-empty buffer.

Restore the drain loop. Expected: PASS.

- [ ] **Step 3: Confirm the lab's numbers moved, and only for n-step**

Run the dev server and repeat Task 2 Step 1's procedure. `td0` and `tdlambda` must still match the
strings recorded there. `nstep` must now differ, with the states nearest the goal no longer zero.
Note both facts in the commit message — this is the one commit in the plan that is *supposed* to
change what the lab shows.

- [ ] **Step 4: Full gate and commit**

```bash
npm run lint && npm run typecheck && npm test
git add src/rl/traces.ts src/rl/traces.test.ts
git commit -m "Flush the whole n-step buffer when the episode ends"
```

---

### Task 4: SARSA(λ)

**Files:**
- Modify: `src/rl/tabular.ts` (export `epsilonGreedy`), `src/rl/traces.ts` (append)
- Test: `src/rl/traces.test.ts` (append)

**Interfaces:**
- Consumes: `RunConfig`, `RunResult`, `runSarsa`, `DEFAULT_CONFIG`, `epsilonGreedy` from `./tabular`; `START`, `NUM_ACTIONS`, `initQ`, `stepEnv`, `type QTable` from `./cliff`; `seededRng` from `./random`.
- Produces: `SarsaLambdaConfig = RunConfig & { lambda: number }`, `runSarsaLambda(cfg: SarsaLambdaConfig): RunResult`.

- [ ] **Step 1: Export `epsilonGreedy` from `tabular.ts`**

In `src/rl/tabular.ts`, change `function epsilonGreedy(` to `export function epsilonGreedy(` and add
above it:

```ts
/**
 * Exported so SARSA(lambda) in traces.ts can consume random draws in the identical order to
 * runSarsa. That equality is what its lambda = 0 test asserts, and it only holds if both use the
 * same selection routine — argmaxRandomTies consumes a variable number of draws per call.
 */
```

- [ ] **Step 2: Write the failing test**

Append to `src/rl/traces.test.ts`:

```ts
// One import per module: two separate `from './tabular'` lines would trip no-duplicate-imports.
import { DEFAULT_CONFIG, OPTIMAL_RETURN, runSarsa } from './tabular';
import { runSarsaLambda } from './traces';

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
    const { returns } = runSarsaLambda({ ...base, lambda: 0.9 });
    const settled = mean(returns.slice(-50));
    // SARSA is on-policy, so exploration keeps it short of the optimum; it must get close without
    // claiming to reach it.
    expect(settled).toBeGreaterThan(OPTIMAL_RETURN - 25);
    expect(settled).toBeLessThanOrEqual(0);
  });

  it('does not diverge for any lambda', () => {
    for (const lambda of [0, 0.5, 0.9, 1]) {
      const { returns } = runSarsaLambda({ ...base, lambda });
      expect(returns.every(Number.isFinite), `lambda=${lambda}`).toBe(true);
    }
  });

  it('is reproducible from its seed', () => {
    const a = runSarsaLambda({ ...base, lambda: 0.9 });
    const b = runSarsaLambda({ ...base, lambda: 0.9 });
    expect(a.returns).toEqual(b.returns);
    expect(runSarsaLambda({ ...base, seed: 8, lambda: 0.9 }).returns).not.toEqual(a.returns);
  });
});
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `npx vitest run src/rl/traces.test.ts`
Expected: FAIL — `runSarsaLambda` is not exported.

- [ ] **Step 4: Implement `runSarsaLambda`**

Append to `src/rl/traces.ts` (and add the imports it needs at the top of the file):

```ts
import { NUM_ACTIONS, START, initQ, stepEnv, type QTable } from './cliff';
import { seededRng } from './random';
import { epsilonGreedy, type RunConfig, type RunResult } from './tabular';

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
```

- [ ] **Step 5: Run the tests**

Run: `npx vitest run src/rl/traces.test.ts`
Expected: PASS.

The λ=0 equality is the one to watch. If it fails, the two loops consume randomness differently —
compare against `runSarsa` in `src/rl/tabular.ts` line by line rather than adjusting the test. Do not
weaken `toEqual` to a tolerance.

- [ ] **Step 6: Report the runtime**

Run: `npx vitest run src/rl/traces.test.ts` and record the reported duration. These tests run 200
episodes several times over; note the figure in the commit message so a later reader knows what this
file costs in CI.

- [ ] **Step 7: Full gate and commit**

```bash
npm run lint && npm run typecheck && npm test
git add src/rl/traces.ts src/rl/traces.test.ts src/rl/tabular.ts
git commit -m "Add SARSA(lambda) with accumulating traces"
```

---

### Task 5: The SARSA(λ) lab

**Files:**
- Create: `src/components/SarsaLambda.tsx`

**Interfaces:**
- Consumes: `runSarsaLambda`, `SarsaLambdaConfig` from `../rl/traces`; `DEFAULT_CONFIG`, `OPTIMAL_RETURN` from `../rl/tabular`; `useCanvas` from `../hooks/useCanvas`; the chart helpers from `../utils/chart`.
- Produces: a default-exported React component taking no props.

**Read `src/components/AlgorithmComparison.tsx` first.** It already charts several tabular runs
against each other on Cliff Walking with a reference line, which is exactly this lab's shape. Match
its structure, its use of `makePlot`/`drawBackground`/`drawHorizontalGrid`/`drawXTicks`/`drawSeries`/
`drawReferenceLine`/`withClip`/`drawTitle`/`drawAxisTitles`, and its comment density.

Build a lab that:

1. Charts smoothed return per episode for **three λ values — 0, 0.5, 0.9** — on the same axes, with a
   reference line at `OPTIMAL_RETURN` labelled as the optimum. Use `runningAverage` from
   `../utils/chart` for smoothing, as the existing comparison lab does.
2. Computes the curves **only on an explicit button press, deferred via `setTimeout`, showing a
   pending state first.** `runSarsaLambda` runs 200 episodes per λ, so three curves is a
   multi-hundred-millisecond block on the main thread — measure it and put the figure in a comment.
   This is not optional: `DynaMaze.tsx` had exactly this problem and the fix is precedent.
3. Exposes a labelled slider for α over the range the existing labs use, and recomputes on demand
   rather than on every slider tick.
4. Gives the canvas an `aria-label` that interpolates the live state — which λ values are plotted and
   each one's final smoothed return — so it is meaningful with the chart unseen.
5. Says in one short caption what the learner should notice: longer traces propagate credit from the
   goal back along the path faster, so the curve rises sooner, and λ=0 is the one-step SARSA baseline
   they already met in Chapter 6–7.

Do not add controls the lab does not need. No λ slider — the three fixed curves are the comparison.

- [ ] **Step 1: Build the component**

Write `src/components/SarsaLambda.tsx` to the description above.

- [ ] **Step 2: Verify it renders**

The lab is not registered yet — Task 7 does that — so add a temporary registration under `td` in
`src/components/ModuleDetail.tsx` to see it, then remove it. Run the dev server and confirm: the
pending state paints before the curves appear, all three curves and the reference line draw, the α
slider responds, the `aria-label` updates, and the console is free of errors and React warnings.
Record the measured compute time.

Confirm `git status` shows no leftover edit to `ModuleDetail.tsx` before committing.

- [ ] **Step 3: Full gate and commit**

```bash
npm run lint && npm run typecheck && npm test
git add src/components/SarsaLambda.tsx
git commit -m "Add the SARSA(lambda) comparison lab"
```

---

### Task 6: The Chapter 12 theory narrative

**Files:**
- Create: `src/data/theory/traces.ts`
- Modify: `src/data/theory/index.ts`, `src/data/theory/td.ts`

**Interfaces:**
- Consumes: `TheorySection` from `./types`.
- Produces: `tracesTheory: readonly TheorySection[]`, registered under `traces`.

**Read `src/data/theory/td.ts` first** and match its voice exactly. Note the global constraints on
theory bodies: no backslash, no control characters, cited figures declared in `cites`.

Five sections. Headings and formula LaTeX are fixed; write the bodies.

1. **`heading: 'The span between one step and the whole episode'`** — no formula. Establish: Chapter 6
   ended by naming the n-step spectrum without building it; an n-step method waits n transitions
   before it can update, which reintroduces the delay TD removed; the question this chapter answers is
   whether you can average over all n at once and still update online.

2. **`heading: 'The lambda-return'`** — formula
   `{ name: 'The lambda-return', latex: 'G_t^\\lambda = (1 - \\lambda) \\sum_{n=1}^{\\infty} \\lambda^{n-1} G_t^{(n)}' }`.
   Establish: weight every n-step return geometrically and sum; the weights are normalised so they
   total one; λ=0 puts all weight on the one-step return and λ=1 puts it all on the full return, so
   the parameter interpolates continuously between TD(0) and Monte Carlo; this is the *forward* view,
   defined by looking ahead, and as stated it is not implementable online because it needs the future.

3. **`heading: 'Traces: the same thing computed backwards'`** — formula
   `{ name: 'Accumulating trace', latex: 'e_t(s) = \\gamma\\lambda\\, e_{t-1}(s) + \\mathbb{1}[S_t = s]' }`.
   `lab: { moduleId: 'traces', note: 'The lab shows the trace of every state as a height, and the values updating in proportion to it.' }`
   Establish: keep a decaying number per state recording how recently it was visited; on each step
   apply the single TD error to every state in proportion to its trace; this is the *backward* view,
   needs only what has already happened, and updates online; the two views compute the same total
   update over an episode, which is the chapter's central equivalence and the reason the trick is
   principled rather than a heuristic. Note the chain the lab uses has γ of 0.95 and its optimal
   values are known exactly, so the estimates can be seen converging to the right numbers rather than
   merely settling. Cite nothing numeric unless you cite it properly — if you state the 0.95, declare
   it against `CHAIN_GAMMA`.

4. **`heading: 'Traces for control'`** — formula
   `{ name: 'SARSA(lambda)', latex: 'Q(s,a) \\leftarrow Q(s,a) + \\alpha\\, \\delta_t\\, e_t(s,a)' }`.
   `lab: { moduleId: 'traces', note: 'The control lab runs three trace lengths on Cliff Walking against the one-step baseline from the previous chapter.' }`
   Establish: keep traces over state-action pairs instead of states and the same construction does
   control; the practical gain is credit assignment over distance — reaching the goal updates the
   whole path that led there in one step, rather than seeping backward one state per episode; on Cliff
   Walking the optimal return is -13, and longer traces reach a good policy in fewer episodes without
   changing what the optimal policy is. Cite `OPTIMAL_RETURN` as `-13`.

5. **`heading: 'What this costs you'`** — no formula. Establish: an extra parameter to tune, and one
   whose best value is problem-dependent; a trace per state, or per state-action pair, which is memory
   the tabular case can afford and larger problems may not; accumulating traces can grow without
   bound when a state is revisited quickly, which is what replacing traces exist to fix and this
   module does not implement; and the equivalence between the two views is exact only for the offline
   forward view, so the online backward version is a close approximation rather than the same
   algorithm — true online TD(λ) is what closes that gap.

- [ ] **Step 1: Write the narrative**

Create `src/data/theory/traces.ts` exporting `tracesTheory`.

- [ ] **Step 2: Register it**

In `src/data/theory/index.ts`:

```ts
import { tracesTheory } from './traces';
```
```ts
  traces: tracesTheory,
```

- [ ] **Step 3: Add the forward link from Chapter 6–7**

`src/data/theory/td.ts`'s last section, `'Between one step and the whole episode'`, already discusses
eligibility traces. Add a `lab` pointer to it so the reader can follow the thread:

```ts
    lab: {
      moduleId: 'traces',
      note: 'Chapter 12 builds this out: the lambda-return, traces, and the same idea applied to control.',
    },
```

- [ ] **Step 4: Run the tests**

Run: `npx vitest run src/data/theory/theory.test.ts`
Expected: PASS. A failure on the backslash or control-character checks means a TeX command reached a
body; move it into a `formula`.

- [ ] **Step 5: Commit**

```bash
npm run lint && npm run typecheck && npm test
git add src/data/theory
git commit -m "Add the Chapter 12 theory narrative"
```

---

### Task 7: Wire in the curriculum module

**Files:**
- Modify: `src/data/curriculum.ts`, `src/components/ModuleDetail.tsx`, `e2e/helpers.ts`

**Interfaces:**
- Consumes: `EligibilityTraces` and `SarsaLambda` components; `tracesTheory` via the registry.
- Produces: a `traces` module id reachable at `#/module/traces`.

- [ ] **Step 1: Add the module to the curriculum**

In `src/data/curriculum.ts`, insert between the `fa` and `pg` entries, matching the shape of its
neighbours exactly:

```ts
  {
    id: "traces",
    chapter: "Ch. 12",
    title: "Eligibility Traces",
    subtitle: "Averaging Over Every Horizon at Once",
    colorAccent: "#fbbf24",
    icon: "🕸️",
    concepts: [
      "The λ-Return",
      "Forward vs. Backward View",
      "Eligibility Traces",
      "Accumulating Traces",
      "TD(λ)",
      "SARSA(λ)",
      "Credit Assignment Over Distance",
      "λ as an Interpolation Parameter"
    ],
    formulas: [
      { name: "λ-Return", latex: "G_t^\\lambda = (1-\\lambda)\\sum_{n=1}^{\\infty} \\lambda^{n-1} G_t^{(n)}" },
      { name: "Accumulating Trace", latex: "e_t(s) = \\gamma\\lambda\\, e_{t-1}(s) + \\mathbb{1}[S_t = s]" },
      { name: "TD(λ) Update", latex: "V(s) \\leftarrow V(s) + \\alpha\\, \\delta_t\\, e_t(s)" },
      { name: "SARSA(λ) Update", latex: "Q(s,a) \\leftarrow Q(s,a) + \\alpha\\, \\delta_t\\, e_t(s,a)" }
    ],
    algorithms: ["TD(λ)", "n-step TD", "SARSA(λ)"],
    vizDescription: "A six-state chain showing every state's trace as a height while the values converge, and SARSA(λ) on Cliff Walking at three trace lengths",
    keyInsight: "One decaying number per state turns a rule that needs the future into one you can run online — and the two agree.",
    resources: [
      { title: "Sutton & Barto, Chapter 12", url: "http://incompleteideas.net/book/the-book-2nd.html", type: "book" }
    ]
  },
```

Do not invent a second resource URL. If you want one, verify it resolves first.

- [ ] **Step 2: Register the labs and move the existing one**

In `src/components/ModuleDetail.tsx`:

Add the lazy import beside the others:

```tsx
const SarsaLambda = lazy(() => import('./SarsaLambda'));
```

Register `EligibilityTraces` as the `traces` module's primary lab in `visualizationMap`:

```tsx
  traces: EligibilityTraces,
```

Add its extra:

```tsx
  traces: [
    { title: 'SARSA(λ) on Cliff Walking', component: SarsaLambda },
  ],
```

Remove the `EligibilityTraces` line from `td`'s `extraVisualizations` array, leaving its other two
entries. `EligibilityTraces` stays imported — it is now the `traces` primary.

- [ ] **Step 3: Add the id to the e2e module list**

In `e2e/helpers.ts`, add `'traces'` to `MODULE_IDS` between `'fa'` and `'pg'`, matching curriculum
order.

- [ ] **Step 4: Verify end to end**

Run the dev server. Confirm: the roadmap lists nine modules with "Eligibility Traces" between
Function Approximation and Policy Gradient Methods; `#/module/traces` opens it; the theory narrative
renders with its formulas; both labs mount and run; the `td` module no longer lists the eligibility
lab but still has its other two extras; and the console is clean.

Then run the suites that iterate every module, since this change is what brings the new one into
their scope:

```bash
npx playwright test e2e/accessibility.spec.ts --project=desktop
npx playwright test e2e/navigation.spec.ts --project=desktop
```

Fix any failure at its cause.

- [ ] **Step 5: Commit**

```bash
npm run lint && npm run typecheck && npm test
git add src/data/curriculum.ts src/components/ModuleDetail.tsx e2e/helpers.ts
git commit -m "Add the Eligibility Traces module to the curriculum"
```

---

### Task 8: End-to-end tests, docs, and the final gate

**Files:**
- Modify: `e2e/labs.spec.ts`, `README.md`

**Interfaces:**
- Consumes: the registered `traces` module.
- Produces: nothing later tasks depend on.

- [ ] **Step 1: Read the existing lab tests**

Open `e2e/labs.spec.ts` and read two or three existing tests, including the `planning` ones. Match
their idioms: `openLabs` from `./helpers`, real accessible names, state-based waits over fixed
sleeps, and `expect.poll` where a value converges.

- [ ] **Step 2: Write the tests**

Add to `e2e/labs.spec.ts`:

Note the idiom, which is not obvious: `openLabs` returns `void`. Scoping to a lab is a separate call
to the `lab(page, heading)` helper, and both are imported from `./helpers`. The file's existing
`import { lab, openLabs } from './helpers';` already covers it.

```ts
test('the chain lab steps and its traces change', async ({ page }) => {
  await openLabs(page, 'traces');
  const chain = lab(page, /Interactive Lab: Eligibility Traces/);
  const canvas = chain.getByRole('img', { name: /Six-state chain/ });

  const before = (await canvas.getAttribute('aria-label')) ?? '';
  for (let i = 0; i < 6; i++) await chain.getByRole('button', { name: 'Step →' }).click();
  const after = (await canvas.getAttribute('aria-label')) ?? '';

  // The label reports position, all six values and all six traces, so real stepping must change it.
  expect(after).not.toBe(before);
  expect(after).toMatch(/Agent at S[1-5]/);
});

test('the chain lab switches credit-assignment method', async ({ page }) => {
  await openLabs(page, 'traces');
  const chain = lab(page, /Interactive Lab: Eligibility Traces/);
  const group = chain.getByRole('group', { name: 'Credit-assignment method' });

  await group.getByRole('button', { name: 'TD(0)' }).click();
  await expect(group.getByRole('button', { name: 'TD(0)' })).toHaveAttribute('aria-pressed', 'true');

  await group.getByRole('button', { name: 'n-step' }).click();
  await expect(group.getByRole('button', { name: 'n-step' })).toHaveAttribute('aria-pressed', 'true');
  await expect(group.getByRole('button', { name: 'TD(0)' })).toHaveAttribute('aria-pressed', 'false');
});

test('the SARSA(lambda) lab computes its curves on demand', async ({ page }) => {
  await openLabs(page, 'traces');
  const sarsa = lab(page, /SARSA/);
  const chart = sarsa.getByRole('img', { name: /Return per episode/ });

  await sarsa.getByRole('button', { name: /Compute/ }).click();
  // Three runs of 200 episodes each on the main thread, so allow real time here.
  await expect(chart).toBeVisible({ timeout: 30_000 });

  const label = (await chart.getAttribute('aria-label')) ?? '';
  const finals = [...label.matchAll(/-?\d+(?:\.\d+)?/g)].map(Number);
  expect(finals.length, 'no numbers in the chart label').toBeGreaterThan(0);
  // Guard against a label that renders NaN, which would otherwise satisfy a looser check.
  expect(finals.every(Number.isFinite)).toBe(true);
});
```

The method-button names (`TD(0)`, `TD(λ)`, `n-step`), the `Step →` button and the
`Credit-assignment method` group label were read from the component and are correct as written. The
two lab headings depend on what Task 7 registers and what Task 5 titles its chart — check both
against the rendered markup and adjust the regexes if they differ, keeping the assertions intact.

- [ ] **Step 3: Run them**

Run: `npx playwright test e2e/labs.spec.ts --project=desktop`
Expected: PASS.

- [ ] **Step 4: Prove they can fail**

Temporarily make `chainStep` return its input unchanged (`return state;` at the top). Re-run.
Expected: the stepping test fails. Restore and confirm green.

- [ ] **Step 5: Update the README**

Remove the Chapter 12 bullet from "Not yet covered" and update the sentence that describes the
curriculum span, which currently reads "chapters 2–6, 8–10 and 13".

Counts in this file have gone stale three times. **Count, do not adjust**: run `npm test` for the
test total, and count `visualizationMap` plus `extraVisualizations` entries in `ModuleDetail.tsx` for
the lab-slot figure and the distinct components for the component figure. Update the module count in
the opening paragraph too.

- [ ] **Step 6: Run the full gate**

```bash
npm run lint
npm run typecheck
npm test
npm run build
npx playwright test --project=desktop
npx playwright test --project=mobile
```

- [ ] **Step 7: Verify the production build**

Lab chunks are code-split and KaTeX is a deferred dynamic import, so a broken import passes against
the dev server and fails only in the built output.

```bash
npm run preview -- --port 4178 --strictPort
```

Open `#/module/traces`, confirm both labs mount and the narrative renders with its formulas, and the
console is clean.

- [ ] **Step 8: Commit**

```bash
git add e2e/labs.spec.ts README.md
git commit -m "Cover the traces module end to end and document it"
```

---

## Not yet covered

Chapter 11 (off-policy with function approximation, the deadly triad) and the remaining Chapter 8
sections — prioritised sweeping, expected versus sample updates, trajectory sampling, and
decision-time planning — each get their own spec. Replacing and dutch traces, and true online TD(λ),
are out of scope per the design doc.

## Self-review

**Spec coverage.** Environment, `trueValues` and the three prediction methods → Task 1. Component
becomes render-only → Task 2. The n-step flush defect → Task 3. SARSA(λ) → Task 4. Control lab →
Task 5. Narrative → Task 6. Curriculum position, lab move, `MODULE_IDS` → Task 7. E2E, README, gate →
Task 8. The spec's three extraction-risk mitigations map to Task 1 Step 5 (identity test first),
Task 2 Steps 1 and 3 (browser before/after), and Task 3 being its own commit. The spec's second
recorded defect — the wrong header comment — is handled by Task 2 deleting that comment along with
the constants it described.

**Deliberate departures from the spec.**

1. **The n-step fix is written correctly in Task 1 and *proved* in Task 3**, rather than being written
   buggy in Task 1 and fixed later. Deliberately shipping a known defect so a later task can fix it
   would leave the repository broken at an intermediate commit for no gain. Task 3 keeps its
   independent value: it pins the behaviour with a test and demonstrates by mutation that the drain is
   load-bearing, and its commit is still the one that changes the lab's numbers.
2. **`epsilonGreedy` is exported from `tabular.ts`**, which the spec did not anticipate. The
   alternative is duplicating it in `traces.ts`, and duplication would break the λ=0 equality test in
   a way that looks like an algorithm bug: `argmaxRandomTies` consumes a variable number of draws per
   call, so two copies would desynchronise the seeded stream.

**Two defects found while checking the plan's own code against the repository**, both fixed above
rather than left for an implementer to hit: Task 8's tests called `const lab = await openLabs(...)`,
but `openLabs` returns `void` — scoping needs the separate `lab(page, heading)` helper — and Task 4's
test had two `from './tabular'` import lines, which `no-duplicate-imports` would reject. The
selectors that could be verified against the components were, and are correct as written; the two
that depend on Tasks 5 and 7 are flagged as needing a check.

**Placeholder scan.** No "TBD" or "handle edge cases". Every code step carries real code. Tasks 5 and
6 specify content and constraints rather than finished text, matching the precedent set and recorded
in the theory-narrative plan; both name every value, formula and citation to use. Task 8 Step 5
deliberately does not prescribe README wording, because its counts must be counted rather than
transcribed.

**Type consistency.** `ChainState`, `TraceConfig`, `TraceMethod`, `SarsaLambdaConfig` are each defined
once in Tasks 1 and 4 and used unchanged. `chainStep(state, config)` and
`runSarsaLambda(cfg)` keep one signature throughout. `buffer` and `history` are distinct fields
everywhere. The registry key, the curriculum `id`, the `MODULE_IDS` entry and both `lab.moduleId`
values in Task 6 are all `traces`.

**One risk carried into execution.** Task 4's λ=0 equality depends on `runSarsaLambda`'s loop
consuming random draws in exactly `runSarsa`'s order. The plan's implementation mirrors it, but if
`tabular.ts`'s `runSarsa` is ever restructured the equality breaks for a reason that has nothing to do
with traces. The test comment should say so.

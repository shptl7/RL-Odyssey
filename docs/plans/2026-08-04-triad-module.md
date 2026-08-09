# Chapter 11 Module (The Deadly Triad) Implementation Plan

**Goal:** Add a `triad` module whose single lab is Baird's counterexample with a switch for each leg of the deadly triad, turning "any two are safe" from a claim the site asserts into one a learner can switch off and watch stop.

**Architecture:** A new pure `src/rl/baird.ts` holds the seven-state MDP, both feature layouts and a `bairdStep` in the same value-object shape as `chainStep` and `dynaStep`. One React lab charts the eight weight trajectories on a log axis with three toggles. The module is registered between `fa` and `traces`.

**Tech Stack:** TypeScript, React 19, Vitest (unit), Playwright (e2e), canvas 2D via `useCanvas`, charts via `src/utils/chart.ts`.

## Global Constraints

- Design doc: `docs/specs/2026-08-04-deadly-triad-module-design.md`
- Environment, fixed: seven states, eight weights, **every reward zero**. Action `solid` goes to state 6 (0-indexed); action `dashed` goes to a uniformly chosen state in 0–5. Target policy always takes solid. Behaviour policy takes solid with probability 1/7.
- Feature layouts, fixed. Aliased: for states 0–5, `phi[s] = 2` and `phi[7] = 1`; for state 6, `phi[6] = 1` and `phi[7] = 2`. Tabular: one-hot, `phi[s] = 1`.
- Defaults, fixed: `GAMMA = 0.99`, `ALPHA = 0.01`, `INITIAL_WEIGHTS = [1, 1, 1, 1, 1, 1, 10, 1]`.
- Importance ratio: 7 on solid, 0 on dashed. On-policy mode uses ratio 1 throughout.
- **Measured before this plan was written, over 5000 steps and seeds 1–5 — reproduce, do not transcribe:** all three ingredients gives max abs weight `3.0e6`–`5.9e6`; tabular features `~9.3`; on-policy `7.76`; `gamma = 0` `6.77` while still performing **707 updates in 5000 steps**.
- **All randomness enters `bairdStep` as a `draws` argument.** The chain is stochastic, so unlike the Chapter 12 chain this one does need draws. Never call `Math.random()` inside a React state updater — this codebase has a documented history of that bug.
- **Never write `ref.current = value` during render.** ESLint's `react-hooks/refs` rule fails the build.
- Every `<input type="range">` needs an `id` and a matching `<label htmlFor>`; every non-decorative `<canvas>` an `aria-label` describing its current state; every button inside a `role="group"` an `aria-pressed`.
- Theory bodies contain **no backslash and no control characters** — bodies are template literals, so `\frac` becomes a form feed and `\alpha` silently loses its backslash. `src/data/theory/theory.test.ts` enforces both, at runtime and by reading the source. Cited figures are declared in `cites` and checked against the live constant.
- Run `npm run lint && npm run typecheck && npm test` before every commit. All three must pass. The suite currently has 201 tests and must stay green.

## File Structure

| File | Responsibility |
| --- | --- |
| `src/rl/baird.ts` (new) | The MDP, both feature layouts, the semi-gradient off-policy TD update, `bairdStep`, and a batch runner. Pure. |
| `src/rl/baird.test.ts` (new) | The divergence anchor, the three toggle controls, and the not-inert check. |
| `src/components/BairdCounterexample.tsx` (new) | The lab. |
| `src/data/theory/triad.ts` (new) | Narrative, registered in `src/data/theory/index.ts`. |
| `src/data/theory/fa.ts` (modify) | Forward link from its deadly-triad section. |
| `src/data/curriculum.ts` (modify) | Insert `triad` between `fa` and `traces`. |
| `src/components/ModuleDetail.tsx`, `e2e/helpers.ts`, `e2e/labs.spec.ts`, `README.md` (modify) | Registration, `MODULE_IDS`, behavioural tests, gap list. |

## One sequencing rule, learned the hard way

`src/data/theory/theory.test.ts` asserts every registered theory chapter keys to a **real module id**.
So the curriculum entry must land **before or with** the theory registration. The previous module's
plan got this backwards and an implementer had to pull the curriculum entry forward mid-task. Here,
**Task 4 adds the curriculum entry and Task 5 adds the narrative** — do not swap them.

---

### Task 1: The environment and the divergence anchor

**Files:**
- Create: `src/rl/baird.ts`, `src/rl/baird.test.ts`

**Interfaces:**
- Consumes: `seededRng` and `type Rng` from `./random`.
- Produces: `NUM_STATES`, `NUM_WEIGHTS`, `SOLID_TARGET`, `BEHAVIOUR_SOLID_PROB`, `GAMMA`, `ALPHA`, `INITIAL_WEIGHTS`, `type FeatureMode = 'aliased' | 'tabular'`, `features(state, mode): number[]`, `value(weights, state, mode): number`, `TriadConfig`, `DEFAULT_TRIAD_CONFIG`, `BairdState`, `BairdDraws`, `createBairdState(): BairdState`, `drawBaird(rng?): BairdDraws`, `bairdStep(state, config, draws): BairdState`, `runBaird(config, steps, seed): { weights: number[]; history: number[][]; updates: number; maxAbsWeight: number }`.

- [ ] **Step 1: Write the failing test**

Create `src/rl/baird.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  ALPHA,
  DEFAULT_TRIAD_CONFIG,
  GAMMA,
  INITIAL_WEIGHTS,
  NUM_STATES,
  NUM_WEIGHTS,
  bairdStep,
  createBairdState,
  drawBaird,
  features,
  runBaird,
  value,
  type TriadConfig,
} from './baird';
import { seededRng } from './random';

const SEEDS = [1, 2, 3, 4, 5];
const STEPS = 5000;

describe('Baird features', () => {
  it('alias states onto shared weights', () => {
    // States 0-5 each own one weight at value 2 and share weight 7 at value 1.
    for (let s = 0; s < 6; s++) {
      const f = features(s, 'aliased');
      expect(f[s], `state ${s}`).toBe(2);
      expect(f[7], `state ${s} shared`).toBe(1);
      expect(f.filter(x => x !== 0)).toHaveLength(2);
    }
    // State 6 owns weight 6 at value 1 and takes a double share of weight 7.
    const last = features(6, 'aliased');
    expect(last[6]).toBe(1);
    expect(last[7]).toBe(2);
  });

  it('give every state its own weight in tabular mode', () => {
    for (let s = 0; s < NUM_STATES; s++) {
      const f = features(s, 'tabular');
      expect(f[s]).toBe(1);
      expect(f.filter(x => x !== 0)).toHaveLength(1);
    }
  });
});

describe('the true value function', () => {
  it('is zero everywhere and exactly representable', () => {
    // Every reward is zero, so every return is zero. The weights that express it exist — which is
    // what makes the divergence damning rather than a limitation of the approximator.
    const zero = new Array<number>(NUM_WEIGHTS).fill(0);
    for (let s = 0; s < NUM_STATES; s++) {
      expect(value(zero, s, 'aliased'), `state ${s}`).toBe(0);
      expect(value(zero, s, 'tabular'), `state ${s}`).toBe(0);
    }
  });
});

describe('off-policy semi-gradient TD on Baird', () => {
  it('diverges with all three ingredients present', () => {
    // The anchor. Measured before this plan: 3.0e6 to 5.9e6 over these seeds. The bound is set an
    // order of magnitude below the smallest measurement, so it fails loudly if divergence stops
    // without being so tight that ordinary variation trips it.
    for (const seed of SEEDS) {
      const { maxAbsWeight } = runBaird(DEFAULT_TRIAD_CONFIG, STEPS, seed);
      expect(maxAbsWeight, `seed ${seed}`).toBeGreaterThan(1e5);
    }
  });

  it('stays bounded with tabular features', () => {
    const config: TriadConfig = { ...DEFAULT_TRIAD_CONFIG, featureMode: 'tabular' };
    for (const seed of SEEDS) {
      expect(runBaird(config, STEPS, seed).maxAbsWeight, `seed ${seed}`).toBeLessThan(100);
    }
  });

  it('stays bounded on-policy', () => {
    const config: TriadConfig = { ...DEFAULT_TRIAD_CONFIG, offPolicy: false };
    for (const seed of SEEDS) {
      expect(runBaird(config, STEPS, seed).maxAbsWeight, `seed ${seed}`).toBeLessThan(100);
    }
  });

  it('stays bounded without bootstrapping', () => {
    const config: TriadConfig = { ...DEFAULT_TRIAD_CONFIG, gamma: 0 };
    for (const seed of SEEDS) {
      expect(runBaird(config, STEPS, seed).maxAbsWeight, `seed ${seed}`).toBeLessThan(100);
    }
  });

  it('bounds the no-bootstrapping run by learning, not by doing nothing', () => {
    /**
     * This is the test that rejects the design that was nearly shipped. An n-step return was the
     * obvious way to remove bootstrapping, but off-policy importance sampling zeroes the ratio on
     * every dashed action, so an n-step update survives only if the behaviour policy picks solid n
     * times running — probability 3.5e-9 at n = 10. The weights would have stayed bounded because
     * nothing ever fired.
     *
     * gamma = 0 removes bootstrapping without that artefact, and this pins the difference: it must
     * perform comparably many updates to the diverging run, and it must reach the right answer.
     */
    const diverging = runBaird(DEFAULT_TRIAD_CONFIG, STEPS, 1);
    const noBootstrap = runBaird({ ...DEFAULT_TRIAD_CONFIG, gamma: 0 }, STEPS, 1);

    expect(noBootstrap.updates).toBeGreaterThan(diverging.updates * 0.5);
    for (let s = 0; s < NUM_STATES; s++) {
      expect(Math.abs(value(noBootstrap.weights, s, 'aliased')), `state ${s}`).toBeLessThan(0.5);
    }
  });
});

describe('bairdStep purity', () => {
  const config = DEFAULT_TRIAD_CONFIG;

  it('does not mutate the state it was given', () => {
    const rng = seededRng(4);
    let state = createBairdState();
    for (let i = 0; i < 10; i++) state = bairdStep(state, config, drawBaird(rng));

    const snapshot = JSON.stringify(state);
    bairdStep(state, config, drawBaird(rng));
    expect(JSON.stringify(state)).toBe(snapshot);
  });

  it('is idempotent — replaying the same draws gives the same result', () => {
    // The lab calls this from a React state updater, which StrictMode double-invokes.
    const rng = seededRng(9);
    let state = createBairdState();
    for (let i = 0; i < 40; i++) {
      const draws = drawBaird(rng);
      const a = bairdStep(state, config, draws);
      const b = bairdStep(state, config, draws);
      expect(b).toEqual(a);
      state = a;
    }
  });

  it('starts from the documented weights', () => {
    expect(createBairdState().weights).toEqual([...INITIAL_WEIGHTS]);
    expect(GAMMA).toBe(0.99);
    expect(ALPHA).toBe(0.01);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/rl/baird.test.ts`
Expected: FAIL — cannot resolve `./baird`.

- [ ] **Step 3: Write the implementation**

Create `src/rl/baird.ts`:

```ts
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
```

- [ ] **Step 4: Run the tests**

Run: `npx vitest run src/rl/baird.test.ts`
Expected: PASS.

**If the divergence test fails, do not lower its bound.** Measure what the run actually reaches with
a throwaway script and establish whether the implementation or the bound is wrong. Report the numbers
either way. The whole module rests on this behaviour being real, so a bound loosened to get green
would hollow out everything built on top of it.

- [ ] **Step 5: Confirm the anchor discriminates**

Temporarily set `featureMode: 'tabular'` inside `DEFAULT_TRIAD_CONFIG`.

Run: `npx vitest run src/rl/baird.test.ts`
Expected: FAIL on "diverges with all three ingredients present".

Restore it and confirm PASS. If the divergence test still passes with tabular features, it is not
measuring what it claims.

- [ ] **Step 6: Report the measured numbers**

Write a throwaway script that prints `maxAbsWeight` for all four configurations at seeds 1–5, and put
the table in your report. Compare it against the plan's figures — all three ingredients `3.0e6`–`5.9e6`,
tabular `~9.3`, on-policy `7.76`, `gamma = 0` `6.77` with 707 updates. Say explicitly whether yours
reproduce. Delete the script.

- [ ] **Step 7: Full gate and commit**

```bash
npm run lint && npm run typecheck && npm test
git add src/rl/baird.ts src/rl/baird.test.ts
git commit -m "Add Baird's counterexample and pin its divergence"
```

---

### Task 2: The lab

**Files:**
- Create: `src/components/BairdCounterexample.tsx`

**Interfaces:**
- Consumes: everything Task 1 produced; `useCanvas` from `../hooks/useCanvas`; the chart helpers from `../utils/chart`.
- Produces: a default-exported React component taking no props.

**Read `src/components/SarsaLambda.tsx` first.** It is the closest analogue — a lab that runs a batch
computation on an explicit button press, charts several series against each other, and shows a pending
state first. Match its structure, its use of the `src/utils/chart.ts` helpers, and its comment density.

Build a lab that:

1. **Charts the eight weight trajectories over 5000 steps on a logarithmic vertical axis.** The
   divergence spans about six orders of magnitude and a linear axis renders it as one vertical line
   and seven flat ones. Plot `log10(1 + |w|)` so zero and negative weights are representable, and say
   in the axis title that it is a log scale of absolute weight.
2. **Has three toggles, one per leg**, each a button inside a `role="group"` with `aria-pressed`:
   features aliased/tabular, bootstrapping on/off (`gamma` 0.99 or 0), behaviour off-policy/on-policy.
   Default is all three ingredients present, so the lab opens on the divergence.
3. **Recomputes on an explicit button press, deferred via `setTimeout`, painting a pending state
   first.** Measure the compute time and put the figure in a comment. `runBaird` over 5000 steps is
   far cheaper than the SARSA(λ) lab's 15 runs, so this may be fast enough to feel instant — measure
   rather than assume, and keep the deferral regardless so a slower machine does not freeze.
4. **Reports the outcome in text next to the chart**, not only in the drawing: the maximum absolute
   weight reached, formatted in exponential notation. That single number is what makes the comparison
   between toggle settings legible, and it is what a screen-reader user gets.
5. **Gives the canvas an `aria-label` interpolating live state** — which toggles are set, and the
   maximum absolute weight reached — so the result is available without seeing the chart.
6. **Says in one short caption what to notice**: the true value function is zero everywhere and `w = 0`
   expresses it exactly, so nothing here is too hard to represent; turn any single ingredient off and
   the weights stay in single digits.
7. **States the `gamma = 0` caveat honestly** where the bootstrapping toggle lives: it makes the agent
   myopic, which changes the problem in general, but not here — every reward is zero, so the correct
   value function is zero either way. Do not hide this; a reader who spots it unaided will distrust
   the rest of the lab.

Do not add controls the lab does not need. No α slider, no step-count slider — the three toggles are
the experiment.

- [ ] **Step 1: Build the component**

Write `src/components/BairdCounterexample.tsx` to the description above.

- [ ] **Step 2: Verify it renders**

The lab is not registered until Task 4, so add a temporary registration under the `fa` module in
`src/components/ModuleDetail.tsx` to see it, then remove it and confirm `git status` shows no leftover
edit to that file.

Run the dev server and confirm: the default view shows the divergence, each toggle individually
flattens it, the reported maximum absolute weight changes accordingly, the `aria-label` updates, the
pending state paints before the curves, and the console is free of errors and React warnings. Record
the measured compute time and the four maximum-weight figures you see in the UI.

- [ ] **Step 3: Full gate and commit**

```bash
npm run lint && npm run typecheck && npm test
git add src/components/BairdCounterexample.tsx
git commit -m "Add the Baird's counterexample lab"
```

---

### Task 3: The theory narrative

**Files:**
- Create: `src/data/theory/triad.ts`
- Modify: `src/data/theory/index.ts`, `src/data/theory/fa.ts`

**Interfaces:**
- Consumes: `TheorySection` from `./types`.
- Produces: `triadTheory: readonly TheorySection[]`, registered under `triad`.

**This task must come after Task 4 registers the curriculum entry**, because
`src/data/theory/theory.test.ts` asserts every registered chapter keys to a real module id. If you are
executing in order and Task 4 has not run, do that one first.

**Read `src/data/theory/fa.ts` first** — this chapter continues directly from its "What breaks"
section — and match its voice. Note the machine-enforced constraints on bodies: no backslash, no
control characters, all maths in `formula`, every stated figure declared in `cites`.

Five sections. Headings and formulas are fixed; write the bodies.

1. **`heading: 'Three ingredients, and why you want all of them'`** — no formula. Establish: each leg
   is desirable on its own terms — function approximation because tables do not scale, bootstrapping
   because it learns online and cheaply, off-policy because it lets you learn about one policy from
   another's data and reuse experience; so the triad is not a list of mistakes to avoid but a
   description of the methods you actually want; any two are safe and all three are not.

2. **`heading: 'A problem that should be easy'`** — no formula.
   `lab: { moduleId: 'triad', note: 'The lab runs this MDP and plots every weight as it moves.' }`
   Establish: describe Baird's — seven states, two actions, every reward zero, a target policy that
   always takes one action and a behaviour policy that rarely does; the features overlap so states
   share weights; and the fact that carries the chapter, that the true value function is zero
   everywhere and is exactly representable, so nothing about this problem is beyond the approximator.

3. **`heading: 'What the update does instead'`** — formula
   `{ name: 'Off-policy semi-gradient TD(0)', latex: '\\mathbf{w} \\leftarrow \\mathbf{w} + \\alpha\\, \\rho_t\\, \\delta_t\\, \\nabla \\hat{v}(S_t,\\mathbf{w})' }`.
   Establish: the update is the semi-gradient rule from the previous chapter with an importance ratio
   in front; the ratio is the target policy's probability over the behaviour policy's, so here it is
   seven when the behaviour policy takes the target's action and zero otherwise; the trouble is that
   the update distributes credit through shared weights while the states it is *updating from* are
   sampled under a distribution the target policy would never produce, so nothing constrains the
   weights back toward the answer; the result is not slow convergence but growth without bound.

4. **`heading: 'Turning one ingredient off'`** — no formula.
   `lab: { moduleId: 'triad', note: 'Each switch in the lab removes one leg, and any one of them is enough to stop the growth.' }`
   Establish: what each removal does — private weights per state mean an update cannot disturb another
   state's value; matching the behaviour policy to the target means the states you sample from are the
   ones you are learning about; and removing bootstrapping means the target no longer depends on the
   weights being updated. State the honest caveat about the third: setting the discount to zero makes
   the agent myopic and so changes the problem in general, but not on this one, because every reward
   is zero and the correct value function is zero either way.

5. **`heading: 'What this costs you'`** — no formula. Establish: the triad is not avoidable in
   practice, because the three ingredients are the reason modern methods work at all; what the field
   does instead is manage it — target networks and large replay buffers in deep RL are, among other
   things, ways of weakening the bootstrapping and off-policy legs enough to stay stable; there are
   methods with genuine convergence guarantees under all three, gradient-TD and emphatic TD among
   them, and they are the second half of this chapter and not implemented here; and the practical
   lesson is that a diverging run is not necessarily a bug in your code, it can be the algorithm
   behaving exactly as the theory says it will.

- [ ] **Step 1: Write the narrative**

Create `src/data/theory/triad.ts` exporting `triadTheory`.

- [ ] **Step 2: Register it**

In `src/data/theory/index.ts`:

```ts
import { triadTheory } from './triad';
```
```ts
  triad: triadTheory,
```

- [ ] **Step 3: Add the forward link from Chapter 9–10**

`src/data/theory/fa.ts`'s "What breaks" section introduces the deadly triad, but **it already carries a
`lab` pointer** to the function-approximation lab (verified: `fa.ts:47`), and a section holds one. Its
closing section, `'What this costs you'`, has none.

So attach the forward link to that closing section instead:

```ts
    lab: {
      moduleId: 'triad',
      note: 'Chapter 11 makes this concrete: a problem whose answer is representable, where the weights leave anyway.',
    },
```

This reads better than the alternative anyway — the closing section is where that chapter hands off to
what comes next, and displacing the existing pointer would cost the function-approximation lab its
link from the section that describes it.

- [ ] **Step 4: Run the tests**

Run: `npx vitest run src/data/theory/theory.test.ts`
Expected: PASS. A failure on the backslash or control-character checks means a TeX command reached a
body; move it into a `formula`.

- [ ] **Step 5: Commit**

```bash
npm run lint && npm run typecheck && npm test
git add src/data/theory
git commit -m "Add the Chapter 11 theory narrative"
```

---

### Task 4: Wire in the curriculum module

**Files:**
- Modify: `src/data/curriculum.ts`, `src/components/ModuleDetail.tsx`, `e2e/helpers.ts`

**Interfaces:**
- Consumes: the `BairdCounterexample` component.
- Produces: a `triad` module id reachable at `#/module/triad`.

**Run this before Task 3** — the theory test requires the module id to exist.

- [ ] **Step 1: Add the module to the curriculum**

In `src/data/curriculum.ts`, insert between the `fa` and `traces` entries:

```ts
  {
    id: "triad",
    chapter: "Ch. 11",
    title: "The Deadly Triad",
    subtitle: "When Off-Policy Learning Comes Apart",
    colorAccent: "#fb7185",
    icon: "💥",
    concepts: [
      "The Deadly Triad",
      "Baird's Counterexample",
      "Off-Policy Divergence",
      "Importance Sampling Ratios",
      "Aliased Features",
      "Semi-Gradient Instability",
      "Why Any Two Are Safe",
      "Managing the Triad in Practice"
    ],
    formulas: [
      { name: "Off-Policy Semi-Gradient TD(0)", latex: "\\mathbf{w} \\leftarrow \\mathbf{w} + \\alpha\\, \\rho_t\\, \\delta_t\\, \\nabla \\hat{v}(S_t,\\mathbf{w})" },
      { name: "Importance Sampling Ratio", latex: "\\rho_t = \\frac{\\pi(A_t \\mid S_t)}{b(A_t \\mid S_t)}" },
      { name: "TD Error", latex: "\\delta_t = R_{t+1} + \\gamma \\hat{v}(S_{t+1},\\mathbf{w}) - \\hat{v}(S_t,\\mathbf{w})" },
      { name: "The Representable Answer", latex: "v_\\pi(s) = 0 \\ \\ \\forall s, \\quad \\text{attained at } \\mathbf{w} = \\mathbf{0}" }
    ],
    algorithms: ["Off-Policy Semi-Gradient TD(0)", "Tabular TD(0)", "On-Policy TD(0)"],
    vizDescription: "Baird's seven-state counterexample with a switch for each leg of the triad, plotting every weight on a log axis as it diverges — or does not",
    keyInsight: "The answer is zero, the approximator can express it exactly, and the weights leave anyway — until you remove any one of the three ingredients.",
    resources: [
      { title: "Sutton & Barto, Chapter 11", url: "http://incompleteideas.net/book/the-book-2nd.html", type: "book" }
    ]
  },
```

Do not invent a second resource URL. If you want one, verify it resolves first.

- [ ] **Step 2: Register the lab**

In `src/components/ModuleDetail.tsx`, add the lazy import beside the others:

```tsx
const BairdCounterexample = lazy(() => import('./BairdCounterexample'));
```

Register it as the module's primary lab in `visualizationMap`:

```tsx
  triad: BairdCounterexample,
```

This module has one lab, so it needs no `extraVisualizations` entry.

- [ ] **Step 3: Add the id to the e2e module list**

In `e2e/helpers.ts`, add `'triad'` to `MODULE_IDS` between `'fa'` and `'traces'`, matching curriculum
order.

- [ ] **Step 4: Verify end to end**

Run the dev server. Confirm the roadmap lists ten modules with "The Deadly Triad" between Function
Approximation and Eligibility Traces, `#/module/triad` opens it, the lab mounts and runs, and the
console is clean. The theory tab will have no narrative until Task 3 — that is expected and renders
as it did before narratives existed.

Then run the suites that iterate every module, since this change brings the new one into scope:

```bash
npx playwright test e2e/accessibility.spec.ts --project=desktop
```

Fix any failure at its cause.

- [ ] **Step 5: Commit**

```bash
npm run lint && npm run typecheck && npm test
git add src/data/curriculum.ts src/components/ModuleDetail.tsx e2e/helpers.ts
git commit -m "Add the Deadly Triad module to the curriculum"
```

---

### Task 5: End-to-end tests, docs, and the final gate

**Files:**
- Modify: `e2e/labs.spec.ts`, `README.md`

**Interfaces:**
- Consumes: the registered `triad` module.
- Produces: nothing later tasks depend on.

- [ ] **Step 1: Read the existing lab tests**

Open `e2e/labs.spec.ts`. Note the idiom: `await openLabs(page, id)` returns **void**, and scoping to a
lab is a separate `lab(page, /heading/)` call. Both are already imported at the top of the file.

- [ ] **Step 2: Write the tests**

Add to `e2e/labs.spec.ts`:

```ts
test('the triad lab diverges by default and each toggle stops it', async ({ page }) => {
  await openLabs(page, 'triad');
  const baird = lab(page, /Interactive Lab: The Deadly Triad/);
  const chart = baird.getByRole('img');

  // Read the maximum weight the run reached out of the live label, which the lab also shows on screen.
  const peak = async () => {
    const label = (await chart.getAttribute('aria-label')) ?? '';
    const match = label.match(/maximum absolute weight ([\d.]+e[+-]?\d+|[\d.]+)/i);
    expect(match, `no peak in label: ${label}`).not.toBeNull();
    const parsed = Number(match![1]);
    expect(Number.isFinite(parsed), `unparseable peak: ${match![1]}`).toBe(true);
    return parsed;
  };

  await baird.getByRole('button', { name: /Run/ }).click();
  await expect(chart).toHaveAttribute('aria-label', /maximum absolute weight/i, { timeout: 30_000 });
  const diverged = await peak();
  expect(diverged, 'default configuration should diverge').toBeGreaterThan(1e4);

  // Removing any one ingredient must bring it back to single digits.
  await baird.getByRole('button', { name: /Tabular/ }).click();
  await baird.getByRole('button', { name: /Run/ }).click();
  await expect.poll(peak, { timeout: 30_000 }).toBeLessThan(100);
});

test('the triad lab exposes each leg as a pressed toggle', async ({ page }) => {
  await openLabs(page, 'triad');
  const baird = lab(page, /Interactive Lab: The Deadly Triad/);

  for (const name of [/Features/, /Bootstrapping/, /Behaviour/]) {
    const group = baird.getByRole('group', { name });
    await expect(group, `no group matching ${name}`).toBeVisible();
    const pressed = group.getByRole('button').filter({ has: page.locator('[aria-pressed="true"]') });
    expect(await group.getByRole('button').count()).toBeGreaterThanOrEqual(2);
    void pressed;
  }
});
```

The lab heading, the group names and the `aria-label`'s wording depend on what Task 2 shipped. **Read
the rendered markup and adjust these regexes to match**, keeping the assertions intact. In particular
the second test's `pressed` locator is written loosely on purpose — replace it with a direct
`toHaveAttribute('aria-pressed', 'true')` check on whichever button is active once you know the markup.

- [ ] **Step 3: Run them**

Run: `npx playwright test e2e/labs.spec.ts --project=desktop`
Expected: PASS.

- [ ] **Step 4: Prove they can fail**

Temporarily make `bairdStep` return its input unchanged. Re-run. Expected: the divergence test fails,
because the peak never rises. Restore and confirm green.

- [ ] **Step 5: Update the README**

Remove the Chapter 11 bullet from "Not yet covered" — it is the last chapter gap, so that section now
lists only the Chapter 8 sub-topics. Update the sentence describing the curriculum's chapter span.

**Counts in this file have gone stale three times. Count, do not adjust.** Run `npm test` for the unit
total, and count `visualizationMap` plus `extraVisualizations` entries in `ModuleDetail.tsx` for the
lab-slot figure and the distinct components for the component figure. The module count in the opening
paragraph needs updating too.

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

```bash
npm run preview -- --port 4178 --strictPort
```

Open `#/module/triad`, confirm the lab mounts, the narrative renders with its formulas as maths, and
the console is clean.

- [ ] **Step 8: Commit**

```bash
git add e2e/labs.spec.ts README.md
git commit -m "Cover the triad module end to end and document it"
```

---

## Not yet covered

Chapter 11's second half — gradient-TD (TDC, GTD2) and emphatic TD — is out of scope per the design
doc. Chapter 8's remaining sections — prioritised sweeping, expected versus sample updates, trajectory
sampling and decision-time planning — are separate work.

## Self-review

**Spec coverage.** Environment, features and the divergence anchor → Task 1. The three toggles → Task 1
(as config) and Task 2 (as UI). The not-inert check → Task 1 Step 1. The lab, including the log axis
and the `gamma = 0` caveat → Task 2. Narrative → Task 3. Curriculum position, registration and
`MODULE_IDS` → Task 4. E2E, README and the gate → Task 5. The spec's three risks map to Task 1 Step 6
(reproduce the numbers), Task 2 item 1 (log axis legibility) and Task 3 section 4 (the caveat).

**A deliberate departure from task order.** The spec lists files in the order narrative-then-curriculum,
but Task 4 (curriculum) must precede Task 3 (narrative), because `theory.test.ts` asserts every
registered chapter keys to a real module id. The previous module's plan got this wrong and an
implementer had to pull the curriculum entry forward mid-task. Both tasks carry a note saying so, and
they are numbered in the order the *spec* lists them rather than renumbered, because an executor
working through them in sequence will hit Task 3's note first and can simply run Task 4 ahead of it.
An executor dispatching tasks independently should dispatch 4 before 3.

**Placeholder scan.** No "TBD" or "handle edge cases". Every code step carries real code. Tasks 2 and 3
specify content, constraints and exact values rather than finished text — the precedent set and
recorded in the two previous module plans — and both name every value, formula and citation to use.
Task 5 Step 5 deliberately does not prescribe README wording, because its counts must be counted.

**Type consistency.** `TriadConfig`, `BairdState`, `BairdDraws`, `FeatureMode` are each defined once in
Task 1 and referenced unchanged. `bairdStep(state, config, draws)` and `runBaird(config, steps, seed)`
keep one signature throughout. The registry key, the curriculum `id`, the `MODULE_IDS` entry and both
`lab.moduleId` values in Task 3 are all `triad`.

**One risk carried into execution.** **Task 5's selectors are guesses.** The lab heading, the three
group names and the `aria-label` wording all depend on what Task 2 actually ships, and Task 5 says so
and tells the implementer to read the markup. The second test's `pressed` locator in particular is
written loosely and flagged for replacement. Previous plans in this repo shipped four e2e selector
defects, two of which surfaced only by running the tests, so treat these as drafts rather than as
verified.

The second risk I had noted here — a `lab`-pointer collision in `fa.ts` — was checked rather than left
open. The collision is real (`fa.ts:47`), so Task 3 Step 3 now names the resolution outright instead
of asking the implementer to choose.

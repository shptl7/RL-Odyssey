# Chapter 12 Module (Eligibility Traces) Design

**Date:** 2026-08-04
**Status:** approved for planning

## Problem

Eligibility traces have a lab but no module. `src/components/EligibilityTraces.tsx` is registered
as an extra visualisation under `td`, and the README lists Chapter 12 as a gap.

The lab also breaks this project's central architectural rule. Every algorithm on the site lives in
`src/rl/` as a pure module with unit tests; this one keeps its algorithm inline in a React
component. It is the only algorithm here whose behaviour nothing pins. Reading it while designing
this module already turned up two defects, described below, which is the expected result of code
that has never been tested.

## Goal

A `traces` module covering Chapter 12, with the prediction lab that already exists plus a control
lab, and — the substance of the work — its algorithms extracted into a tested pure module.

## Curriculum position

Between `fa` (Ch. 9–10) and `pg` (Ch. 13). The site labels modules "Ch. N", so ordering by chapter
number keeps that labelling coherent, and Chapter 11 will later sit between `fa` and `traces`.

There is a real tension here: pedagogically, traces follow directly from `td`'s closing section on
the n-step spectrum, and a reader may want them immediately after Chapter 6–7. The resolution is a
forward link from that section rather than breaking the numbering.

## What the environment actually is

Established by reading the component, not assumed:

- Six states, S0 through S5, with S5 terminal.
- The only transition is `s -> s + 1`. Fully deterministic; no randomness anywhere.
- Reward is `-0.1` on every transition except the one entering S5, which pays `10`.
- `GAMMA = 0.95`.
- On reaching the terminal state the next step resets position, traces and history. Values persist
  across episodes, which is correct.

Because the chain is deterministic, its true value function is exactly computable. From state `s`
there are `5 - s` transitions remaining, the last of which pays `10` and the rest `-0.1`.

`trueValues()` computes it by backward recurrence from the terminal state, which *is* the definition:

```
v(S5) = 0
v(s)  = r(s -> s+1) + gamma * v(s+1)
```

Deliberately no closed form. A summation with an off-by-one in its bounds is easy to write and hard
to spot, and it would be the reference every other test is checked against — so the reference is the
two-line recurrence instead, with a test asserting it reproduces the one value that can be verified
by hand: `v(S4) = 10`, since S4 is one transition from the goal.

## Two defects the extraction must confront

1. **n-step never flushes at episode end** (`EligibilityTraces.tsx`, the `nstep` branch). When the
   next state is terminal it computes one n-step return and updates `history[0]` only. The remaining
   `n - 1` states in the buffer never receive their final updates, so the states nearest the goal
   are systematically under-updated — exactly where the reward is. Correct n-step TD flushes the
   whole buffer at termination.

2. **The header comment describes a different chain** — `S0 -> S1 -> S2 -> S3 -> S4 (terminal)`,
   where the code has six states with S5 terminal.

Fixing (1) changes the lab's numbers. That is intended: it is a correctness fix, and the plan
requires it to be demonstrated as one — the test that catches it must be written and shown to fail
against the current behaviour before the fix lands.

## Architecture

| File | Responsibility |
| --- | --- |
| `src/rl/traces.ts` (new) | The chain, `trueValues`, and the three prediction methods extracted from the component. Plus SARSA(λ) over the existing `cliff.ts`. Pure: no React, no DOM, imports only from `src/rl/`. |
| `src/rl/traces.test.ts` (new) | The reference behaviours below. |
| `src/components/EligibilityTraces.tsx` (modify) | Render and controls only; all algorithm calls go to `traces.ts`. |
| `src/components/SarsaLambda.tsx` (new) | The control lab. |
| `src/data/theory/traces.ts` (new) | Narrative, registered in `src/data/theory/index.ts`. |
| `src/data/curriculum.ts` (modify) | Insert the `traces` module between `fa` and `pg`. |
| `src/components/ModuleDetail.tsx` (modify) | Register the module and its two labs; remove `EligibilityTraces` from `td`'s extras. |
| `e2e/helpers.ts` (modify) | Add `'traces'` to `MODULE_IDS`. |
| `e2e/labs.spec.ts` (modify) | Behavioural tests for both labs. |
| `README.md` (modify) | Drop Chapter 12 from the gap list; correct any count, by counting. |

Prediction state stays a plain value object stepped by a pure function, matching `dynaStep`'s shape:
the component holds it in `useState` and calls the pure stepper. SARSA(λ) needs ε-greedy action
selection, so it follows the established rule — **randomness enters as a `draws` argument**, never
generated inside a state updater.

## The two labs

**Lab 1 — the six-state chain**, as it exists today: TD(0) against TD(λ) against n-step, a λ slider,
and the canvas showing trace heights. Behaviour changes only where defect (1) is fixed. Controls,
labels and layout are untouched.

**Lab 2 — SARSA(λ) on Cliff Walking**, reusing `cliff.ts` rather than a new environment. Two reasons:
the learner already met Cliff Walking in `td`'s narrative, and its optimal return of −13 is already
a pinned constant, so the lab inherits ground truth. It sweeps λ and shows that credit reaches the
start faster with longer traces, against the one-step SARSA baseline.

## Testing

`src/rl/traces.test.ts`, strongest first:

- **λ = 0 is bit-identical to TD(0).** Not approximate. At λ = 0 the accumulating trace is exactly 1
  at the current state and 0 elsewhere, so the two code paths must produce identical value arrays
  step for step. This is the anchor: if extraction altered anything, it fails.
- **Every method converges to `trueValues()`.** TD(0), TD(λ) at several λ, and n-step at several n
  must all approach the same analytically-known values on this chain. Asserted to a tolerance, with
  the tolerance justified by measurement rather than chosen to pass.
- **`trueValues()` satisfies the Bellman recurrence** `v(s) = r + gamma * v(s+1)`, `v(S5) = 0`.
- **Traces decay by exactly γλ** per step, checked on the array directly.
- **n-step flushes at episode end** — the regression test for defect (1), written to fail first.
- **SARSA(λ) at λ = 0 matches one-step SARSA** for the same seed: the control-side equivalence.
- **SARSA(λ) learns Cliff Walking**, checked against `OPTIMAL_RETURN` from `tabular.ts`.
- **Purity**: stepping never mutates the state passed in; results are reproducible from a seed;
  `Math.random()` is unreachable from the steppers.

Theory content is covered by the existing `src/data/theory/theory.test.ts` invariants, which apply
automatically once the chapter is registered — including the source-level check that no body literal
contains a backslash.

E2E adds behavioural tests for both labs in `e2e/labs.spec.ts`. The accessibility sweep and the
narrative-rendering test both iterate `MODULE_IDS`, so they cover the new module as soon as its id
is added.

## Extraction risk

Moving 408 lines of inline logic can change behaviour silently. Three mitigations:

1. The λ = 0 ≡ TD(0) identity test is written and passing **before** the component is touched, so it
   guards the extraction rather than describing its result.
2. Lab 1 is driven in a browser before and after, comparing the value and trace readouts from the
   same sequence of steps.
3. The n-step fix is landed as its own commit, separate from the extraction, so the diff that changes
   numbers is distinguishable from the diff that should not.

## Out of scope

Replacing and dutch traces, and true online TD(λ). The chapter's headline results — the
forward/backward equivalence and traces doing control — are covered without them, and true online
TD(λ) is a substantial derivation whose payoff at this level is mostly theoretical. Chapter 11 and
the remaining Chapter 8 sections are separate specs.

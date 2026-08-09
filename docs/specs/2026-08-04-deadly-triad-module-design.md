# Chapter 11 Module (The Deadly Triad) Design

**Date:** 2026-08-04
**Status:** approved for planning

## Problem

Chapter 11 is the curriculum's last remaining chapter gap, and the site currently makes a claim it
never demonstrates. The Chapter 9–10 narrative says:

> Three ingredients together are dangerous: function approximation, bootstrapping, and training on
> data from a different policy than the one you are evaluating. Any two are safe. All three, and the
> weights can grow without bound.

Nothing on the site shows this. `src/rl/approx.ts` cannot: it is supervised regression onto a fixed
target function, with no MDP, no bootstrapping and no off-policy data, so the divergence it *does*
exhibit is a step-size-versus-feature-scaling effect and is deliberately described as such.

## Goal

A `triad` module whose single lab is Baird's counterexample with a switch for each leg of the triad,
so "any two are safe" becomes something the learner turns off and watches stop.

## Why Baird's counterexample

Seven states, eight weights, every reward zero. Two actions: *dashed* jumps to a uniformly chosen one
of states 1–6, *solid* jumps to state 7. The target policy always takes solid; the behaviour policy
takes solid one time in seven. Features overlap deliberately, so states share weights.

What makes it the right example is not that it diverges but *what* diverges. The true value function
is zero everywhere, and it is exactly representable — `w = 0` gives it. The approximator is not the
bottleneck and the answer is not out of reach. The weights leave anyway.

## Measured before this spec was written

All figures below come from a throwaway implementation run before writing any of this, not from
recall. 5000 steps, α = 0.01, γ = 0.99, initial `w = [1,1,1,1,1,1,10,1]`, seeds 1–5:

| mode | max abs weight | note |
| --- | --- | --- |
| all three ingredients | 3.0e6 – 5.9e6 | diverges on every seed |
| tabular features | ~9.3 | bounded |
| on-policy behaviour | 7.76 | bounded |
| `gamma = 0` | 6.77 | bounded, and v drives to 0 |

The implementation plan must reproduce these before any prose cites a number. They are the anchors,
not decoration: this project has shipped a false attribution and a backwards divergence claim before,
both caught only by measuring.

## The three toggles

Each removes one leg. The lab's claim is that removing any single one is enough.

- **Function approximation → tabular.** Replace the overlapping features with one-hot, so each state
  owns a weight and nothing is shared.
- **Off-policy → on-policy.** Set the behaviour policy equal to the target policy.
- **Bootstrapping → `gamma = 0`.**

### Why `gamma = 0` and not a Monte Carlo return

This is the one design decision worth recording, because the obvious answer is wrong.

Baird's is a *continuing* task with no terminal state, so there is no episode to take a return over.
The natural substitute — an n-step return with n large enough that the bootstrapped tail vanishes —
is a **fake control**. Off-policy importance sampling multiplies one ratio per step, and the ratio is
zero for every dashed action, so an n-step update survives only when the behaviour policy picks solid
n times in a row. Measured: at n = 10 that has probability `(1/7)^10`, about `3.5e-9`. The weights
would stay bounded because essentially no update ever fires, and a learner toggling it would be shown
a result produced by inaction.

`gamma = 0` removes bootstrapping exactly and without that artefact. The target becomes the reward
alone, which does not depend on the weights at all — the precise property the triad needs. Measured,
it fires **707 updates in 5000 steps**, the same roughly-one-in-seven rate as the diverging
configuration, so it is bounded because the target stopped depending on the estimate rather than
because nothing happened. It also converges to the right answer: v(s0) and v(s6) both go to 0.

The honest caveat, which the narrative must state: `gamma = 0` makes the agent myopic, so it is a
different problem in general. On *this* problem it is a fair control, because every reward is zero and
so the correct value function is zero either way.

## Architecture

| File | Responsibility |
| --- | --- |
| `src/rl/baird.ts` (new) | The MDP, both feature layouts, the semi-gradient off-policy TD update, and a `bairdStep` in the same value-object shape as `chainStep` and `dynaStep`. Pure. |
| `src/rl/baird.test.ts` (new) | The anchors below. |
| `src/components/BairdCounterexample.tsx` (new) | The lab: eight weight trajectories on a log axis, plus the three toggles. |
| `src/data/theory/triad.ts` (new) | Narrative, registered in `src/data/theory/index.ts`. |
| `src/data/theory/fa.ts` (modify) | Forward link from its deadly-triad section to the new module. |
| `src/data/curriculum.ts` (modify) | Insert `triad` between `fa` and `traces`. |
| `src/components/ModuleDetail.tsx`, `e2e/helpers.ts`, `e2e/labs.spec.ts`, `README.md` (modify) | Registration, `MODULE_IDS`, behavioural tests, and removing the last chapter gap. |

Module id is `triad`, placed between `fa` (Ch. 9–10) and `traces` (Ch. 12) so the "Ch. N" ordering
holds.

**Randomness follows the project rule**: the chain is stochastic, so draws enter `bairdStep` as an
argument and are generated by the caller. `Math.random()` must never be reachable from a React state
updater.

## Testing

`src/rl/baird.test.ts`, strongest first:

- **The weights diverge with all three ingredients present** — max abs weight above a bound justified
  by the measurements above, on several seeds.
- **Each toggle individually bounds them** — three separate tests, one per leg. This trio *is* the
  chapter's claim, executable.
- **The `gamma = 0` control is not inert** — it must perform a comparable number of updates to the
  diverging run, so it cannot pass by doing nothing. This test exists because the rejected n-step
  design would have failed it, and without it a future change back to n-step would look fine.
- **The true value function is zero and representable** — `w = 0` yields zero for all seven states.
- **The importance ratio is 7 on solid and 0 on dashed**, under the stated policies.
- **Purity** — `bairdStep` does not mutate the state passed to it, is idempotent given identical
  arguments, and reaches no `Math.random()`.

Theory content is covered by the existing invariants in `src/data/theory/theory.test.ts` once the
chapter is registered, including the source-level check that no body literal contains a backslash.

E2E adds behavioural tests for the lab. The accessibility sweep and the narrative-rendering test both
iterate `MODULE_IDS` and cover the module as soon as its id is added.

## Risks

- **Numbers cited from recall.** Mitigated by the measurements above and by tests that pin them, but
  the plan must still require reproducing them rather than transcribing this table.
- **A log-scale chart of eight diverging weights can read as noise.** The lab should make the
  divergence legible — the y-axis spanning ten orders of magnitude is the point, and the toggled runs
  need to be visibly flat by comparison.
- **The `gamma = 0` control invites the objection that it changes the problem.** Answered in the
  narrative rather than hidden: on this problem the correct answer is unchanged.

## Out of scope

The chapter's second half — gradient-TD methods (TDC, GTD2) and emphatic TD — is not included. Those
are the fixes; this module is the problem. "Converges slowly" is also far less legible than
"explodes", and implementing gradient-TD correctly is a substantially larger piece of work that
deserves its own spec if it is ever wanted.

Chapter 8's remaining sections — prioritised sweeping, expected versus sample updates, trajectory
sampling and decision-time planning — remain a separate piece of work.

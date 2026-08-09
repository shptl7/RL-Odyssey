# Prioritised Sweeping Design (Chapter 8.4)

**Date:** 2026-08-04
**Status:** approved for planning

## Where this sits

The user's goal is all four uncovered Chapter 8 sub-topics — prioritised sweeping (8.4), expected
versus sample updates (8.5), trajectory sampling (8.6), and decision-time planning / MCTS
(8.8–8.11) — landing in the existing `planning` module. That destination is fixed. The path is four
sequential specs, because four environments, four agents and four labs exceed what one plan can
hold, and MCTS alone is larger than the Chapter 11 module.

**This spec is the first: prioritised sweeping.** The remaining three each get their own.

## Placement

A third lab under the existing `planning` module, plus narrative sections in
`src/data/theory/planning.ts`. **No new module.** Prioritised sweeping is a section within Chapter 8
and the `planning` module is already labelled "Ch. 8"; a separate module would put two Ch. 8 cards on
a roadmap whose ordering assumes one module per chapter. So there is no curriculum entry, no
`MODULE_IDS` change, and no new module id.

## The idea

Dyna-Q's planning samples remembered transitions **uniformly**. Early on, almost every sampled pair
has a settled value and its backup changes nothing — effort is spread evenly over a problem where
almost all the information sits near the goal.

Prioritised sweeping spends backups where values are actually moving. It keeps a queue of
state-action pairs ordered by the magnitude of their TD error, and works the queue instead of
sampling at random. When a pair's value changes, the pairs *leading into* that state have just become
wrong, so they are queued too. Information propagates backward from the goal along the paths that
reach it, rather than diffusing.

## Measured before this spec was written

Both agents on the Chapter 8 maze, α = 0.5, γ = 0.95, ε = 0.1, θ = 0.0001, seeds 1–5, counting
**backups until the greedy policy first reaches the goal in the optimal 14 steps**:

| planning steps | Dyna-Q mean backups | Prioritised sweeping mean | ratio |
| --- | --- | --- | --- |
| n = 5 | 27,246 | 1,141 | 23.9× |
| n = 10 | 22,339 | 1,382 | 16.2× |

Per-seed, which matters more than the means:

- Dyna-Q, n = 5: 6,606 / 6,306 / 13,206 / 38,706 / 71,406
- Prioritised sweeping, n = 5: 1,235 / 1,140 / 1,195 / 880 / 1,255

**The variance that is the result is backup-count variance among runs that converge, not
convergence reliability itself.** Dyna-Q spans an order of magnitude across seeds, and at n = 10
one seed never reached the optimal policy inside a 20,000-step budget — that non-convergence is
included in its mean, which therefore *understates* the backup-count gap. Prioritised sweeping
stays inside 880–1,510 on every seed shown here. This is the book's own claim: Figure 8.7 is about
updates-to-solution, not about which method converges more often. The lab should teach that
backup-count collapse, not just "it is faster".

Convergence reliability is a different property, and this spec does not claim prioritised sweeping
has more of it — see "Correction: convergence reliability is not what was measured" below.

The plan must reproduce these rather than transcribe them, and must handle non-convergence
explicitly rather than letting a sentinel leak into an average.

## Correction: convergence reliability is not what was measured

An earlier version of this section said "uniform sampling makes convergence speed a matter of
luck; prioritising makes it reliable." That sentence was wrong and has been removed from the text
above. Recording the error here so a reader of this spec cannot re-derive it.

**What happened:** the single n = 10 seed above that failed to converge in 20,000 steps was Dyna-Q's,
not prioritised sweeping's. From that one seed, this spec extrapolated a general claim that
prioritised sweeping converges more *reliably* than uniform sampling. That claim was never
measured — it was an inference from a sample size of one, on the wrong side of the very
distinction ("the variance is the result, not the ratio") the spec was otherwise careful about.

**What measuring it properly showed:** during implementation, convergence rate was measured
directly — seeds 1–20 and seeds 1000–1019, at planning-step settings n = 5 and n = 10, each run
against a 20,000-step budget. The result is not merely "unsupported," it is **reversed**: uniform
sampling converges *more* often than prioritised sweeping on this maze at these parameters —
18/20 against 14/20 at n = 5. (One proposed explanation, unverified: prioritised sweeping's faster
Q-differentiation trades away tie-breaking exploration that a slower learner gets for free under
epsilon-greedy. Plausible, not confirmed.)

**The corrected claim, which is what this spec and its tests assert:** prioritised sweeping needs
far fewer backups, with far less spread, **among runs that converge**. It does not converge more
often than uniform sampling, and on this maze at these parameters it converges somewhat less often.
Non-convergence must be reported and excluded from means; the tests must not assert a convergence
rate in either direction, since none was measured with the confidence a spec should require before
stating it.

## Architecture

| File | Responsibility |
| --- | --- |
| `src/rl/sweeping.ts` (new) | Priority queue, predecessor index, `sweepingStep`, and a batch runner counting backups. Pure. |
| `src/rl/sweeping.test.ts` (new) | The anchors below. |
| `src/components/PrioritisedSweeping.tsx` (new) | The lab. |
| `src/data/theory/planning.ts` (modify) | Two new narrative sections. |
| `src/components/ModuleDetail.tsx` (modify) | Register the lab as a third `planning` extra. |
| `e2e/labs.spec.ts`, `README.md` (modify) | Behavioural test; drop 8.4 from the gap list. |

**Reuses, does not duplicate:** `maze.ts` supplies the environment (`DYNA_MAZE`, `stepMaze`,
`shortestPathLength`), and `dyna.ts` supplies `ModelEntry` and `stateActionKey` for the learned
model. The two things genuinely new are the priority queue and the predecessor index — `dyna.ts` has
neither and neither can be borrowed.

**The predecessor index** maps each state to the set of state-action pairs observed to lead into it.
It is built from real experience alongside the model, never from privileged knowledge of the maze.

**Randomness** follows the project rule: draws enter `sweepingStep` as an argument, generated by the
caller. `Math.random()` must never be reachable from a React state updater.

## The lab

Runs both agents on the same maze and charts **backups** — not episodes, not wall time — against
policy quality, because backup efficiency is the claim. Alongside the curves it shows the per-seed
spread, since the collapse in variance is the headline.

It also visualises the queue: which cells currently hold queued pairs, so a learner watches priority
concentrate at the goal on the first success and then sweep backward along the path. That is the
mechanism made visible, and it is what a static chart cannot convey.

Uses `useDeferredCompute` for the batch comparison, matching the three labs that already do.

## Testing

`src/rl/sweeping.test.ts`, strongest first:

- **Prioritised sweeping reaches the optimal policy in far fewer backups than Dyna-Q**, on several
  seeds, with a bound justified by the measurements above rather than chosen to pass.
- **Its per-seed spread is much tighter than Dyna-Q's** — the variance claim, asserted directly.
- **Non-convergence is reported, not averaged.** A run that fails to reach the optimum inside its
  budget must be distinguishable in the result, so it cannot silently drag a mean.
- **Only pairs whose TD error exceeds θ are queued**, and a queued pair's priority is the magnitude
  of that error.
- **Predecessors are queued when a state's value moves**, and the index is built from observed
  transitions alone.
- **Purity**: `sweepingStep` never mutates the state passed to it, is idempotent given identical
  arguments, and reaches no `Math.random()`.

Theory content is covered by the existing invariants in `src/data/theory/theory.test.ts`, including
the source-level backslash check and the rule that every digit in prose is cited.

## Risks

- **The comparison must be honest about what varies.** Both agents need the same environment, seeds,
  α, γ and ε, differing only in how planning backups are chosen. A plan that lets any other parameter
  differ produces a flattering result rather than a true one.
- **Counting backups is the whole measurement.** If Dyna-Q and prioritised sweeping count backups
  differently — for instance if one counts the real-experience update and the other does not — the
  ratio is meaningless. The plan must define the count once and apply it to both.
- **A priority queue is easy to get subtly wrong.** Re-queuing a pair already present should raise its
  priority rather than insert a duplicate; the tests must pin that.
- **Convergence reliability is not the claim, and must not be asserted as one.** See "Correction:
  convergence reliability is not what was measured" above — measured properly, uniform sampling
  converges *more* often than prioritised sweeping on this maze (18/20 against 14/20 at n = 5). The
  plan and its tests must assert only backup-count and spread among converged runs, must report
  non-convergence rather than average over it, and must not add a convergence-rate assertion in
  either direction without a measurement backing it.

## Out of scope

The other three Chapter 8 sub-topics, each of which gets its own spec: expected versus sample
updates (8.5), trajectory sampling (8.6), and decision-time planning / MCTS (8.8–8.11).

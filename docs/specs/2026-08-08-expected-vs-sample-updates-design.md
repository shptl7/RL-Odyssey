# Expected vs Sample Updates (Chapter 8.5)

**Date:** 2026-08-08
**Status:** approved
**Branch:** `main`

## What the chapter says

An expected update sweeps every successor of a state–action pair, weighted by probability, and
produces the exact value under the current estimates. A sample update takes one sampled successor
and moves partway toward it. With a branching factor of `b`, one expected update costs about `b`
times as much computation as one sample update.

The question is which is the better use of a fixed compute budget, and the answer is not the one a
reader expects: for `b` at all large, sample updates reduce error faster per unit of computation.
Sutton & Barto's figure 8.7 is the picture of it.

## The result to reproduce

For a pair whose `b` successors have true values drawn i.i.d. from a standard normal, and whose
estimates all begin at those successors' values, the RMS error in the pair's value after `t` sample
updates falls as

```
error(t) = sqrt( (b - 1) / (b * t) )
```

Two things follow, and both belong on the figure:

- At `t = b` — one expected update's worth of computation — the sample-update error is already down
  to `sqrt((b-1)/b²) ≈ 1/sqrt(b)`, not zero but small, and it got there without ever enumerating the
  successors.
- The expected update's error is exactly zero, but it is zero only at `t = b` and undefined before:
  there is no partial expected update. On the figure it is a step, not a curve.

## What gets built

`src/rl/updates.ts`, pure:

- `analyticSampleError(b, t)` — the closed form above.
- `sampleUpdateCurve(b, maxT, trials, seed)` — the same quantity **simulated**: draw `b` successor
  values, take their mean as the truth, then sample with replacement and track the running mean's
  error, averaged in quadrature over `trials`.

Both, because the point of the module is that the formula is not asserted. The test compares the
simulation against the closed form and fails if they part company.

## Decisions

- **Simulated as well as analytic.** A lab that plots a formula teaches the formula. A lab that
  plots a simulation and shows it landing on the formula teaches why the formula is true.
- **Errors combined in quadrature**, not by averaging absolute error: this is an RMS error, and the
  mean of `|x|` is a different and smaller number that would not match the closed form.
- **`b` from 2 to 200**, the range the book's figure uses. Below 2 there is no branching to speak of
  and above a few hundred the curve is indistinguishable from the next one.
- **No environment.** This chapter is about the arithmetic of updates, not about a maze. Building a
  gridworld for it would put a distracting amount of machinery around a two-line result.

## What must not be claimed

That sample updates are better. They are better *per unit of computation, at large `b`, before the
estimates of the successors have themselves converged* — the chapter is careful about this and the
lab's caption has to be too. An expected update is exact; a sample update never is.

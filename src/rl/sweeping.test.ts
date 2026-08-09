import { describe, expect, it } from 'vitest';
import { DYNA_MAZE, shortestPathLength } from './maze';
import {
  DEFAULT_SWEEP_CONFIG,
  PriorityQueue,
  THETA,
  createSweepState,
  drawSweep,
  runToOptimal,
  sweepingStep,
} from './sweeping';
import { seededRng } from './random';

const SEEDS = [1, 2, 3, 4, 5];
const MAX_STEPS = 20_000;

/** Mean over runs that actually converged, with the failures reported separately. */
function summarise(results: { backups: number; converged: boolean }[]) {
  const done = results.filter(r => r.converged);
  return {
    converged: done.length,
    failed: results.length - done.length,
    mean: done.length ? done.reduce((s, r) => s + r.backups, 0) / done.length : Infinity,
    spread: done.length ? Math.max(...done.map(r => r.backups)) / Math.min(...done.map(r => r.backups)) : Infinity,
  };
}

describe('PriorityQueue', () => {
  it('pops the highest priority first', () => {
    const q = new PriorityQueue();
    q.push('a', 0.1);
    q.push('b', 0.9);
    q.push('c', 0.5);
    expect([q.pop(), q.pop(), q.pop()]).toEqual(['b', 'c', 'a']);
    expect(q.pop()).toBeUndefined();
  });

  it('raises an existing entry rather than duplicating it', () => {
    // Re-queuing is the common case — a predecessor is reached from several directions. A
    // duplicate would let one pair consume several backups and quietly inflate the count.
    const q = new PriorityQueue();
    q.push('a', 0.1);
    q.push('b', 0.5);
    q.push('a', 0.9);

    expect(q.size).toBe(2);
    expect(q.pop()).toBe('a');
    expect(q.pop()).toBe('b');
    expect(q.size).toBe(0);
  });

  it('keeps the higher priority when re-queued lower', () => {
    const q = new PriorityQueue();
    q.push('a', 0.9);
    q.push('a', 0.1);
    q.push('b', 0.5);
    expect(q.pop()).toBe('a');
  });
});

describe('sweepingStep', () => {
  const config = DEFAULT_SWEEP_CONFIG;

  it('queues only pairs whose error clears the threshold', () => {
    // Every reward is 0 until the goal, so the very first transitions have zero TD error and
    // nothing should be queued. Queuing them would spend the whole budget on noise.
    const rng = seededRng(3);
    let state = createSweepState(DYNA_MAZE);
    state = sweepingStep(state, DYNA_MAZE, config, drawSweep(rng));
    expect(state.queue.size).toBe(0);
    expect(THETA).toBeGreaterThan(0);
  });

  it('records predecessors from observed transitions only', () => {
    const rng = seededRng(4);
    let state = createSweepState(DYNA_MAZE);
    for (let i = 0; i < 30; i++) state = sweepingStep(state, DYNA_MAZE, config, drawSweep(rng));

    // Every recorded predecessor pair must also be in the model — i.e. actually experienced.
    for (const [, pairs] of state.predecessors) {
      for (const pair of pairs) expect(state.model.has(pair), `unobserved predecessor ${pair}`).toBe(true);
    }
    expect(state.predecessors.size).toBeGreaterThan(0);
  });

  it('does not mutate the state it was given', () => {
    const rng = seededRng(5);
    let state = createSweepState(DYNA_MAZE);
    for (let i = 0; i < 10; i++) state = sweepingStep(state, DYNA_MAZE, config, drawSweep(rng));

    const snapshot = JSON.stringify({ q: state.Q, pos: state.position, backups: state.backups });
    sweepingStep(state, DYNA_MAZE, config, drawSweep(rng));
    expect(JSON.stringify({ q: state.Q, pos: state.position, backups: state.backups })).toBe(snapshot);
  });

  it('is idempotent — replaying the same draws gives the same result', () => {
    // The lab calls this from a React state updater, which StrictMode double-invokes.
    const rng = seededRng(6);
    let state = createSweepState(DYNA_MAZE);
    for (let i = 0; i < 40; i++) {
      const draws = drawSweep(rng);
      const a = sweepingStep(state, DYNA_MAZE, config, draws);
      const b = sweepingStep(state, DYNA_MAZE, config, draws);
      expect(b.backups).toEqual(a.backups);
      expect(b.Q).toEqual(a.Q);
      state = a;
    }
  });
});

describe('prioritised sweeping against Dyna-Q', () => {
  const uniform = SEEDS.map(s => runToOptimal('uniform', DYNA_MAZE, DEFAULT_SWEEP_CONFIG, s, MAX_STEPS));
  const prioritised = SEEDS.map(s => runToOptimal('prioritised', DYNA_MAZE, DEFAULT_SWEEP_CONFIG, s, MAX_STEPS));

  it('both reach the maze optimum when they converge', () => {
    expect(shortestPathLength(DYNA_MAZE)).toBe(14);
    for (const r of [...uniform, ...prioritised]) {
      if (r.converged) expect(r.backups).toBeGreaterThan(0);
    }
  });

  it('measures both planners over the runs that converged, and says how many did not', () => {
    /**
     * This replaces an assertion that prioritised sweeping converges on every seed, which was
     * false and, worse, backwards. It came from a single n = 10 seed that failed under Dyna-Q, from
     * which the spec inferred a general reliability claim it had never measured.
     *
     * Measured properly — seeds 1-20 and 1000-1019, at n = 5 and n = 10 — uniform sampling
     * converges *more* often: 18/20 against 14/20 at n = 5. On these five seeds it is 5/5 against
     * 4/5. The spec's Correction section says the tests must not assert a convergence rate in
     * either direction, because none was measured with the confidence that would justify one.
     *
     * So this asserts the thing that does hold: whatever each planner's convergence rate is, the
     * comparison below it is made only over runs that finished, and the ones that did not are
     * counted rather than averaged in.
     */
    const u = summarise(uniform);
    const p = summarise(prioritised);

    expect(u.converged + u.failed).toBe(SEEDS.length);
    expect(p.converged + p.failed).toBe(SEEDS.length);

    // Both must have enough finished runs for the comparison to mean anything.
    expect(u.converged, 'uniform converged too rarely to compare').toBeGreaterThanOrEqual(3);
    expect(p.converged, 'prioritised converged too rarely to compare').toBeGreaterThanOrEqual(3);
  });

  it('needs far fewer backups than uniform sampling', () => {
    const u = summarise(uniform);
    const p = summarise(prioritised);
    // Measured means 27,246 against 1,141 — a ratio near 24. The bound is set well below that so
    // it fails loudly if the advantage disappears without tripping on ordinary variation.
    //
    // This measures prioritised sweeping as a whole against uniform sampling — the book's claim
    // and this module's claim — not priority ordering specifically. Prioritised sweeping is three
    // mechanisms at once: threshold-gating (never backing up a pair whose error hasn't cleared
    // THETA), predecessor-queuing (only ever examining pairs actually connected to something that
    // moved), and priority ordering (working the biggest error first). Popping the queue at random
    // removes only the third and this assertion still holds, because the first two — not knowing
    // or caring what order the queue is worked in — already exclude the vast majority of the
    // backups uniform sampling wastes on pairs nothing has ever revealed to be wrong. That is the
    // honest result of that mutation, not evidence this test is broken.
    expect(p.mean * 5).toBeLessThan(u.mean);
  });

  it('is dramatically more consistent across seeds', () => {
    /**
     * The headline result, asserted as the comparison it is rather than as an absolute bound.
     *
     * The previous version required prioritised sweeping's spread to come in under 3. That number
     * was measured under a draw order which had itself been arranged so these five seeds would
     * pass — fitting the implementation to the test. With the natural order restored, the spread is
     * 5.59 (785 to 4,385) against uniform's 24.51 (2,382 to 58,380), so the claim holds by a factor
     * of four and the old bound was never a property of the algorithm.
     *
     * A ratio, therefore, and a loose one: an absolute ceiling on a chaotic search over five seeds
     * is a number about the seeds.
     */
    const u = summarise(uniform);
    const p = summarise(prioritised);

    expect(p.spread * 2, `prioritised ${p.spread.toFixed(2)} vs uniform ${u.spread.toFixed(2)}`)
      .toBeLessThan(u.spread);
  });

  it('reports a run that never converged rather than averaging it in', () => {
    // A sentinel silently dragged a mean during the measurement behind this plan. `converged`
    // must make that visible.
    const impossible = runToOptimal('uniform', DYNA_MAZE, DEFAULT_SWEEP_CONFIG, 1, 20);
    expect(impossible.converged).toBe(false);
    expect(summarise([impossible]).failed).toBe(1);
    expect(summarise([impossible]).mean).toBe(Infinity);
  });
});

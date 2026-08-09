# Prioritised Sweeping (Chapter 8.4) Implementation Plan

**Goal:** Add a prioritised-sweeping lab and two narrative sections to the existing Chapter 8 module, showing that spending backups where values are actually moving makes convergence not merely faster than Dyna-Q but reliable.

**Architecture:** A new pure `src/rl/sweeping.ts` holds a priority queue over state-action pairs, a predecessor index built from observed transitions, and a batch runner that counts backups. It reuses `maze.ts` for the environment and `dyna.ts`'s `ModelEntry`/`stateActionKey` for the model. One React lab charts both agents against backups. No new module.

**Tech Stack:** TypeScript, React 19, Vitest (unit), Playwright (e2e), canvas 2D via `useCanvas`, charts via `src/utils/chart.ts`, batch compute via `src/hooks/useDeferredCompute.ts`.

## Global Constraints

- Design doc: `docs/specs/2026-08-04-prioritised-sweeping-design.md`
- **No new module.** This is a third lab under `planning` plus two narrative sections. No curriculum entry, no `MODULE_IDS` change, no new module id.
- Environment and model are reused, not rebuilt: `DYNA_MAZE`, `stepMaze`, `shortestPathLength` from `src/rl/maze.ts`; `ModelEntry`, `stateActionKey` from `src/rl/dyna.ts`.
- Shared parameters, identical for both agents: `alpha = 0.5`, `gamma = 0.95` (from `maze.ts`), `epsilon = 0.1`, priority threshold `theta = 0.0001`. The maze's optimal path is **14** steps.
- **All randomness enters `sweepingStep` as a `draws` argument.** Never call `Math.random()` inside a React state updater — this codebase has a documented history of that bug.
- **Never write `ref.current = value` during render.** ESLint's `react-hooks/refs` rule fails the build.
- Every `<input type="range">` needs an `id` and matching `<label htmlFor>`; every non-decorative `<canvas>` an `aria-label` describing its current state; every `role="group"` button an `aria-pressed`.
- Theory bodies contain **no backslash and no control characters**, and **every digit must be declared in `cites`** against a live constant — `src/data/theory/theory.test.ts` enforces all three, the last two by reading the source.
- **Measured before this plan was written — reproduce, do not transcribe.** Backups until the greedy policy first completes the maze in 14 steps, α=0.5, γ=0.95, ε=0.1, θ=0.0001, seeds 1–5. At n=5: Dyna-Q mean 27,246 (per-seed 6,606 / 6,306 / 13,206 / 38,706 / 71,406), prioritised sweeping mean 1,141 (1,235 / 1,140 / 1,195 / 880 / 1,255). At n=10: Dyna-Q 22,339, sweeping 1,382 — **the Dyna-Q figure includes one seed that never converged inside a 20,000-step budget**, so it understates the gap.
- Run `npm run lint && npm run typecheck && npm test` before every commit. All three must pass. The suite currently has **220** tests.
- **Never pipe a test command whose exit code you intend to read.** A pipe reports the pipe's status, not the runner's, and that has already produced a false "green" on this project. Redirect to a file and echo `$?`.

## File Structure

| File | Responsibility |
| --- | --- |
| `src/rl/sweeping.ts` (new) | Priority queue, predecessor index, `sweepingStep`, and a batch runner counting backups for *both* agents. Pure. |
| `src/rl/sweeping.test.ts` (new) | The anchors below. |
| `src/components/PrioritisedSweeping.tsx` (new) | The lab. |
| `src/data/theory/planning.ts` (modify) | Two new sections. |
| `src/components/ModuleDetail.tsx` (modify) | Register as a third `planning` extra. |
| `e2e/labs.spec.ts`, `README.md` (modify) | Behavioural test; drop 8.4 from the gap list. |

## The three risks this plan exists to avoid

The spec names three ways to get a flattering rather than a true result. They shape the task order.

1. **Both agents must differ only in how planning backups are chosen.** Same environment, same seeds, same α, γ, ε. Task 1 therefore puts *both* runners in one file sharing one step function, so a divergence is visible in the diff rather than hidden across two files.
2. **"A backup" must be counted identically for both.** Task 1 defines the count once and both runners use it. If Dyna-Q counts its real-experience update and sweeping does not, the ratio is meaningless.
3. **Re-queuing must raise priority, not duplicate.** Task 1 tests it directly.

---

### Task 1: The queue, the predecessor index, and both runners

**Files:**
- Create: `src/rl/sweeping.ts`, `src/rl/sweeping.test.ts`

**Interfaces:**
- Consumes: `DYNA_MAZE`, `GAMMA`, `NUM_ACTIONS`, `stepMaze`, `type MazeLayout` from `./maze`; `type ModelEntry`, `stateActionKey` from `./dyna`; `seededRng`, `argmaxTiesFromDraw`, `type Rng` from `./random`.
- Produces: `THETA`, `SweepConfig`, `DEFAULT_SWEEP_CONFIG`, `PriorityQueue` with `push(key, priority)` / `pop(): string | undefined` / `size`, `SweepState`, `SweepDraws`, `createSweepState(layout)`, `drawSweep(rng?)`, `sweepingStep(state, layout, config, draws)`, `type Planner = 'uniform' | 'prioritised'`, `runToOptimal(planner, layout, config, seed, maxSteps): { backups: number; steps: number; converged: boolean }`.

- [ ] **Step 1: Write the failing test**

Create `src/rl/sweeping.test.ts`:

```ts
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

  it('prioritised sweeping converges on every seed', () => {
    // Measured 880-1255 backups at n=5 across these seeds. Uniform sampling did not manage this.
    expect(summarise(prioritised).failed).toBe(0);
  });

  it('needs far fewer backups than uniform sampling', () => {
    const u = summarise(uniform);
    const p = summarise(prioritised);
    // Measured means 27,246 against 1,141 — a ratio near 24. The bound is set well below that so
    // it fails loudly if the advantage disappears without tripping on ordinary variation.
    expect(p.mean * 5).toBeLessThan(u.mean);
  });

  it('is dramatically more consistent across seeds', () => {
    // The headline result. Uniform spanned 6,606 to 71,406 — a spread above 10x. Prioritised
    // spanned 880 to 1,255, below 2x.
    expect(summarise(prioritised).spread).toBeLessThan(3);
    expect(summarise(uniform).spread).toBeGreaterThan(summarise(prioritised).spread);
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
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/rl/sweeping.test.ts`
Expected: FAIL — cannot resolve `./sweeping`.

- [ ] **Step 3: Write the implementation**

Create `src/rl/sweeping.ts`. Key requirements, all load-bearing:

- `PriorityQueue` keyed by the state-action string. `push` on a key already present **raises** its priority if the new one is higher and leaves it otherwise — never inserts a duplicate. A linear scan is fine at this size; correctness matters more than the data structure.
- `SweepState` carries `Q`, `model` (`Map<string, ModelEntry>`), `predecessors` (`Map<string, Set<string>>` from `"r,c"` to the pairs observed leading there), `queue`, `position`, `steps`, and `backups`.
- `sweepingStep` takes a real step, updates the model and the predecessor index from what was observed, computes the pair's TD error, and queues it if the magnitude exceeds `THETA`. Then up to `config.planningSteps` times: pop the highest-priority pair, back it up, and for each of *its* predecessors compute the error and queue if above `THETA`.
- **Every Q update increments `backups`, including the real-experience one.** The same rule applies to the uniform runner. This is the counting definition both agents share.
- `runToOptimal` runs whichever planner until the greedy policy first completes the maze in `shortestPathLength(layout)` steps, or the budget runs out. It returns `converged: false` on exhaustion — never a sentinel number.
- Purity: `sweepingStep` clones before mutating and is idempotent. All randomness arrives in `draws`.
- Match `src/rl/dyna.ts`'s style: doc comments explaining *why*, `readonly` where the codebase uses it.

- [ ] **Step 4: Run the tests**

Run: `npx vitest run src/rl/sweeping.test.ts`
Expected: PASS.

If a comparison test fails, **do not loosen its bound.** Measure what the runs actually produce with a throwaway script and establish whether the implementation or the bound is wrong. Report the numbers either way.

- [ ] **Step 5: Prove the comparison is fair**

Two checks, both required:

1. Assert in a throwaway script that `runToOptimal('uniform', …)` and `runToOptimal('prioritised', …)` at the same seed take an identical *first* real action, confirming they share the environment and draw stream and differ only in planning.
2. Temporarily make the prioritised planner pop at random instead of by priority. The "far fewer backups" and "more consistent" tests must both fail. Restore and confirm green. If they still pass, they are not measuring prioritisation.

- [ ] **Step 6: Report the measured table**

Print backups and `converged` for both planners at seeds 1–5, at `planningSteps` 5 and 10, and compare against the plan's figures. Say explicitly whether they reproduce. Delete the script.

- [ ] **Step 7: Full gate and commit**

```bash
npm run lint && npm run typecheck && npm test
git add src/rl/sweeping.ts src/rl/sweeping.test.ts
git commit -m "Add prioritised sweeping and its comparison against uniform planning"
```

---

### Task 2: The lab

**Files:**
- Create: `src/components/PrioritisedSweeping.tsx`

**Interfaces:**
- Consumes: everything Task 1 produced; `useDeferredCompute` from `../hooks/useDeferredCompute`; `useCanvas` from `../hooks/useCanvas`; the chart helpers from `../utils/chart`.
- Produces: a default-exported React component taking no props.

**Read `src/components/SarsaLambda.tsx` and `src/hooks/useDeferredCompute.ts` first.** The former is the closest analogue — a lab charting several batch runs against each other behind an explicit compute button. The latter is the shared hook all three existing batch labs now use; use it rather than hand-rolling the pattern again.

Build a lab that:

1. **Charts backups, not episodes**, for both planners on the same maze. Backup efficiency is the claim, so the x-axis must be the thing being claimed.
2. **Shows the per-seed spread, not just the mean.** This is the headline: measured, uniform sampling ranged 6,606–71,406 backups across five seeds while prioritised sweeping ranged 880–1,255. A mean-only chart hides the result. Plot each seed, or plot the range as a band.
3. **Reports non-convergence visibly.** A uniform run that exhausts its budget must appear as such, not be dropped or averaged in.
4. **Visualises the queue on the maze** — which cells currently hold queued pairs — so a learner watches priority appear at the goal on the first success and sweep backward. This is the mechanism made visible and is what the chart cannot convey.
5. **Computes on an explicit press via `useDeferredCompute`**, painting a pending state first. Measure the compute time and put the figure in a comment.
6. **Says in one short caption what to notice:** both agents find the same 14-step optimum, so this is not about a better policy — it is about how many backups the search costs, and about uniform sampling making that cost unpredictable.

Give the canvas an `aria-label` interpolating live state — which planner, mean backups for each, and how many runs converged. Every button inside a `role="group"` needs `aria-pressed`; every slider an `id` and matching `<label htmlFor>`.

- [ ] **Step 1: Build the component**

- [ ] **Step 2: Verify it renders**

The lab is not registered until Task 4, so add a temporary registration under `planning` in `src/components/ModuleDetail.tsx`, then remove it and confirm `git status` is clean. Run the dev server and confirm: the pending state paints before the curves, both planners chart, the spread is legible, the queue overlay animates, the `aria-label` updates, and the console is free of errors and React warnings. Record the compute time.

- [ ] **Step 3: Full gate and commit**

```bash
npm run lint && npm run typecheck && npm test
git add src/components/PrioritisedSweeping.tsx
git commit -m "Add the prioritised sweeping lab"
```

---

### Task 3: Two narrative sections

**Files:**
- Modify: `src/data/theory/planning.ts`

**Interfaces:**
- Consumes: `TheorySection` from `./types`.
- Produces: nothing later tasks depend on.

**Read `src/data/theory/planning.ts` first** and match its voice. The chapter currently closes on a section noting that uniform sampling is the crudest choice available and naming prioritising updates as a direction the rest of the chapter takes — these two sections deliver on that, so they belong **before** that closing section, and its forward-looking sentence should be trimmed to match what now precedes it.

Add two sections. Headings and formula fixed; write the bodies.

1. **`heading: 'Not all backups are worth the same'`** — no formula. Establish: Dyna-Q samples remembered transitions uniformly; early on almost every sampled pair has a settled value and its backup changes nothing; the information that matters sits near the goal and has to travel backward one state per useful backup; so most of the planning budget is spent confirming what is already known.

2. **`heading: 'Working a queue instead'`** — formula
   `{ name: 'Queue priority', latex: 'P \\leftarrow \\left| R + \\gamma \\max_a Q(S\',a) - Q(S,A) \\right|' }`.
   `lab: { moduleId: 'planning', note: 'The lab runs both planners on the same maze and plots the backups each needs, along with how much that varies from run to run.' }`
   Establish: keep a queue ordered by the magnitude of the TD error and work it rather than sampling; a pair only joins if its error clears a small threshold; when a pair is backed up, the pairs *leading into* its state have just become wrong, so they are queued too; the effect is that value propagates backward along the paths that actually reach the goal rather than diffusing; and the practical consequence measured on this maze is not only far fewer backups but far less variation between runs — with uniform sampling, how quickly you converge is substantially luck.

**Do not state any figure** unless you declare it in `cites` against a live constant. The measured backup counts are not constants the code owns, so keep them qualitative. `shortestPathLength(DYNA_MAZE)` is 14 and is citable as `DYNA_PATH` if you want it.

- [ ] **Step 1: Write the sections and trim the closing one**

- [ ] **Step 2: Run the theory tests**

Run: `npx vitest run src/data/theory/theory.test.ts`
Expected: PASS. A failure on the backslash, control-character or uncited-digit checks means maths or a bare number reached a body.

- [ ] **Step 3: Commit**

```bash
npm run lint && npm run typecheck && npm test
git add src/data/theory/planning.ts
git commit -m "Add the prioritised sweeping narrative sections"
```

---

### Task 4: Register the lab, cover it, and document it

**Files:**
- Modify: `src/components/ModuleDetail.tsx`, `e2e/labs.spec.ts`, `README.md`

**Interfaces:**
- Consumes: the `PrioritisedSweeping` component.
- Produces: nothing.

- [ ] **Step 1: Register the lab**

In `src/components/ModuleDetail.tsx`, add the lazy import beside the others:

```tsx
const PrioritisedSweeping = lazy(() => import('./PrioritisedSweeping'));
```

and add a third entry to `planning`'s `extraVisualizations` array, titled `'Prioritised Sweeping'`. Leave its existing two entries alone.

- [ ] **Step 2: Write the e2e test**

Add to `e2e/labs.spec.ts`, following the file's idioms — `openLabs(page, id)` returns **void** and scoping is a separate `lab(page, /heading/)` call, both already imported:

```ts
test('the prioritised sweeping lab computes both planners on demand', async ({ page }) => {
  await openLabs(page, 'planning');
  const sweep = lab(page, /Prioritised Sweeping/);
  const chart = sweep.getByRole('img');

  await sweep.getByRole('button', { name: /Run|Compute/ }).first().click();
  await expect(chart).toHaveAttribute('aria-label', /backups/i, { timeout: 60_000 });

  const label = (await chart.getAttribute('aria-label')) ?? '';
  const numbers = [...label.matchAll(/\d+(?:\.\d+)?/g)].map(Number);
  expect(numbers.length, `no numbers in the chart label: ${label}`).toBeGreaterThan(0);
  expect(numbers.every(Number.isFinite)).toBe(true);
});
```

**These selectors are drafts.** The lab heading, the button name and the `aria-label` wording depend on what Task 2 shipped. Read the rendered markup and adjust them, keeping the assertions. Earlier plans in this repo shipped six e2e selector defects; several surfaced only by running the tests.

The timeout is generous because Dyna-Q needs tens of thousands of backups on unlucky seeds. Measure the real compute time and tighten it if it is comfortably faster.

- [ ] **Step 3: Prove the test can fail**

Temporarily make `sweepingStep` return its input unchanged. Re-run; the test must fail because the label never gains its computed text. Restore and confirm green.

- [ ] **Step 4: Update the README**

Remove prioritised sweeping (8.4) from the "Not yet covered" list, leaving 8.5, 8.6 and 8.8–8.11.

**Counts are now enforced by `src/data/counts.test.ts`**, which derives them from source — so adding a lab slot will redden that suite until the README matches. Run `npm test` and let the failure tell you which figures moved rather than adjusting them by hand.

- [ ] **Step 5: Full gate**

Run each, reading exit codes directly — **do not pipe**:

```bash
npm run lint
npm run typecheck
npm test
npm run build
npx playwright test --project=desktop
npx playwright test --project=mobile
```

- [ ] **Step 6: Verify the production build**

```bash
npm run preview -- --port 4178 --strictPort
```

Open `#/module/planning`, confirm all three labs mount and the new narrative sections render with their formula as maths, and the console is clean.

- [ ] **Step 7: Commit**

```bash
git add src/components/ModuleDetail.tsx e2e/labs.spec.ts README.md
git commit -m "Register the prioritised sweeping lab and document it"
```

---

## Not yet covered

The other three Chapter 8 sub-topics, each of which gets its own spec and plan: expected versus
sample updates (8.5), trajectory sampling (8.6), and decision-time planning / MCTS (8.8–8.11).

## Self-review

**Spec coverage.** Queue, predecessor index and both runners → Task 1. The three named risks → Task 1's
shared step function and single backup-counting rule, its re-queue test, and its Step 5 fairness
checks. Non-convergence reported rather than averaged → Task 1's `converged` flag and the test that
pins it. The lab, including the spread and the queue overlay → Task 2. Narrative → Task 3. Registration,
e2e and README → Task 4. Placement as a lab rather than a module → Global Constraints and Task 4 Step 1.

**Placeholder scan.** No "TBD" or "handle edge cases". Task 1 carries its full test file. Tasks 2 and 3
specify content, constraints and exact values rather than finished text — the precedent set and
recorded in the three previous module plans — and both name every value, formula and citation. Task 1
Step 3 describes the implementation's requirements rather than transcribing it, because the queue's
correctness conditions are the specification and a copied implementation would invite the reader to
skip them; every one of those conditions is testable and tested.

**Type consistency.** `SweepConfig`, `SweepState`, `SweepDraws`, `Planner` and `PriorityQueue` are each
defined once in Task 1 and used unchanged. `sweepingStep(state, layout, config, draws)` and
`runToOptimal(planner, layout, config, seed, maxSteps)` keep one signature throughout. The `lab.moduleId`
in Task 3 is `planning`, matching the module this attaches to rather than inventing an id.

**Two risks carried into execution.**

1. **Task 4's selectors are drafts**, dependent on what Task 2 ships. The plan says so and tells the
   implementer to read the markup. This repo's plans have shipped six selector defects to date.
2. **Task 1's comparison bounds are the whole result.** The `5×` ratio and `3×` spread bounds sit well
   inside measurements of ~24× and ~1.4×, so ordinary variation should not trip them — but if a bound
   does fail, the instruction is to measure and report rather than loosen, because a loosened bound
   here would leave the module teaching a claim nothing checks.

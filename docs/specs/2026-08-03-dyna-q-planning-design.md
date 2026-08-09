# Chapter 8: Planning & Learning (Dyna-Q) — design

Date: 2026-08-03

## Problem

The curriculum covers Sutton & Barto chapters 2–6, 9–10 and 13. Chapter 8 is missing, so
**model-based RL is entirely absent from the site** — there is nothing about models, planning,
or simulated experience. This is the largest gap in what the site teaches.

## Goal

One new module and two labs covering the heart of chapter 8:

1. **Planning buys sample efficiency.** Dyna-Q on the maze of Example 8.1, with a
   planning-steps control, reproducing Figure 8.2.
2. **A wrong model costs you.** The blocking maze (Example 8.2) and shortcut maze
   (Example 8.3), running Dyna-Q against Dyna-Q+ side by side, reproducing Figures 8.4/8.5.

Explicitly **out of scope**: prioritised sweeping (8.4), expected vs sample updates (8.5),
trajectory sampling (8.6), and decision-time planning / MCTS (8.8–8.11). Each is a separate
piece of work; MCTS in particular deserves its own module.

## Architecture

Follows the established split: pure environment and agent in `src/rl/`, React components that
only render and wire controls.

```
src/rl/maze.ts        gridworld maze env + the three named layouts     (new)
src/rl/dyna.ts        Dyna-Q / Dyna-Q+ agent, steppable and batch      (new)
src/rl/maze.test.ts   layout and dynamics tests                        (new)
src/rl/dyna.test.ts   agent behaviour tests                            (new)
src/components/DynaMaze.tsx      live maze + Figure 8.2 chart          (new)
src/components/ModelIsWrong.tsx  Dyna-Q vs Dyna-Q+ on changing mazes   (new)
src/data/curriculum.ts           new module entry, inserted after `td`  (edit)
src/components/ModuleDetail.tsx  register both labs                    (edit)
e2e/labs.spec.ts                 behavioural tests for both labs       (edit)
README.md                        drop Ch. 8 from "Not yet covered"     (edit)
```

### Why not reuse `gridworld.ts`

It looks like the DRY choice and is not. `gridworld.ts` is dynamic-programming-specific: reward
−0.04 per step and +1 on *arrival*, γ=0.9, a terminal goal whose value stays 0, and tests
asserting exact converged values. The Dyna maze needs reward 1 only at the goal, 0 elsewhere,
γ=0.95, and episodic resets. Generalising `gridworld.ts` would destabilise a working, tested
module to save one file.

## Environment (`src/rl/maze.ts`)

A 6×9 gridworld. Four actions (up, right, down, left); walls and edges block movement and still
consume a step. Reward is 1 on entering the goal and 0 on every other transition; reaching the
goal ends the episode. γ = 0.95.

Walls are held as a `Set<string>` keyed `"r,c"` so a layout switch is a cheap swap, and layouts
are plain data:

| layout | start | goal | walls | change |
| --- | --- | --- | --- | --- |
| `dynaMaze` | (2,0) | (0,8) | (1,2) (2,2) (3,2) (4,5) (0,7) (1,7) (2,7) | none |
| `blockingMaze` | (5,3) | (0,8) | row 3, cols 0–7 | → row 3, cols 1–8 at step 1000 |
| `shortcutMaze` | (5,3) | (0,8) | row 3, cols 1–8 | → row 3, cols 1–7 at step 3000 |

Exported surface:

```ts
export interface MazeLayout {
  rows: number; cols: number;
  start: readonly [number, number];
  goal: readonly [number, number];
  walls: ReadonlySet<string>;          // "r,c"
  switchAtStep?: number;               // when the walls change
  wallsAfterSwitch?: ReadonlySet<string>;
}

export const DYNA_MAZE: MazeLayout;
export const BLOCKING_MAZE: MazeLayout;
export const SHORTCUT_MAZE: MazeLayout;

export const GAMMA: number;            // 0.95
export const NUM_ACTIONS: number;      // 4
export function isWall(layout, r, c, afterSwitch: boolean): boolean;
export function stepMaze(layout, r, c, action, afterSwitch): { r, c, reward, done };
export function shortestPathLength(layout, afterSwitch?: boolean): number;  // BFS; defaults to before the switch
```

`afterSwitch` is passed in rather than stored, keeping the environment a pure function of its
inputs.

### Correctness anchors

The book states the Dyna maze's optimal solution is **14 steps**. A unit test asserting
`shortestPathLength(DYNA_MAZE) === 14` validates the wall layout and pins it against future
edits — the same technique as Cliff Walking's −13 return.

For the changing mazes, assert structural facts rather than magic numbers:

- Blocking: a path exists before the switch and *no* path through row 3 exists after it, so the
  agent must route around the far side.
- Shortcut: a path exists before the switch, and after it the shortest path is **strictly
  shorter** than before.

## Agent (`src/rl/dyna.ts`)

One steppable machine, shared by both labs so there is a single implementation of the algorithm.

```ts
export interface DynaConfig {
  planningSteps: number;   // n
  alpha: number;           // 0.1
  gamma: number;           // 0.95
  epsilon: number;         // 0.1
  kappa: number;           // 0 = plain Dyna-Q; > 0 = Dyna-Q+
}

export interface DynaState {
  Q: number[][][];                       // [row][col][action]
  model: Map<string, ModelEntry>;        // "r,c,a" -> { reward, nextR, nextC }
  lastTried: Map<string, number>;        // "r,c,a" -> step it was last taken
  position: [number, number];
  steps: number;                         // total env steps, drives layout switching
  episode: number;
  stepsThisEpisode: number;
  cumulativeReward: number;
}

export function createDynaState(layout: MazeLayout, config: DynaConfig): DynaState;

/** One real step plus `n` planning backups. Pure; all randomness arrives in `draws`. */
export function dynaStep(
  state: DynaState,
  layout: MazeLayout,
  config: DynaConfig,
  draws: DynaDraws
): { state: DynaState; plannedCells: [number, number][] };

/** Batch runs for the Figure 8.2 chart. */
export function runDynaEpisodes(
  layout: MazeLayout, config: DynaConfig, episodes: number, seed: number
): { stepsPerEpisode: number[] };

/** Named distinctly from tabular.ts's runAveraged to avoid two same-named exports. */
export function runDynaAveraged(
  layout: MazeLayout, config: DynaConfig, episodes: number, runs: number
): { stepsPerEpisode: number[] };

export interface DynaDraws {
  explore: number;                 // eps-greedy roll
  exploreAction: number;           // action index if exploring
  tieBreak: number;                // greedy argmax tie-break
  /** One (state, action) pick per planning step, each in [0,1). */
  planning: readonly { stateIndex: number; actionIndex: number }[];
}
```

Two deliberate choices:

**`dynaStep` returns `plannedCells`.** The live view highlights exactly the cells the algorithm
backed up, rather than the component re-deriving something that only looks similar. Visual and
algorithm stay one source of truth.

**Randomness arrives in `draws`.** Same convention as the rest of `src/rl/`: the updater stays a
pure function of its inputs, so React invoking it more than once cannot change the trajectory.
`draws` carries the ε-greedy roll, the action index, the tie-break, and one `(state, action)`
sample per planning step.

Dyna-Q+ is the same code path with κ > 0:

- planning backups use reward `r + κ√τ` where τ is steps since that (s,a) was last tried;
- untried actions are seeded into the model as self-loops with reward 0, so planning can
  consider actions the agent has never taken — which is what lets it rediscover a stale
  transition and find the shortcut.

### Behavioural tests

Asserting the textbook's claims, not just types:

- **Both** n=0 and n=50 eventually reach 14 steps per episode.
- n=50 reaches near-optimal in far fewer episodes than n=0 (Figure 8.2's headline).
- The learned model contains exactly the transitions actually experienced, and no others.
- On the shortcut maze, **Dyna-Q+ finds the shorter path and plain Dyna-Q does not** — the
  chapter's sharpest claim.
- Blocking maze: both recover after the switch, Dyna-Q+ in fewer steps.
- Determinism: a fixed seed reproduces a run exactly; different seeds diverge.

## Lab 1 — `DynaMaze.tsx`

Two stacked panels.

**Live maze (canvas).** The 6×9 grid, agent, goal, walls. Cells the model has an entry for are
tinted, so the model visibly fills in as the agent explores. Cells backed up by this step's
planning flash briefly, so `n` becomes something you watch rather than a number. Controls: `n`
(0/5/50 and in between), α, ε, Run/Pause/Step/Reset, and readouts for episode, steps this
episode, and total steps.

**Figure 8.2 chart (canvas).** Steps per episode for n=0, 5 and 50, averaged over seeds, with a
reference line at 14. Recomputed when α or ε change, following `AlgorithmComparison`'s pattern.
Cost must be measured during implementation; if a synchronous recompute is not comfortably
under ~150 ms, reduce the seed count rather than making it asynchronous.

Reuses `useCanvas`, `useRunLoop`, and the `utils/chart` primitives. Sliders get ids and labels, and
both canvases get `aria-label`s describing current state. The Figure 8.2 chart has **no**
keyboard cursor: it shows three fixed curves with nothing meaningful to scrub, so it is a
described image whose label reports each curve's final value.

## Lab 2 — `ModelIsWrong.tsx`

A scenario toggle (Blocking | Shortcut), then two mazes side by side — Dyna-Q on the left,
Dyna-Q+ on the right — both stepping from the same clock, plus a cumulative-reward chart with a
marker at the switch step. The chart plots the live run rather than a precomputed average,
following `ExplorationShowdown`.

The switch fires automatically at the book's step count (1000 / 3000), with the wall change
called out visually. There is also a manual "change it now" button so the moment can be
triggered deliberately instead of waited for. A run cap keeps it bounded (blocking 3000 steps,
shortcut 6000).

On mobile the two mazes stack rather than sitting side by side.

## Module metadata (`src/data/curriculum.ts`)

Inserted between `td` (Ch. 6–7) and `fa` (Ch. 9–10); the roadmap, progress list and progress
bar all map over `modules`, so ordering follows automatically.

```
id           "planning"
chapter      "Ch. 8"
title        "Planning & Learning"
subtitle     "Models, Simulated Experience, and Dyna"
colorAccent  "#fb923c"   (accent-orange — the only theme accent not already in use)
icon         "🗺️"        (a map: the agent's model of its world)
```

Concepts: models and simulated experience; sample vs distribution models; direct RL vs planning;
Dyna architecture; tabular Dyna-Q; planning steps; when the model is wrong; Dyna-Q+ and the
exploration bonus.

Formulas: the model `Model(s,a) → (r, s′)`; the Dyna-Q planning backup
`Q(s,a) ← Q(s,a) + α[r + γ max_a′ Q(s′,a′) − Q(s,a)]`; the Dyna-Q+ bonus `r + κ√τ(s,a)`.

Key insight: *experience is expensive; a model lets you rehearse. Every planning step is a free
backup on remembered experience — until the world changes and your memory is wrong.*

Resources: the book's own page (http://incompleteideas.net/book/the-book-2nd.html, already
linked elsewhere on the site) plus one secondary explainer. **Verify any new URL actually
resolves before adding it** rather than reconstructing one from memory — several existing
entries are YouTube links, and a guessed video id is worse than no link.

## Constants to pin down

The published experiments depend on specific values, and getting them wrong makes the results
fail to reproduce. Known from the book: alpha = 0.1, gamma = 0.95, epsilon = 0.1, and the Dyna
maze optimum of 14 steps. **kappa for Dyna-Q+ is 0.001 in the book's maze experiments** — use
that as the default.

The planning-step count used for the *changing maze* experiments is the one value I am not
confident of from memory. It is adjustable in the UI regardless; the default must be chosen
during implementation as the smallest value for which the unit test passes (Dyna-Q+ finds the
shortcut, plain Dyna-Q does not), and the chosen value recorded in a code comment. Do not guess
and move on — the test is the gate.

## Testing

| layer | what it covers |
| --- | --- |
| `maze.test.ts` | layout invariants (14-step optimum), dynamics, wall blocking, switching |
| `dyna.test.ts` | model learning, planning improves sample efficiency, Dyna-Q+ vs Dyna-Q on the shortcut, determinism |
| `e2e/labs.spec.ts` | one step per click; raising `n` visibly changes the curve; the scenario toggle switches maze; both agents run |
| `e2e/accessibility.spec.ts` | picks the new module up automatically (it iterates `MODULE_IDS`) |

`MODULE_IDS` in `e2e/helpers.ts` must gain `'planning'`, otherwise the accessibility and
responsive suites silently skip the new module.

## Risks

- **Wall layout transcribed wrong.** Mitigated by the 14-step assertion; if it fails, the layout
  is wrong, not the test.
- **Batch chart too slow.** n=50 does 50 backups per real step. Measure before committing to
  seed counts; reduce seeds rather than going async.
- **Dyna-Q+ not reproducing the shortcut result.** It depends on κ and on seeding untried
  actions. The unit test is the gate: if Dyna-Q+ does not find the shortcut, the implementation
  is wrong regardless of how the lab looks.

## Out of scope

Prioritised sweeping, expected vs sample updates, trajectory sampling, decision-time planning
and MCTS. No changes to `CodeSnippets.tsx` — it is reachable only from Policy Gradients, so a
Dyna-Q snippet would be misplaced there.

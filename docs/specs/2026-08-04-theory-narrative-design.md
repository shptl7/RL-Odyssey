# Theory Narrative Design (Phase 1)

**Date:** 2026-08-04
**Status:** approved for planning

## Problem

The "📖 Theory & Math" tab teaches nothing. For each module it renders a one-sentence
`keyInsight`, a bulleted `concepts` list ("Markov Property", "Discount Factor γ"), an
`algorithms` list of bare names, `formulas` as name + rendered LaTeX with no words around
them, and a few links. There is no prose. A reader who does not already know what the
Markov property is learns nothing from seeing it as a bullet, and every formula sits
unmotivated and underived.

The labs do the real teaching. The theory tab is a glossary pointing at them.

## Goal

Give each of the eight existing modules a guided narrative: a short sequence of prose
sections that build the chapter's idea in order, with each formula introduced where it is
motivated rather than listed separately. The existing lists stay below the narrative as a
scannable reference.

## Scope

**Phase 1 (this spec)** covers the eight modules that exist today:

| id | chapter | title |
| --- | --- | --- |
| `bandits` | Ch. 2 | Multi-Armed Bandits |
| `mdps` | Ch. 3 | Markov Decision Processes |
| `dp` | Ch. 4 | Dynamic Programming |
| `mc` | Ch. 5 | Monte Carlo Methods |
| `td` | Ch. 6–7 | Temporal-Difference Learning |
| `planning` | Ch. 8 | Planning & Learning |
| `fa` | Ch. 9–10 | Function Approximation |
| `pg` | Ch. 13 | Policy Gradient Methods |

**Phase 2 (separate spec, not this one)** adds Ch. 11 (off-policy with function
approximation, the deadly triad) and Ch. 12 (eligibility traces as a module rather than
only a lab).

**Explicitly out of scope:** the Ch. 8 sub-topics the README lists as uncovered
(prioritised sweeping, expected vs sample updates, trajectory sampling, decision-time
planning / MCTS); exercises; quizzes — quizzes were removed deliberately and are not
coming back.

## Data model

New file `src/data/theory/types.ts`:

```ts
/** One step of a chapter's narrative. Sections are rendered in array order. */
export interface TheorySection {
  /** Section heading, sentence case, no trailing punctuation. */
  heading: string;
  /**
   * The explanation. One to three paragraphs, separated by a blank line. Plain text —
   * inline math is not supported here on purpose; a section that needs math gets a
   * `formula`.
   */
  body: string;
  /** The formula this section motivates, rendered in display mode after the body. */
  formula?: { name: string; latex: string };
  /**
   * A module whose lab demonstrates this section, rendered as a link to that module's
   * practice tab. Must be an id in `modules`.
   */
  lab?: { moduleId: string; note: string };
}

export type TheoryRegistry = Record<string, readonly TheorySection[]>;
```

One file per module — `src/data/theory/bandits.ts`, `mdps.ts`, `dp.ts`, `mc.ts`, `td.ts`,
`planning.ts`, `fa.ts`, `pg.ts` — each exporting a single named `readonly TheorySection[]`.
`src/data/theory/index.ts` collects them into one `TheoryRegistry` keyed by module id and
exports a `theoryFor(moduleId): readonly TheorySection[] | undefined` lookup.

Rationale for one file per chapter, over a single `theory.ts`: eight chapters in one file
is ~2,000 lines that no one can hold in context and that every chapter edit touches. This
mirrors how `src/rl/` is already split — one concern per file. It also makes "chapter by
chapter" a real delivery order, since each file is independently shippable.

`Module` in `src/data/curriculum.ts` is unchanged. Theory is looked up by id, not stored on
the module, so `curriculum.ts` stays the metadata index it already is.

## Rendering

`src/components/ModuleDetail.tsx`'s `learn` tab gains a narrative block between the
existing Key Insight callout and the existing two-column Concepts/Algorithms grid. Order
becomes:

1. Key Insight callout (unchanged)
2. **Theory narrative** (new)
3. Core Concepts + Algorithms/References grid (unchanged, now reference material)
4. Key Mathematical Formulations (unchanged)

A new presentational component `src/components/TheoryNarrative.tsx` takes
`sections: readonly TheorySection[]` and `accent: string` and renders them. It is
presentational only — no data fetching, no state beyond what rendering needs.

- The block is one card whose title is an `<h3>` (matching the sibling cards). Each section
  heading inside it is an `<h4>`, so the nesting is real rather than a flat run of `<h3>`s.
- Each section is that heading followed by its body paragraphs, split on blank lines.
- `formula` renders through the existing `MathBlock` with `display`, in the same
  `bg-dark-800 rounded-xl` treatment the Formulations cards already use, so math looks
  consistent across the tab.
- `lab` renders as an internal link to `#/module/<moduleId>` with the note as its text.
- Styling reuses the existing `glass-card rounded-2xl p-6` card and the `colorAccent` dot
  convention, so the block reads as part of the existing page rather than bolted on.

**A module with no theory registered renders exactly as it does today** — the narrative
block is omitted entirely. This is what lets chapters ship one at a time without a
half-finished tab ever appearing to a visitor.

Headings use `<h3>`, matching the sibling cards, so the tab's heading order stays
sequential and the existing accessibility sweep keeps passing.

## Keeping the prose honest

Six and a half thousand words of confident RL exposition is a large surface for
plausible-sounding error, and this project's standing rule is not to ship a claim we have
not checked. Three mechanisms, strongest first.

### 1. Numbers come from the code, enforced by a test

Any quantity the prose states must be a value the suite already asserts, and a test must
tie the prose to the constant rather than restating it. The citable constants today:

| Constant | Source | Value |
| --- | --- | --- |
| `OPTIMAL_RETURN` | `src/rl/tabular.ts` | −13 (Cliff Walking, Ex. 6.6) |
| `shortestPathLength(DYNA_MAZE)` | `src/rl/maze.ts` | 14 |
| `shortestPathLength(BLOCKING_MAZE, …)` | `src/rl/maze.ts` | 10 before the switch, 16 after |
| `shortestPathLength(SHORTCUT_MAZE, …)` | `src/rl/maze.ts` | 16 before, 10 after |
| `GAMMA` | `src/rl/maze.ts` | 0.95 |
| `GAMMA`, `STEP_REWARD`, `GOAL_REWARD`, `EVAL_SWEEPS` | `src/rl/gridworld.ts` | 0.9, −0.04, 1, 10 |
| `DYNA_PLUS_KAPPA` | `src/rl/dyna.ts` | 0.001 |
| `THETA_THRESHOLD`, `X_THRESHOLD` | `src/rl/cartpole.ts` | 12°, 2.4 |

`src/data/theory/theory.test.ts` asserts, for each chapter that cites a figure, that the
chapter's combined body text contains the string form of the constant imported from
`src/rl/`. Retuning a lab then reddens the suite instead of quietly falsifying a paragraph.
Chapters citing no figures need no such assertion.

For that check to bite rather than pass by luck, the prose must write these numbers in a
single canonical form: **ASCII digits, with a leading ASCII hyphen for negatives** — "−13"
written as `-13`, not as an en dash, not as "minus 13", not spelled out. The test asserts
`body.includes(String(constant))` directly, so any other rendering fails loudly. This is a
constraint on the prose, and it applies only to cited constants; ordinary numbers in the
text are unaffected.

### 2. Formulas match the book and the implementation

Where a formula has running code behind it, the prose form must match what the code does,
including the terminal case. Specifically: the Q-learning and SARSA targets must show that
the bootstrap term vanishes on a transition into a terminal state, because that is exactly
where this project has shipped errors before. Reviewers check the prose against
`src/rl/tabular.ts` and `src/rl/dyna.ts`, not only against the book.

### 3. Attribution is precise

Where a value is the standard reproduction's rather than the book's own, the prose says
so. A false attribution of exactly this kind was already found and fixed in `dyna.ts`'s
comments.

### Enforcement

Each chapter is reviewed against the book and against the code before the next is written.
A chapter is one reviewable unit — this is the same per-task gate the Ch. 8 module went
through, and it is what caught the errors there.

## Voice and audience

Match the site's existing voice: direct, second person where it helps, no exclamation, no
"simply" or "just". Assume a reader who is comfortable with probability and can read
mathematical notation, but does not know RL. Define every term before using it.

Target 600–900 words per module across 4–6 sections. A section that runs past three
paragraphs is a sign it should be two sections.

Each narrative should answer, in order: why this chapter exists given the previous one,
what its central object is, how the key formula is arrived at, what algorithm falls out,
and what it costs or assumes. The last of those is the one most often skipped and the most
useful.

## Testing

**Unit** (`src/data/theory/theory.test.ts`), structural invariants over the registry:

- every registered id exists in `modules`
- every chapter has at least one section
- every section has a non-empty `heading` and `body`
- headings are sentence case with no trailing period
- every `formula.latex` is non-empty and has balanced braces
- every `lab.moduleId` resolves to a real module id
- no `body` contains raw LaTeX delimiters (`$`, `\\(`, `\\[`) — math belongs in `formula`
- the prose-vs-constants checks from part 1

**E2E:** extend `e2e/navigation.spec.ts`'s existing "no raw LaTeX source leaks into
rendered prose" test to cover the narrative block. The accessibility sweep already
iterates every module in `MODULE_IDS` and needs no change.

There is no component test framework in this repo; `TheoryNarrative` is covered by the
Playwright suite, consistent with every other component.

## Delivery order

One chapter per unit of work, in curriculum order — `bandits`, `mdps`, `dp`, `mc`, `td`,
`planning`, `fa`, `pg` — so each is independently reviewable and shippable. The type,
registry, component, and `ModuleDetail` wiring land first, together with the first
chapter, so that chapter proves the whole path end to end.

## Risks

- **Confident wrong prose** is the main risk. Mitigated by the three mechanisms above; the
  residual risk is a claim that is wrong but cites no number and has no code behind it,
  which only chapter-level review against the book catches.
- **`ModuleDetail.tsx` is already long.** This adds a block to it. If the `learn` tab
  becomes unwieldy, extracting the whole tab into its own component is in scope for the
  wiring task — but only if it is genuinely needed, not preemptively.
- **Prose citing lab controls by name rots.** Excluded by construction: `lab.note` may
  reference what a lab shows, never a control's label or a specific slider value. The Ch. 8
  labs already shipped stale prose describing a chart that had become button-triggered.

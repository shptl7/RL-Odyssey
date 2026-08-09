# Gridworld / Editorial Redesign

> **SUPERSEDED.** A complete build brief replaced this document part-way through the work, and the
> shipped site follows that one. Read
> [`2026-08-08-gridworld-editorial-build-brief.md`](./2026-08-08-gridworld-editorial-build-brief.md)
> instead; it carries the brief verbatim plus the deviations and the verified acceptance checklist.
>
> This file is kept because phases 3–8 were built against it and its reasoning explains why parts of
> the code look the way they do. Where the two disagree, the other one is right.

**Date:** 2026-08-08
**Status:** superseded (was: approved, Phase 0 complete)
**Branch:** `feature/editorial-redesign`

## Provenance

The visual direction in this document was supplied by the user as a complete transformation brief
and is **not open for revision**. This spec records that brief's binding decisions, the Phase 0
audit findings, and the rulings that resolved the brief's conflicts with this codebase. Where the
brief and an implementer's instinct disagree, **the brief wins** — say so once, then follow it.

The one thing this spec adds to the brief is Phase 1b (§Phases), which the brief's own phase table
omits. See "Ruling 3".

## What this is

A re-skin plus one new navigation surface. **No content is deleted.** Every lesson, lab, formula and
narrative survives at the same URL. The site moves from a dark generated-SaaS vocabulary (particle
canvas, glass cards, cyan→purple→pink gradients, emoji, ten accent hues) to a warm paper-stock
editorial one (single terracotta accent, three strictly-assigned typefaces, no gradients, no glass).

The signature element is **gridworld navigation**: the syllabus rendered as a discrete state space,
where hovering re-roots a value function across the tiles and clicking sends an agent walking there.
The navigation is itself a demonstration of the first three chapters.

## Phase 0 audit — findings that shaped the rulings

- **The site has one route.** `index.html` + `<div id="root">`. Modules are modal dialogs at
  `#/module/<id>`, not pages; `useModuleRoute` documents why (single-file-oriented build, no server
  to rewrite paths, `pushState` unavailable under `file://`).
- **52 distinct hex values, 309 occurrences**, plus 37 `rgb()`/`rgba()` literals. 15 are `@theme`
  tokens; **37 are one-offs hardcoded inside components** — chart strokes, heat fills, canvas
  backgrounds.
- **95 `gradient` occurrences**, 1 `backdrop-filter`, 8 `shadow-` utilities, 5 `!important`
  (3 are the `prefers-reduced-motion` reset, 2 are KaTeX overrides — all keep).
- **Inter and JetBrains Mono were referenced by name but never loaded.** No `@font-face`, no link
  tag. The site was rendering in a system fallback. Font loading is net-new work, not a swap.
- **20 of 31 components draw to `<canvas>`**, and they paint their own backgrounds in hardcoded dark
  hexes (`#0d0d15`, `#1a1a2e`, `#12121a`). The 13 pure algorithm modules in `src/rl/` are insulated
  from the re-skin; the drawing code is not.
- **Two accent collisions already exist** (`triad`/`td` share rose, `traces`/`mc` share amber). The
  ten-colour system had run out of distinguishable hues; a single `--accent` fixes this for free.
- 31 components, 9,222 lines, **nothing dead**. `BackupTreeVisualizer` is reused by three modules.
- 22 distinct lab components in 24 slots; `src/data/counts.test.ts` derives both from source and
  asserts them against the README, so disturbing the registries reddens the suite.
- Baseline suite: 220 unit tests, 67 desktop / 59 mobile e2e, green at `71c4f47`.
- No analytics, no deploy target, no git remote. Nothing to preserve; **no PRs are possible**, so the
  brief's "one PR per phase" is honoured as **one commit per phase** on this branch.

## Rulings

The brief conflicted with this codebase in six places. These are settled; do not re-open them.

**1. §6.8's no-JS requirement is satisfied by real anchors, not by prerendering.**
The brief says "server-render every chapter as a real `<a href>`". There is no server, no
per-chapter route, and no per-chapter HTML; with JS off the page renders nothing *today*. Adding SSG
would collide with §3 ("must not change: build and deploy pipeline"). **Ruling:** build the tiles as
genuine `<a href="#/module/<id>">` anchors — keyboard-navigable, right-clickable, deep-linkable —
and accept that no-JS shows nothing, exactly as now. This delivers every accessibility benefit of
the rule inside the existing architecture. §3 stays intact.

**2. The chapter template applies inside the modal.** The brief's §5 "chapter page template"
(breadcrumb, figure frames, mini-map) describes pages this site does not have. Apply it to
`ModuleDetail`'s dialog.

**3. Canvas re-colouring is its own phase (1b).** The brief's Phase 1 exit criterion is "every
hardcoded hex is gone", and 37 of them are canvas drawing constants. Flipping the page to `--paper`
without them leaves 20 dark rectangles on cream. Re-colouring drawing constants is not a behaviour
change, so §3 permits it — but it is the largest single item in the redesign and the brief's phase
table does not budget it.

**4. `index.html`'s stale count is corrected.** It claimed "20 live simulation playgrounds"; the site
has 24 slots / 22 components. §3 forbids changing meta *logic*, not correcting a wrong number.

**5. The grid uses the legible boustrophedon; §6.2 rule 5 is not build-enforced.** Rules 1, 2, 3 and
4 are build-enforced and the build fails on violation. Rule 5 (prerequisite-heavy chapters further
from `START` in graph distance) is **unsatisfiable together with rules 1 and 2** on an 8×5 grid with
10 chapters: monotone graph distance forces all ten onto successive anti-diagonals, which reads as
an arbitrary scatter and destroys the legibility that makes the map worth building. Rule 5 is
therefore satisfied as a trend, not an invariant.

**6. The hero's particle canvas is deleted**, and §7's reward curve **is live-driven** by the
agent's own walks (the brief flags that upgrade as optional; taking it closes the loop between the
two figures).

## Design system

Tokens are defined once and every colour in the codebase resolves to one of them. No one-off hexes.

### Colour

| Token | Hex | Use |
| --- | --- | --- |
| `--paper` | `#FBF7EF` | Page background. The only background colour. |
| `--paper-sunk` | `#F4EFE3` | Recessed panels: detail cards, callouts, code blocks. |
| `--ink` | `#1A1A18` | Body text, headlines, primary button fill. |
| `--ink-soft` | `#6B675E` | Secondary text, deck copy, descriptions. |
| `--ink-faint` | `#A39C8C` | Eyebrows, captions, axis labels, metadata. |
| `--rule` | `#DED7C8` | Hairlines. Always 1px, always this colour. |
| `--accent` | `#D85A30` | The agent, the reward curve, hottest heat step, one CTA. |
| `--accent-deep` | `#4A1B0C` | Text on `--accent` or on heat step 4. |

Heat ramp — **only** for the gridworld value function, in exactly these five discrete steps:

| Step | Background | Text |
| --- | --- | --- |
| 0 | `#FBF7EF` | `#6B675E` |
| 1 | `#FAECE7` | `#993C1D` |
| 2 | `#F5C4B3` | `#712B13` |
| 3 | `#F0997B` | `#4A1B0C` |
| 4 | `#D85A30` | `#4A1B0C` |

Wall tile: background `#EDE6D8`, glyph `#BDB4A0`.

**No gradients anywhere.** The stepped ramp is a print-plate reference; interpolating it turns the
map to mush. Light-only — inverting paper is not a design.

The palette being a current house style is **known and deliberate**. Differentiation comes from the
gridworld and the three-font split, not the palette. Do not "fix" the palette.

### Typography — three roles, strictly enforced

| Role | Face | Used for |
| --- | --- | --- |
| Voice | Newsreader (serif) | Hero headline, chapter titles, pull quotes, figure titles |
| Body | Inter (humanist sans) | Paragraphs, UI labels, buttons, nav |
| Data | JetBrains Mono | **Anything a machine computed or that is a formal object**: value numbers, γ, episode counts, eyebrows, figure numbers, axis labels, code, equations, hyperparameters |

The mono rule is load-bearing: a reader must be able to tell at a glance whether a number came from
a person or from the agent. Never set a computed value in the body face; never set prose in mono.

Two weights only, 400 and 500. No 600, no 700, no italic outside genuine prose emphasis.

Self-hosted in `public/fonts/`, Latin subset, `font-display: swap`. Google serves all three as
variable fonts, so Inter 400+500 is one file: **89.8 KB total** (Inter 48,256 · JetBrains Mono
21,168 · Newsreader 22,480), against the brief's 120 KB budget.

Type scale (desktop; scale down ~15% under 640px):

```
hero            serif  52px / 1.08  / -0.015em
h2 section      serif  30px / 1.15  / -0.01em
h3 / chapter    serif  21px / 1.25
deck            sans   17px / 1.6   / --ink-soft
body            sans   16px / 1.7
label / button  sans   13px / 1.4
eyebrow         mono   11px / 1.3   / +0.04em / --ink-faint
tile value      mono   11px / 1
caption         mono   11px / 1.4   / --ink-faint
```

Eyebrows are lowercase. Headlines are sentence case. Nothing is ALL CAPS; nothing is Title Case
except proper nouns.

### Space, shape, motion

- Spacing scale: 4, 8, 12, 16, 20, 26, 32, 44, 64, 96. Nothing off-scale.
- Prose column max 720px. The gridworld and reward curve break out to 960px.
- Radii: 4px tiles, 8px panels, 12px page cards, 20px pill buttons. Nothing else.
- Borders 1px `--rule`, never 2px, except the selected-tile ring at 1.5px inset.
- **Shadows: none.** Depth comes from `--paper-sunk`, not blur.
- `mix-blend-mode: multiply` is permitted on **exactly one element**, the agent's trail. No other
  blend mode anywhere.
- Motion 160–200ms `cubic-bezier(0.4, 0, 0.2, 1)`. The agent's step is exactly 170ms linear.
- `prefers-reduced-motion: reduce`: the agent teleports, heat transitions are instant, no
  scroll-triggered reveals.

## Page architecture

Landing page, top to bottom. **If you are adding a section, you are wrong.**

1. **Header.** Serif wordmark 17px left; mono 11px nav right: `chapters · figures · about`. 1px rule
   beneath. Not sticky, no hamburger — there are three links.
2. **Hero.** Two columns `1fr 240px`, baseline-aligned at the bottom. Left: mono eyebrow, then the
   serif headline over two lines. Right: a 2–3 sentence deck in `--ink-soft`. Nothing else.
3. **Figure 1 — the gridworld.** The signature. Caption row above: `fig. 1 — the syllabus as a state
   space` left, live status right.
4. **Legend + parameter row** under the grid.
5. **Chapter detail panel** on `--paper-sunk`, updating on tile selection.
6. **Figure 2 — the reward curve.**
7. **Closing action.** One filled `--accent` button, one line of sans text beside it.
8. **Footer.** One rule, one line of mono: licence, source repo, contact.

Module dialog (per Ruling 2): same treatment. Mono breadcrumb showing grid position
(`fig. 1 · tile (3, 1) · chapter 03`), serif title, prose at 720px, existing labs unchanged but
wrapped in a figure frame (mono figure number above, mono caption below, 1px rule under the
caption), and a **mini-map** at 40% scale with the current tile ringed.

## The signature element — gridworld navigation

### Data model

```
GRID    = { cols: 8, rows: 5 }        // row 0 at top, coordinates "col,row"
START   = "0,4"
GOAL    = "7,0"
WALLS   = ["4,0", "0,1", "2,2", "6,3"]
```

Chapter placement (Ruling 5 — verified walkable by hand, to be verified programmatically):

| Tile | # | id | Title |
| --- | --- | --- | --- |
| `2,4` | 01 | `bandits` | Multi-Armed Bandits |
| `4,4` | 02 | `mdps` | Markov Decision Processes |
| `6,4` | 03 | `dp` | Dynamic Programming |
| `7,3` | 04 | `mc` | Monte Carlo Methods |
| `5,2` | 05 | `td` | Temporal-Difference Learning |
| `3,2` | 06 | `planning` | Planning & Learning |
| `1,2` | 07 | `fa` | Function Approximation |
| `1,0` | 08 | `triad` | The Deadly Triad |
| `3,0` | 09 | `traces` | Eligibility Traces |
| `5,0` | 10 | `pg` | Policy Gradient Methods |

```
        c0    c1    c2    c3    c4    c5    c6    c7
 r0     ·     08    ·     09    ▓     10    ·    GOAL
 r1     ▓     ·     ·     ·     ·     ·     ·     ·
 r2     ·     07    ▓     06    ·     05    ·     ·
 r3     ·     ·     ·     ·     ·     ·     ▓     04
 r4   START   ·     01    ·     02    ·     03    ·
```

Both walls that sit on a direct teaching-order line (`2,2` between 06→07, `4,0` between 09→10) have
clean detours through row 1.

**Build-enforced invariants** (the build fails on violation):

1. Teaching order is walkable — chapter *n+1* is reachable from chapter *n* without passing through
   a later chapter.
2. Chapters are never orthogonally adjacent to each other. The empty tiles between them are what
   make the value gradient legible.
3. Walls never disconnect the graph.
4. `START` is a corner; `GOAL` is the opposite corner.

### Value function

```
d(s) = BFS graph distance from the source tile, walls impassable
V(s) = γ^d(s),  γ = 0.85
unreachable → displayed as "—"
```

Discretised for the fill at exactly these thresholds: `V > 0.80` → step 4, `> 0.55` → step 3,
`> 0.33` → step 2, `> 0.15` → step 1, else step 0. Every displayed value is `V.toFixed(2)`; never a
raw float.

Source tile: `GOAL` by default and on mouse-leave; on hover or keyboard focus of any non-wall tile,
that tile. The status caption mirrors it — `value estimated from the frontier` /
`value estimated from bandits` / `value estimated from (3, 2)` for unnamed tiles.

### Tiles

CSS Grid, `repeat(8, minmax(0, 1fr))`, `gap: 5px`, tile `min-height: 56px`, radius 4px. Each tile is
a flex column, `justify-content: space-between`, `padding: 6px`: label top-left (chapter slug in
sans 11px/500, or `start`, or empty), value bottom-right in mono 11px. Label and value colours come
from the heat step's paired text colour so contrast holds at every tint.

Chapter tile `box-shadow: inset 0 0 0 1px rgba(26,26,24,.16)`, hover `rgba(26,26,24,.5)`, selected
`inset 0 0 0 1.5px #1A1A18`. Wall: background `#EDE6D8`, an em dash in `#BDB4A0`, `aria-hidden`, not
focusable. Background transitions `background-color 180ms`.

These inset rings are the sole permitted `box-shadow`; they carry no blur, so the "shadows: none"
rule holds.

### The agent

A 13px `--accent` circle with a 3px `--paper` ring, absolutely positioned inside the relatively
positioned grid, `z-index: 2`, `pointer-events: none`. On chapter click: BFS from the agent's
**current** tile (not from `START`) to the target, then step the path at 170ms per tile,
transitioning `left`/`top` linearly. Cancel any in-flight walk before starting a new one. Reposition
on `resize`. A "walk from the start" button resets it to `START` instantly.

### The trail — overprint layer

The agent leaves a second ink pass using `mix-blend-mode: multiply`. This is the one place
translucency is permitted, and it is print translucency.

Layering: tiles `z-index 0`, trail overlay `z-index 1` (`mix-blend-mode: multiply`,
`pointer-events: none`), agent `z-index 2`. Tile text must sit **above** the trail — preferred
approach is to render the overlay as the grid's first child with tile text spans
`position: relative; z-index: 1`. Verify: value numbers are identically legible with and without a
trail crossing them.

One inline SVG, `preserveAspectRatio="none"`, sized to the grid, containing a single `<polyline>`:
`stroke #D85A30`, `stroke-width 7` (5 at the 640–899px breakpoint), `stroke-opacity 0.45`,
`stroke-linejoin`/`linecap round`, `fill none`. Points are the pixel centres of each walked tile in
order; recompute on `resize`. Append points as the agent steps, in sync with the 170ms cadence.

**Do not fade the trail.** It persists for the session and accumulates across walks; where it doubles
back the multiply naturally deepens, which correctly reads as a more-visited edge.

**Why multiply and not `rgba()`:** flat 45% coral over five heat steps gives five muddy pinks.
Multiply darkens each tile in its own hue, so the trail reads as deep rust over hot tiles and pale
tan over cold paper — encoding whether the agent walked through high-value territory at zero extra
cost. This is the whole point. Do not substitute `rgba()`.

Fallbacks: `@supports not (mix-blend-mode: multiply)` → `stroke-opacity: 0.28`, plain.
`prefers-reduced-motion` → draw the completed trail instantly. `forced-colors: active` → hide it
entirely. Keep the print stylesheet; it is the one element that literally is a print effect.
`aria-hidden="true"`. Below 640px it does not exist.

### Responsive

- **≥ 900px:** full 8×5 grid.
- **640–899px:** still 8×5, tile `min-height: 46px`, labels hidden on non-chapter tiles, values stay.
- **< 640px:** **abandon the grid.** A vertical list — mono chapter number, serif title, sans blurb,
  1px rules between. Above it, the grid as a small non-interactive SVG (~280px, no labels, heat
  rooted at `GOAL`) captioned `fig. 1 — the course, as a map`. Forty tappable tiles on a phone is not
  a goal. Set the list well and it is the better reading experience.

### Accessibility

Non-negotiable; this is primary navigation.

- Tiles are real `<a href>` anchors, enhanced in place (Ruling 1) — never created in JS.
- Container `role="grid"`, `aria-label="Course chapters arranged as a state space"`; rows
  `role="row"`, tiles `role="gridcell"`.
- Roving tabindex, arrow keys across tiles skipping walls, `Enter` opens, `Home`/`End` jump to
  start/goal.
- Focus ring `outline: 2px solid #1A1A18; outline-offset: 2px`. Never `outline: none`.
- Accessible name `"Chapter 03, Value, 6 episodes"`. The value number is `aria-hidden` — announcing
  forty floats is hostile.
- Heat changes announce nothing. Selection updates the detail panel inside `aria-live="polite"`.
- Verify every text/background pair against WCAG AA at every heat step; steps 3 and 4 are the risky
  ones.

## Figure 2 — the reward curve

Inline SVG, `viewBox="0 0 624 152"`, `width="100%"`, two polylines over hairline L-shaped axes in
`--rule`. Raw: 30 points, `stroke #F0997B`, width 1, visibly noisy, rising left to right. Smoothed:
8 points, `stroke #D85A30`, width 2, `linecap round`, ending in a 3.5px filled dot. Caption above in
mono: `fig. 2 — mean return per episode, first run`. Axis labels below: `episode 0` left, final
episode count right.

Per Ruling 6 this is **live-driven**: each of the agent's walks appends a real return, and the curve
grows as the reader explores. Persist nothing; it resets on reload. Reduced motion renders the final
state immediately.

## Copy and voice

Sentence case everywhere, lowercase eyebrows. Contractions fine; "please" and "simply" are not.
Buttons name the outcome (`open chapter`, `walk from the start`), never `Submit` / `Learn more` /
`Get started`. Describe, don't sell. Empty and error states get direction, not apology. No
exclamation marks. **No emoji** — the audit found 10 module icons plus 4 nav icons plus scattered UI
to remove; the type is the icon system. Chapter blurbs are one sentence, ≤ 20 words, saying something
true and specific about the technique rather than restating the title.

## Anti-patterns

Gradients, glows, animated blobs. Glassmorphism, `backdrop-filter`, `filter: blur()`. A hero with a
big number and a small label. Rounded card grids of "features". Icons in tiles, or anywhere. Emoji.
Continuous interpolation of the heat ramp. Rebuilding a lab component "while you're in there".
Adding a chart library to draw two polylines. `!important`. Scroll-jacking, parallax, cursor
followers, page-load spinners. Skeleton loaders on static content.

### Why glass is banned

Rejected on the merits, not on taste. Do not propose it again.

1. **There is nothing behind it.** Frosted glass is a depth effect and depth needs content worth
   blurring. This page is one flat field of `--paper`; a blurred panel over uniform cream is slightly
   different cream. Full cost, invisible result.
2. **It breaks the contrast contract.** Every pair in the colour table is a fixed audited hex pair.
   Translucency makes the effective background depend on whichever heat step is underneath, so AA
   compliance becomes a lottery that changes on hover.
3. **It costs real frames.** `backdrop-filter` forces a repaint behind it, and the heatmap re-tints
   40 tiles on every pointer move.
4. **It contradicts the metaphor.** The design is a printed plate. Paper is opaque.

The replacement is overprint. If "can we make it look layered / premium / tactile" comes up, the
permitted answers are exactly three: overprint via multiply on the trail only; paper grain (one
`feTurbulence` SVG at 2–3% opacity, tiled, fixed, unanimated); and stock differentiation
(`--paper` against `--paper-sunk`, separated by a hairline).

## Performance budget

No new runtime dependencies. Fonts as measured above (89.8 KB, budget 120 KB). Gridworld JS under
4 KB gzipped — it is BFS on 40 nodes. Landing LCP under 1.8s on throttled 4G, CLS 0 (reserve the
grid's height). No layout shift on heat repaint: only `background-color` and `color` change, never
dimensions. The trail overlay must not trigger layout — only its `points` attribute changes. Zero
`backdrop-filter` in the bundle; grep for it.

## Phases

One commit per phase on `feature/editorial-redesign` (no remote exists, so no PRs). Show a dev-server
URL or screenshot at the end of each.

| Phase | Deliverable | Done when |
| --- | --- | --- |
| 0 | Audit | ✅ approved |
| 1 | Token layer: CSS variables, font loading, type scale. No layout change. | Page chrome resolves to tokens; site looks different but unbroken |
| 1b | **Canvas re-colouring** (Ruling 3): the one-off hexes inside the 20 canvas components | No lab paints a dark background; every drawing constant comes from `palette.ts` |
| 2 | Header, hero, footer, prose typography | Module dialogs read beautifully at 720px |
| 3 | Gridworld: anchors, static heat rooted at goal, no JS interaction | Works as a plain link list |
| 4 | Gridworld interaction: hover re-rooting, selection, agent walk, overprint trail, keyboard nav | Full keyboard traversal; axe clean; trail deepens over hot tiles |
| 5 | Detail panel, reward curve, legend row | Landing page complete |
| 6 | Responsive: the < 640px list, mid-range grid, reduced-motion paths | Tested at 375, 768, 1024, 1440 |
| 7 | Module dialog: figure frames, breadcrumb, mini-map | Every module consistent |
| 8 | Polish: contrast audit, Lighthouse, 404 and empty states, favicon, OG image | Lighthouse ≥ 95 across the board |

## Phase 1b: state, and the mapping to finish it

`ctx.fillStyle` cannot resolve a custom property, so the canvases need literals. `src/utils/palette.ts`
is the only place in `src/` outside `index.css` permitted to hold a colour, and `palette.test.ts`
parses the `:root` block and fails if any literal has drifted or if a declared property has no
constant. That mapping is required to be total in both directions.

**Done:** `palette.ts` + its 29 tests · `utils/chart.ts` (every chart's background, grid, axis
labels, ticks, titles and reference lines, so any lab calling the defaults converted for free) ·
`utils/mazeCanvas.ts` (both Ch. 8 maze labs) · `data/curriculum.ts` (all ten `colorAccent` fields) ·
`App.tsx` · the 28 slider `accent-<hue>-400` classes across 14 components · `CliffWalking`'s cliff
marker.

**A gap worth knowing about:** Phase 1's shim remapped `slate`, `white`, `dark-*` and `accent-*`, but
Tailwind's *built-in* scales (`orange`, `cyan`, `pink`, …) were still live and reachable. The slider
`accentColor` utilities were using them, which is why every slider thumb stayed its old hue after
Phase 1. Anything reaching for a built-in scale bypasses the palette entirely — grep for
`-(red|orange|amber|…)-[0-9]{3}` before calling a phase done.

**Phase 1b is complete.** Every colour in `src/` now resolves to `palette.ts` or `index.css`: no hex
literals, no `rgb()`/`rgba()` literals, no canvas gradients, no `bg-gradient-*` classes, and no
blurred shadows. Canvas fonts go through the three role helpers, with two deliberate exceptions —
`EligibilityTraces` keeps a `sans-serif` literal for the two places it draws a glyph, because the
self-hosted faces are subset to Latin and would render a missing-glyph box.

Three collapses had to be fixed by hand after the mechanical pass, all of the same kind: two source
hues mapping to one constant. `BairdCounterexample` put w2 and w5 on the same value, which is exactly
what its old comment's CVD validation existed to prevent — it now uses `series(i)`, and its legend
draws SVG line segments rather than dots, because half the series are separated by dash pattern and
a dot cannot show one. `ActorCriticDiagram` put `actor` and `adv` both on `HEAT[3]`. `BanditSimulator`
put two of five arms on it. **If a later phase re-colours anything, check for this class first:** the
groups that share a constant are `{pink, purple}`, `{cyan, orange}`, `{emerald, teal}`,
`{rose, one-off red}`, `{blue, one-off blue}`, `{amber, one-off gold}`, `{indigo, one-off violet}`.

Two residuals, both recorded rather than hidden. `DynaMaze`'s `planningHighlightColor` carries
measured luma ratios that were sampled against the old dark background; the flash now separates from
the ambient tint by value rather than hue, and the comment says plainly that the numbers have not
been re-measured. And the built CSS still contains five `backdrop-filter` and one `linear-gradient`
occurrence, all inside Tailwind's own generated utility definitions — `.transition` lists
`backdrop-filter` among its transitionable properties and `.backdrop-filter` sets only empty custom
properties, so no blur or gradient is applied anywhere. Grepping the built CSS will show them; they
are framework output, not design.

**Historical, for reference — the ~205 literals this phase converted**, worst-first:
`ActorCriticDiagram` 39, `PolicyGradient` 17, `MDPVisualizer` 15, `MountainCar` 14,
`EligibilityTraces` 13, `PPOVisualizer` 11, `DQNVisualizer` 11, `FunctionApprox` 10, `CartPole` 10,
`AlgorithmComparison` 10, `BairdCounterexample` 9, `PolicyLandscape2D` 7, `CliffWalking` 7,
`ExplorationShowdown` 6, `SarsaLambda` 5, `BlackjackMC` 5, `ModelIsWrong` 4, `DynaMaze` 4,
`BanditSimulator` 4, `BackupTreeVisualizer` 3. Plus `Hero.tsx`'s particle palette, which Phase 2
deletes rather than converts.

Apply this mapping — it is mechanical, and the judgement is already made:

| Legacy | Role | Becomes |
| --- | --- | --- |
| `#0d0d15` `#0f172a` `#0d1117` `#1a0a0a` `#04240f` | canvas background | `PAPER` |
| `#12121a` `#1a1a2e` `#1e293b` `#1a3a2a` `#1e3a5f` | recessed panel, cell fill | `PAPER_SUNK` |
| `#2e2e52` `#242440` `#4a4a7a` | gridline, wall, divider | `RULE` (a maze wall takes `WALL`) |
| `#fff` `#ffffff` `#e2e8f0` | primary label | `INK` |
| `#94a3b8` `#475569` | secondary label | `INK_SOFT` |
| `#64748b` | axis label, tick, caption | `INK_FAINT` |
| any single accent hue | the one thing being emphasised | `ACCENT` |
| two or more hues distinguishing curves | series | `series(i)` — gives `{ color, dash }` |
| a hue with a 2-digit alpha stapled on | a fill behind data | `withAlpha(colour, a)` |
| a value/heat field | discrete steps | `HEAT[heatStep(v)]`, text `HEAT_TEXT[…]` |

Two rules that are easy to miss. **Multi-series charts must use `series(i)`, not `ACCENT` for
everything** — the palette has no second hue, so series separate by four ink values and then the same
four dashed. Hue carries no information, which is what keeps a chart legible in one colour; Baird's
eight weight curves are the hard case and the reason `SERIES` has eight entries. And **canvas fonts
go through `FONT_VOICE` / `FONT_BODY` / `FONT_DATA`**, never a literal — a computed number in the
body face breaks the one rule §4.2 calls load-bearing, and `bold` is a weight this design does not
have.

## Acceptance checklist

- [ ] Every URL that worked before still works.
- [ ] Every interactive lab still functions identically.
- [ ] All chapters reachable by real anchor (Ruling 1).
- [ ] Keyboard only: reach and open every chapter, focus always visible.
- [ ] Screen reader: tiles announce as `Chapter NN, Title, N episodes`; values silent.
- [ ] `prefers-reduced-motion`: no agent animation, no transitions.
- [ ] AA contrast at all five heat steps, both label and value text.
- [ ] Zero hardcoded colours outside the token definitions.
- [ ] No number rendered without `toFixed` or `Math.round`.
- [ ] 375px: mobile list renders, static map above it, nothing overflows.
- [ ] No horizontal scroll from 320px to 2560px.
- [ ] Grep clean for gradients, blurred shadows, `backdrop-filter`, new `!important`.
- [ ] Trail: labels and values equally legible where it crosses them.
- [ ] Trail deepens over hot tiles, stays faint over cold paper. Uniform pink means the blend mode
      is not applying.
- [ ] Trail hidden under `forced-colors: active`, absent below 640px.
- [ ] Build fails on grid connectivity or teaching-order violation.
- [ ] Existing suites stay green: 220 unit, 67 desktop / 59 mobile e2e.

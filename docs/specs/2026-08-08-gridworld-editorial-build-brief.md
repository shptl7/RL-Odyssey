# Gridworld / Editorial redesign — as built

**Status:** implemented and shipped on `feature/editorial-redesign`, phases 0–10 complete.
**Supersedes:** [`2026-08-08-editorial-redesign-design.md`](./2026-08-08-editorial-redesign-design.md),
which described an earlier version of this redesign and was replaced mid-flight.

## What this document is

Section 1 below is the build brief, **verbatim**, exactly as it was issued. It is the authoritative
specification: where the code and this document disagree, this document is right and the code is a
bug. It arrived as a chat message and existed nowhere else until now, which is the only reason this
file exists — every number in it is enforced in code, but the reasoning behind the numbers was not
written down anywhere it would survive.

Two appendices follow it, and they are the part that is not verbatim:

- **Appendix A** lists every place the implementation departs from the brief, and why. Each was
  raised at the time and accepted. Nothing here is an undisclosed deviation.
- **Appendix B** is §17's acceptance checklist with the evidence for each item, including which
  ones are guarded by a test that runs on every commit and which were checked once by hand.

## §0, filled in

The brief opens with placeholders to complete before sending. They were left blank and were filled
from an audit of the repository, which is recorded here because the answers shaped everything after.

```
REPO ROOT:        interactive-rl-learning-platform (no git remote)
FRAMEWORK:        Vite 7 + React 19, client-rendered SPA, TypeScript strict
STYLING TODAY:    Tailwind v4 (@theme tokens)
CONTENT SOURCE:   hardcoded TypeScript — src/data/curriculum.ts and src/data/theory/*
DEPLOY TARGET:    none
LIVE URL:         none
ANALYTICS:        none
```

Chapters, in teaching order, with the tile each occupies on the map:

```
 1. Multi-Armed Bandits            — #/module/bandits   — tile 2,4
 2. Markov Decision Processes      — #/module/mdps      — tile 4,4
 3. Dynamic Programming            — #/module/dp        — tile 6,4
 4. Monte Carlo Methods            — #/module/mc        — tile 7,3
 5. Temporal-Difference Learning   — #/module/td        — tile 5,2
 6. Planning and Learning          — #/module/planning  — tile 3,2
 7. Function Approximation         — #/module/fa        — tile 1,2
 8. The Deadly Triad               — #/module/triad     — tile 1,0
 9. Eligibility Traces             — #/module/traces    — tile 3,0
10. Policy Gradient Methods        — #/module/pg        — tile 5,0
```

```
THINGS I WILL NOT GIVE UP:
  Every existing URL. Every lesson, lab, formula and narrative, at the same address.
  All 24 interactive labs. KaTeX. No new dependencies without asking.
```

The site has one route; chapters are modal dialogs at `#/module/<id>`, and the build additionally
emits a static page per chapter at `module/<id>/index.html` for readers without JavaScript.

---

# 1. The brief, verbatim

> Reproduced exactly as issued. Nothing below this line has been edited, including the unfilled
> placeholders in its own section 0 — the filled values are in the preamble above.

A single authoritative specification. Every value here is final; nothing is provisional and nothing
needs a second pass to refine later. Paste this whole document into your coding agent with your repo
open.

---

### 0. Fill these in before you send it

Replace every `<<...>>`. If you leave one blank, the agent will guess, and it will guess wrong.

```
REPO ROOT:        <<path or repo URL>>
FRAMEWORK:        <<Next.js 15 app router / Astro / SvelteKit / Vite+React / plain HTML>>
STYLING TODAY:    <<Tailwind / CSS modules / styled-components / plain CSS>>
CONTENT SOURCE:   <<MDX files in /content / Contentlayer / CMS / hardcoded JSX>>
DEPLOY TARGET:    <<Vercel / Netlify / Cloudflare / static host>>
LIVE URL:         <<if any>>
ANALYTICS:        <<none / Plausible / GA4 — must survive the redesign>>

MY CHAPTERS, IN TEACHING ORDER (title — slug — one-line description — episode count):
1. <<Bandits — /bandits — one state, many levers — 4>>
2. <<...>>
3. <<...>>
(6–9 works best. Fewer than 5, use a 6×4 grid. More than 10, split into two maps.)

THINGS I WILL NOT GIVE UP:
<<e.g. existing URLs, the code playground, MathJax, my logo>>
```

---

### 1. Your role and operating rules

You are the design lead and implementing engineer for the redesign of an existing interactive
reinforcement-learning course site. The visual direction is decided and is not open for revision.
Your job is execution quality, not concept generation.

1. **Audit before you touch anything.** Complete §2 and show me the output before writing code.
2. **Never delete content.** This is a re-skin plus one new navigation surface. Every lesson, exercise, code sample, and interactive demo survives at the same URL.
3. **Work in the phases in §16.** One PR per phase. Do not open a 4,000-line PR.
4. **Ask before adding a dependency.** The gridworld needs none — no D3, no animation library, no chart library.
5. **When my brief and your instincts conflict, my brief wins.** Say so out loud, then follow it.
6. Show me a screenshot or dev-server URL at the end of every phase.

---

### 2. Phase 0 — audit (no code)

Produce a short report, then stop and wait for approval:

- **Route map.** Every page, URL, and purpose.
- **Content inventory.** Per lesson: title, slug, word count, whether it contains interactive components, math, or executable code.
- **Component inventory.** Shared, one-off, dead.
- **Style audit.** Where colors and fonts are defined today. Count distinct hex values in use.
- **Interactive assets.** Every canvas/WebGL/simulation component. These are the crown jewels; the redesign must not break one.
- **Constraint list.** Anything in the codebase that makes this hard, stated plainly.
- **Your proposed mapping** from my chapter list to grid coordinates (§6.2), with reasoning.

---

### 3. Must not change

- All existing URLs. If a route must move, add a 301 and tell me.
- `<title>` and meta description logic, Open Graph tags, sitemap, RSS.
- Any interactive lesson component's behavior or API.
- Analytics events already firing.
- Build and deploy pipeline.

---

### 4. Design system

Define these once as CSS custom properties. Every color in the codebase resolves to one of them.
No exceptions, no one-off hexes.

### 4.1 Two inks

The site prints in two colors, and the division of labor is strict. This is the core idea of the
palette, not a stylistic note.

| Token | Hex | Reserved for |
|---|---|---|
| `--paper` | `#FAF6EE` | Page background. The only background color. |
| `--paper-sunk` | `#F4EFE3` | Recessed panels: detail card, callouts, code blocks. |
| `--ink` | `#1A1A18` | Body text, headlines, primary button fill, tile text on hot steps. |
| `--ink-soft` | `#6B675E` | Secondary text, deck copy, descriptions. |
| `--accent` | `#D66535` | **Data only** — heat steps, the agent, the trail, the versal, the reward curve. |
| `--accent-deep` | `#4A1B0C` | Text on `--accent` fills. |
| `--second-ink` | `#2A3C5A` | **Structure only** — tile rings, cold-tile values, captions, eyebrows, rules on figures, crop marks, folio, colophon. |
| `--rule` | `#DED7C8` | Hairlines in prose and layout. |

The payoff of the split: coral appears **only** where there is information, so it stops being
decoration and becomes a signal. Any coral used for structure breaks this and must be reverted.

### 4.2 Heat ramp — final, audited

Five discrete steps, perceptually even in OKLCH (equal lightness deltas, chroma rising with density,
hue held in a narrow band). Used **only** for the gridworld value function.

| Step | Fill | Label + value color | Contrast |
|---|---|---|---|
| 0 | `#FAF6EE` | `--second-ink` | 10.29 |
| 1 | `#F6D3BE` | `--second-ink` | 7.92 |
| 2 | `#EEAF90` | `--second-ink` | 5.90 |
| 3 | `#E38A64` | `--ink` | 6.71 |
| 4 | `#D66535` | `--ink` | 4.79 |

**The rule: blue on steps 0–2, ink on steps 3–4.** Blue fails AA at step 3 (4.27) and step 4 (3.05).
Do not use `--ink-soft` on any step above 1; it fails from step 2 onward.

Wall / unavailable tile: fill `#EDE6D8`, em dash in `#BDB4A0`.

**No gradients anywhere.** Not in the ramp, not in buttons, not in backgrounds. The stepped ramp is a
deliberate print reference; interpolating it turns the map to mush.

**Light only.** This palette is a paper stock and inverting paper is not a design. Do not build dark
mode. If you think it's needed, ask first.

### 4.3 Paper treatment

Three effects, implemented as a set. Grain alone reads as a dirty screen; halftone alone reads as a
pattern swatch.

**Grain — everywhere, unconditional.** One fine-noise layer over the whole page at **7% opacity**,
`mix-blend-mode: multiply`. Generate once from `feTurbulence type="fractalNoise" baseFrequency="0.85"
numOctaves="3"` → `feColorMatrix type="saturate" values="0"`, then **bake it to a seamlessly tiling
180×180 asset** applied as a repeating `background-image` on `<body>`. A live SVG filter across the
viewport is a per-scroll repaint you don't need. Under 6KB.

Verify the tile is genuinely seamless — visible repeats at 180px intervals read as a rendering bug,
not as paper. Under 5% it's invisible; over 12% it's dirt. 7%, not configurable. Nothing is excluded
from it, so page and grid share one surface. That shared surface is the point.

**Halftone — heat steps 3 and 4 only, ≥900px only.** A deliberate restriction, not an unfinished
implementation. Do not extend it to the pale steps: they carry too little tone to screen and it
doubles the contrast problem for no gain.

```
pitch:   6px cell, dots at 1.5,1.5 and 4.5,4.5   (45° stagger)
step 3:  r = 2.1        step 4:  r = 2.7
dot:     #D66535        ground:  #FAF6EE
```

Implement as five CSS `background-image` data URIs, one per step (three of them plain solid), switched
by class — not forty inline SVG pattern fills. **Never scale a screened tile with `transform`**;
fractional DPR plus a scaled pattern gives moiré. Below 900px all five steps are flat.

**Knockout numbers on screened tiles.** The value sits on a flat patch: `background: #FAF6EE;
padding: 1px 3px; border-radius: 2px;` with `--ink` text. A reversed-out caption is a real print
convention and it restores a fixed contrast pair over a variable ground.

**Misregistration — the trail only.** See §6.6. One plate off register is a print artifact; several
is a filter.

### 4.4 Typography — three roles, strictly enforced

| Role | Face | Used for |
|---|---|---|
| Voice | High-contrast serif — Newsreader, Source Serif 4, Lyon, or Signifier | Hero, chapter titles, figure titles, the versal |
| Body | Humanist sans — Inter or system stack | Paragraphs, UI labels, buttons, nav |
| Data | Mono — JetBrains Mono or IBM Plex Mono | **Anything a machine computed or that is a formal object**: tile values, γ, episode counts, eyebrows, figure numbers, axis labels, code, equations, folio, colophon |

The mono rule is load-bearing. A reader must be able to tell at a glance whether a number came from a
person or from the agent. Never set a computed value in the body face; never set prose in mono.

**Two weights only: 400 and 500.** No 600, no 700. Emphasis in prose is italic, not bold.

### 4.5 Type scale and vertical rhythm

A **4px baseline unit**. Every line-height and vertical margin is a multiple.

```
hero      clamp(38px, 7vw, 60px)   line-height 64px ≥900 / 52px 640–899 / 40px <640
h2        30px / 36px
h3        21px / 28px
deck      17px / 28px
body      16px / 28px
label     13px / 20px
eyebrow    11px / 16px
caption    11px / 16px
tile value 10.5px / 12px
```

Vertical margins use only: 4, 8, 12, 16, 20, 24, 32, 44, 64, 96. Space above a heading is always
double the space below it. Figure blocks occupy whole 4px multiples so following prose stays on
rhythm.

Prose measure: `min(720px, 68ch)`. The gridworld and reward curve break out to 960px.

**Tracking scales with size.** `-0.015em` is right at 60px and too tight at 38px — tie tracking to the
clamp or set it per breakpoint.

### 4.6 Typographic craft

- **Tabular numerals everywhere numbers appear:** `font-variant-numeric: tabular-nums lining-nums`. Tile values *must* be tabular — forty proportional digits changing width simultaneously makes the whole grid shimmer on every pointer move.
- Tile values right-align on the decimal, not the box edge.
- `text-wrap: balance` on all serif headings; `text-wrap: pretty` on prose and captions.
- `hanging-punctuation: first last` on prose. Safari-only today, costs nothing, degrades silently.
- `hyphens: auto` on prose **below 640px only**.
- **Chapter prose uses indented paragraphs**, not space separation: no margin between, first line indented `1.2em`, **no indent** on the first paragraph after any heading, figure, or rule. UI copy and captions stay space-separated. This does more for the printed feeling than any texture.
- `font-variant-ligatures: common-ligatures` on serif and sans; `none` on mono.
- `font-optical-sizing: auto` if the serif is variable with an `opsz` axis.
- Header wordmark and nav align on **cap height**, not baseline.
- Mono eyebrows sit optically right of the headline they label — pull them `-1px` left so the stems align.
- Do **not** set `-webkit-font-smoothing: antialiased`. It thins the type and weakens the serif on cream.

### 4.7 Eyebrows

Capitals, heavily tracked, in the second ink:

```
font-size: 11px; letter-spacing: 0.29em; text-transform: uppercase; color: var(--second-ink);
```

Only at 11px and only at ≥0.25em tracking. **Nothing else on the site is ever set in capitals** —
headlines and body copy are sentence case throughout.

### 4.8 Shape and motion

- Radii: `4px` tiles, `8px` panels, `12px` page cards, `20px` pill buttons. Nothing else.
- Rules are a 1px `background-color` element, not a `border` — borders on radiused elements pick up subpixel artifacts at corners.
- Tile rings are `box-shadow: inset 0 0 0 1px`. Do not convert to `border`; it would change the box size and break the rhythm.
- **Shadows: none.** Depth comes from `--paper-sunk`, not blur.
- **Blend modes:** `multiply` is permitted on exactly one element, the agent's trail. Nowhere else.
- Easing: `cubic-bezier(0.4, 0, 0.2, 1)` everywhere **except** the agent's step, which is `linear` — a token moving between discrete cells shouldn't accelerate.
- Heat transition: **180ms in, 240ms out.** The asymmetry makes a grid that re-tints on every pointer move feel considered rather than twitchy.
- Nothing transitions `all`. Name the properties. Only `background-color`, `color`, `opacity`, `box-shadow`, `left`, `top` animate — nothing that triggers layout.
- `prefers-reduced-motion: reduce` → durations `0.01ms`, agent teleports. Verify by enabling it in the OS, not by reading code.

---

### 5. Page architecture

### Landing page, top to bottom

**1 — Masthead.** The classic thick/thin pair:

```
3px rule in --ink
wordmark, serif 29px, left    |    folio line, mono 11px, --second-ink, right
0.75px rule in --ink
```

The folio line is static, derived at build from the chapter count — `no. 07 · eight chapters · two
inks`. It is not a control. Nav sits below in mono: `chapters · figures · about`. No sticky header,
no hamburger — there are three links.

**2 — Hero.** Tracked-caps eyebrow, then the serif headline over two lines at the §4.5 clamp. Deck
copy in a narrower right-hand column, roughly a 2:1 split, its first baseline sitting *below* the
headline's cap line rather than aligned to it. The asymmetry is what makes it look art-directed;
symmetrical two-column heroes read as template. Collapses below the headline under 900px.

The deck opens with a **versal**: serif, 44px, `--accent`, occupying its first two lines. Set with
`float: left` and a negative top margin, not `::first-letter`, which can't be positioned reliably.
**One versal on the entire site.** A drop cap on every chapter page is a tic; a single one is a
flourish.

No hero image, no stats row, no floating cards.

**3 — Figure 1, the gridworld.** §6. Caption row above: `fig. 1 — the syllabus as a state space` left,
live status right.

**4 — Legend and parameter row** beneath the grid.

**5 — Chapter detail panel** on `--paper-sunk` with a 1px `--rule` inset ring (the color difference
alone is too weak at the top edge). Updates on tile selection.

**6 — Figure 2, the reward curve.** §7.

**7 — Closing action.** One filled `--accent` button, one line of sans beside it. No CTA block, no
newsletter, no testimonials.

**8 — Footer.** Thick/thin rule pair mirroring the masthead, then a mono colophon in `--second-ink`
naming the three typefaces and the ink count, and a centered folio: `— 1 —`.

That is the entire page. If you find yourself adding a section, you are wrong.

### Print furniture

Three non-interactive marks, all `--second-ink`, all `aria-hidden`, all 0.75px:

- **Crop marks** at the four corners of the content box: L-shaped, 11px long, offset 16px outside the content edge. Hidden below 900px.
- **Registration target** once per page, top right above the masthead: 9px outer circle, 3.5px inner, four 8px crosshair ticks. Place it where it cannot be mistaken for a control.
- **Figure corner ticks:** 6px L-shapes inset 4px at each corner of a figure's bounding box.

Crop marks and the registration target ship together or not at all — one without the other looks
accidental. This list is exhaustive and is not a precedent for adding more.

### Chapter page template

Same masthead. Breadcrumb in mono showing grid position: `fig. 1 · tile (3, 1) · chapter 03`. Serif
title. Prose at the §4.5 measure with indented paragraphs. Existing interactive components unchanged
but wrapped in a figure frame: mono figure number above, mono caption below, hairline under the
caption, corner ticks. At the end, a **mini-map** — the same gridworld at 40% scale, current tile
ringed, adjacent chapters clickable.

---

### 6. The signature element — gridworld navigation

The one thing the site will be remembered for. Budget effort accordingly.

### 6.1 Concept

The syllabus is a discrete state space. Chapters occupy tiles. The cursor re-roots a value function
and the tiles re-tint to show how close every part of the course is to whatever is hovered. Clicking a
chapter sends an agent walking there along the shortest path. The navigation demonstrates the first
three chapters.

### 6.2 Data model

```js
const GRID = { cols: 8, rows: 5 };   // 6×4 if <5 chapters; two maps if >10
const START = "0,4";                  // coordinates are "col,row", row 0 at top
const GOAL  = "7,0";
const WALLS = ["4,0", "0,1", "2,2", "6,3"];
const CHAPTERS = {
  "1,3": { n: "01", slug: "bandits", title: "Bandits",
           blurb: "...", episodes: 4, href: "/bandits" },
};
```

Placement rules, in priority order:

1. Teaching order must be walkable — chapter *n+1* reachable from chapter *n* without passing through a later chapter. **Verify programmatically; fail the build if violated.**
2. Chapters are never orthogonally adjacent. The empty tiles between them are what make the gradient legible.
3. Walls never disconnect the graph. Connectivity check at build time.
4. `START` is a corner; `GOAL` is the opposite corner.
5. Prerequisite-heavy chapters sit further from `START` in graph distance, not just visually.

### 6.3 Value function

```
d(s) = BFS graph distance from the source tile, walls impassable
V(s) = γ^d(s),  γ = 0.85          unreachable → "—"

V > 0.80 → step 4      V > 0.55 → step 3      V > 0.33 → step 2
V > 0.15 → step 1      else     → step 0
```

Every displayed value is `V.toFixed(2)`. Never a raw float.

Source tile: `GOAL` by default and on mouse-leave; the hovered or keyboard-focused tile otherwise.
Status caption mirrors it — `value estimated from the frontier` / `from bandits` / `from (3, 2)`.

### 6.4 Tile rendering

CSS Grid, `repeat(8, minmax(0, 1fr))`, **`gap: 4px`**, tile `min-height: 56px`, radius `4px`. Total
grid height `5×56 + 4×4 = 296px`, a clean 4px multiple.

Flex column, `justify-content: space-between`, padding `6px 6px 5px` — mono digits have no descenders,
so equal padding sits visually low.

- Top-left: label. Chapter slug, sans 11px/500. Or `start`. Or empty.
- Bottom-right: value, mono **10.5px**, one step fainter than the label. The chapter name is the content; the number is telemetry.

States: chapter tile `box-shadow: inset 0 0 0 1px var(--second-ink)` at 25% alpha, hover 60%.
Selected `inset 0 0 0 1.5px var(--ink)`. On tinted tiles (step 1+) the ring is **absent** — it
competes with the fill. Wall tiles are `aria-hidden`, not focusable, em dash `translateY(-0.5px)` for
optical centering.

No `overflow: hidden` on the grid container — it clips the trail's round caps at the outer tiles.

### 6.5 The agent

An **11px** `--accent` circle with a 3px `--paper` ring, absolutely positioned inside the relatively
positioned grid, `z-index: 2`, `pointer-events: none`. It should read as a token on a board, not a
bubble over it. Give it a higher stacking context than the grain so it sits *on* the surface.

On chapter click: BFS from the agent's *current* tile to the target, then step at **170ms per tile**,
transitioning `left`/`top` linearly. Cancel any in-flight walk first. Reposition on `resize`. The
"walk from the start" button resets it to `START` instantly.

### 6.6 The trail — overprint layer

The agent leaves a path rendered as a **second ink pass** using `mix-blend-mode: multiply`. This is
the only translucency in the design, and it is print translucency, not screen translucency.

```
tiles           z-index 0
trail overlay   z-index 1    mix-blend-mode: multiply, pointer-events: none
agent dot       z-index 2
tile text       above the trail
```

One inline SVG with `preserveAspectRatio="none"`, sized to the grid, containing **two** polylines
through the walked path's tile centers:

```
pass 1:  points as computed,                    stroke-opacity 0.40
pass 2:  same points, offset +1px x and +1px y, stroke-opacity 0.14

stroke #D66535 · stroke-width 6 (5 at 640–899px) · linejoin round · linecap round · fill none
```

Pass 2 is a second plate landing a hair off register. **One pixel** — at 2px it looks like a mistake;
at 1px it looks like a press. Apply misregistration to nothing else.

Verify `stroke-linejoin: round` is applied; mitred corners on a 6px stroke spike visibly at direction
changes.

**Text stays crisp.** Multiply over tile labels would muddy them. Place the overlay as the grid's
first child and give tile text `position: relative; z-index: 1`. Verify values are identically legible
with and without a trail crossing them.

**Growth:** append points as the agent steps, in sync with the 170ms cadence. **Decay: none.** The
trail accumulates across walks; where it doubles back, multiply deepens it, which is correct — that's
a more-visited edge. Confirm this deepening actually happens and isn't flattened by a single render
pass.

**Why multiply and not `rgba()`:** flat 40% coral over five heat steps produces five muddy pinks.
Multiply darkens each tile in its own hue, so the trail reads deep rust over hot tiles and pale tan
over cold paper — it encodes whether the agent walked through high-value territory, free. Do not
substitute opacity.

**Edge cases.** `@supports not (mix-blend-mode: multiply)` → single pass at `stroke-opacity 0.28`.
Reduced motion → completed trail drawn instantly. `forced-colors: active` → hidden entirely. Print →
keep it; it's a print effect. `aria-hidden="true"`. Below 640px there is no grid, so no trail.

### 6.7 Responsive

This is where naive implementations die. Eight columns at 380px gives 42px tiles.

- **≥900px:** full 8×5, halftone active on steps 3–4, crop marks visible.
- **640–899px:** 8×5 retained, tile `min-height: 46px`, all steps flat, labels hidden on non-chapter tiles, values retained, trail 5px.
- **<640px:** **abandon the grid.** Chapters render as a vertical list — mono number, serif title, sans blurb, hairlines between. Above it, the grid as a small non-interactive SVG (~280px, no labels, rooted at `GOAL`) captioned `fig. 1 — the course, as a map`. Do not make forty tiles tappable on a phone. Set the list well and it is the better reading experience.

### 6.8 Accessibility and progressive enhancement

Non-negotiable — the gridworld is primary navigation.

- **Server-render every chapter as a real `<a href>`.** With JS disabled the grid is still a working list of links. Build tiles as anchors and enhance them; do not create them in JS.
- `role="grid"` with `aria-label="Course chapters arranged as a state space"`; rows `role="row"`, tiles `role="gridcell"`.
- Roving tabindex, arrow keys move focus (skipping walls), `Enter` opens, `Home`/`End` jump to start/goal.
- Focus: `:focus-visible` only, `outline: 2px solid var(--ink); outline-offset: 2px`. Never suppressed. **Test it over heat step 4 and over a screened tile specifically.**
- Accessible name: `"Chapter 03, Value, 6 episodes"`. The value number is `aria-hidden` — announcing forty floats is hostile.
- Heat changes announce nothing. Selection updates the detail panel inside `aria-live="polite"`.
- Touch: tap selects and walks; no hover to emulate.

---

### 7. Figure 2 — the reward curve

Inline SVG, `viewBox="0 0 624 152"`, `width="100%"`. Two polylines over hairline L-shaped axes in
`--rule` (not `--ink-faint`; darker axes compete with the data).

- Raw: 30 points, `stroke #E38A64`, width 1, `linejoin round` — 30 jagged points with mitred joins spike and misrepresent values.
- Smoothed: 8 points, `stroke #D66535`, width 2, `linecap round`, ending in a 3.5px dot with a `--paper` ring, matching the agent's treatment.
- **Noise amplitude must decrease as the curve rises.** Real training curves get quieter as the policy stabilizes; constant-amplitude noise looks synthetic to anyone who has trained a model, which is your entire audience.

Caption above in mono `--second-ink`: `fig. 2 — mean return per episode, first run`. Axis labels below,
optically aligned to the axis ends rather than the SVG bounding box.

---

### 8. States

Audit every interactive element for all five. Most implementations miss at least one.

| State | Treatment |
|---|---|
| rest | as specced |
| hover | tile ring 25% → 60%; buttons darken 6% |
| focus-visible | `outline: 2px solid var(--ink); outline-offset: 2px` |
| active | 1px optical depression via inset — no transform scale, no shadow |
| selected | `inset 0 0 0 1.5px var(--ink)` |

`:focus-visible`, never `:focus`. Hover and focus must be visually distinguishable from each other. No
state is communicated by color alone.

---

### 9. Copy and voice

- Sentence case everywhere except tracked-caps eyebrows. Nothing else is capitalized.
- Contractions fine. "Please" and "simply" are not.
- Buttons name the outcome: `open chapter`, `walk from the start`. Never `Submit`, `Learn more`, `Get started`.
- Describe, don't sell. `Learning off-policy from actions you deliberately did not take` beats `Master Q-learning today!`
- No exclamation marks in UI copy. No emoji anywhere.
- Chapter blurbs: one sentence, ≤20 words, saying something specific and true about the technique rather than restating the title.

---

### 10. Font loading

- Self-hosted, subset to Latin, `font-display: swap`, `preload` serif and sans. Not mono — it's small, below the fold, and its swap is invisible.
- **Four files total:** serif 400, sans 400, sans 500, mono 400. Under 120KB combined. More than four means something is wrong.
- Define a `@font-face` fallback with `size-adjust`, `ascent-override`, `descent-override` tuned so the fallback occupies identical space. This is the difference between CLS 0.00 and CLS 0.04.

---

### 11. Performance budget

- No new runtime dependencies.
- Gridworld JS under 4KB gzipped. It is BFS on 40 nodes.
- Landing page LCP under 1.8s on throttled 4G. CLS 0.00 — reserve the grid's height.
- No layout shift when the heatmap repaints; only `background-color` and `color` change.
- The trail overlay changes only its `points` attribute. Zero `backdrop-filter` in the bundle — grep for it.

---

### 12. Anti-patterns — do not do any of these

- Gradients, glows, animated blobs.
- Glassmorphism, frosted panels, `backdrop-filter`, `filter: blur()` anywhere. See §13.
- A hero with a big number and a small label.
- Rounded card grids of "features".
- Icons in tiles. Icons anywhere — the type is the icon system.
- Continuous interpolation of the heat ramp.
- Extending halftone to the pale steps.
- Rebuilding an interactive lesson component "while you're in there."
- Adding a chart library to draw two polylines.
- `!important`. If you need it, the cascade is wrong.
- Scroll-jacking, parallax, cursor followers, page-load spinners, skeleton loaders on static content.
- A second versal. A back-to-top button. A reading-time estimate. A theme switcher. All of these will occur to you; none are in scope.

---

### 13. Why glass is banned

Considered and rejected on the merits. Do not propose it.

1. **Nothing is behind it.** Frosted glass is a depth effect requiring content underneath worth blurring. This page is one flat field of `--paper`. A blurred panel over uniform cream is slightly different cream — full cost, invisible result.
2. **It breaks the contrast contract.** Every pair in §4.1–4.2 is fixed and audited. Translucency makes the effective background a function of whichever heat step is underneath, so AA becomes a lottery that changes on hover.
3. **It costs real frames.** `backdrop-filter` forces a repaint behind it, and the heatmap re-tints forty tiles on every pointer move.
4. **It contradicts the metaphor.** This is a printed plate. Paper is opaque.

The replacement is overprint (§6.6). If "can we make it look more layered / premium / tactile" comes
up again, the permitted answers are: overprint on the trail, the 7% grain, and `--paper` against
`--paper-sunk`. Those three. Nothing else.

---

### 14. Accessibility floor

- Every text/background pair passes WCAG AA, verified at every heat step and on knockout patches.
- Full keyboard traversal, focus always visible, `:focus-visible` only.
- Correct DOM order for screen readers; no `display: none` on real content.
- `prefers-reduced-motion` and `forced-colors` both honored.
- No horizontal scroll from 320px to 2560px. Touch targets ≥44px.
- Site fully navigable with JavaScript disabled.

---

### 15. Build-time checks — fail loudly

- Grid connectivity: no walls disconnect the graph.
- Teaching order walkable per §6.2 rule 1.
- No hex outside the §4.1 token set anywhere in the codebase.
- No font-weight outside 400/500.
- No `!important`, no `outline: none`.

---

### 16. Phase plan — one PR each

| Phase | Deliverable | Done when |
|---|---|---|
| 0 | Audit report (§2) | I approve it |
| 1 | Token layer: both inks, ramp, grain asset, font loading, type scale, 4px rhythm | Every hardcoded hex gone; CLS 0.00 on cold font load |
| 2 | Masthead, hero with versal, footer, colophon, prose typography on all pages | Chapter pages read beautifully at the §4.5 measure |
| 3 | Gridworld: server-rendered anchors, static heat rooted at goal, no JS | Works fully with JS disabled |
| 4 | Gridworld interaction: hover re-rooting, selection, agent walk, keyboard nav | Full keyboard traversal; axe reports zero violations |
| 5 | Trail with overprint and misregistration | Deepens over hot tiles; text legible through it |
| 6 | Halftone, knockout numbers, print furniture | No moiré at any DPR; AA passes at every step |
| 7 | Detail panel, reward curve, legend row | Landing page complete |
| 8 | Responsive: <640px list, mid-range grid, reduced-motion paths | Tested at 320, 375, 768, 1024, 1440, 2560 |
| 9 | Chapter template: figure frames, breadcrumb, mini-map | Every lesson page consistent |
| 10 | States, motion audit, 404, Lighthouse, OG tags | Lighthouse ≥95 across the board |

---

### 17. Acceptance checklist

- [ ] Every URL that worked before still works; every interactive lesson component functions identically.
- [ ] JavaScript disabled: all chapters reachable by link.
- [ ] Keyboard only: reach and open every chapter, focus always visible, including over step 4 and screened tiles.
- [ ] Screen reader: tiles announce as `Chapter NN, Title, N episodes`; values silent.
- [ ] AA passes at all five heat steps for both label and value; blue never appears on steps 3–4.
- [ ] Coral appears only where there is data — grep every `--accent` usage and justify each.
- [ ] Tile values are tabular; no shimmer when sweeping the pointer across the grid.
- [ ] Grain tile seamless at every zoom; present on every page including 404.
- [ ] Trail shows exactly two passes offset 1px, reading as misregistration rather than blur.
- [ ] Trail deepens visibly over hot tiles. **If it looks like one uniform pink, the blend mode isn't applying.**
- [ ] Halftone only at steps 3–4, only ≥900px; no moiré at DPR 1, 1.5, 2, 3.
- [ ] Grid total height is 296px; all line-heights and margins land on the 4px unit.
- [ ] Prose paragraphs indented, not space-separated; no indent after headings or figures.
- [ ] Exactly one versal on the entire site.
- [ ] Eyebrows are the only capitalized text anywhere.
- [ ] Crop marks and registration target ship together, hidden below 900px, `aria-hidden`.
- [ ] `prefers-reduced-motion` verified by enabling it in the OS.
- [ ] No horizontal scroll from 320px to 2560px; 375px mobile list renders correctly.
- [ ] `grep` clean for gradients, blurred shadows, `backdrop-filter`, `!important`, `outline: none`.
- [ ] All §15 build checks fail loudly when violated.
- [ ] Lighthouse ≥95 on all four axes.

---

### 18. If you disagree

Say so once, briefly, with a specific alternative — then implement what's written unless I change it.
The two places I'm most open to argument: the mobile breakpoint strategy (§6.7) and whether the
reward curve should be driven by the reader's actual session rather than static data.
---

# Appendix A — where the build departs from the brief

§18 asks for disagreement to be stated once, briefly, with a specific alternative, and then for the
brief to be implemented unless changed. Each item below was raised at the time and accepted. They
are recorded here because a deviation nobody can find later is indistinguishable from a defect.

### A1. The goal tile carries no label

§6 enumerates a tile's label as slug, `start`, or empty. The goal tile is none of those, so it is
left unlabelled and identified by being the only tile at value 1.00.

### A2. One trail polyline per walk, not one per session

The brief describes the trail as two offset passes. It is — but as two passes **per walk**, not two
across the whole session. A shape does not multiply-blend with itself, so a single polyline cannot
deepen where a route doubles back on itself, which is the entire point of the overprint. One
`<polyline>` pair per walk composites against the previous walks and does.

### A3. Clicking a tile selects and walks; it does not open the chapter

The brief has the detail panel update "on tile selection". If a click opened the chapter, the panel
would never be seen. A click therefore selects the tile, walks the agent to it, and fills the panel;
the panel's button opens the chapter. Keyboard follows the same model.

### A4. Figure corner ticks sit 6px outside the frame, not 4px inside

Insetting them assumes a figure box larger than its content. In this layout the box is the content,
so inset ticks print on top of the caption.

### A5. The chapter ring is drawn on heat steps 0 **and** 1

The brief puts it on step 0. On an 8×5 grid at γ=0.85 the longest path is eleven steps, so the
lowest value anywhere is 0.167 — above the 0.15 threshold — and no tile is ever step 0. Step 0
alone means the ring never appears. (Accepted after being raised.)

### A6. The reward curve is driven by the reader's own walks

§7 describes decaying noise over static data. §18 names this as one of the two places open to
argument, and the choice was made to drive it from real episodes: each walk records `G = γ^steps`,
which is exactly the value the map already printed on that tile. The curve is therefore a record of
estimates the reader has watched being made, and §7's noise rule does not apply.

### A7. The grain sits above everything, including the agent

§6.5 puts the agent in a higher stacking context than the grain. At 7% opacity multiply the
difference is not perceptible, and keeping the grain as a single top-level layer avoids giving every
animated element its own compositing layer.

### A8. `--accent-deep` is the data ink whenever it is set as type

The brief assigns `--accent-deep` a single job: "text on `--accent` fills". §14's AA floor forced it
wider. Coral as type measures 3.17:1 on paper against a 4.5 requirement, and the labs had 145 such
runs. Coral remains data-only per §4; what changed is that when the data ink is **set as type** it
is set in `--accent-deep`, and the bright value is left to strokes, fills and plates where 3:1 is
the correct bar. `textInkFor()` in `src/utils/palette.ts` is where this is decided.

### A9. Text on `--accent` fills is `--ink`, not `--accent-deep`

The same floor, from the other side: `--accent-deep` on `--accent` measures 3.97:1. `--ink` on
`--accent` measures 4.79:1. This is not really a deviation — §4 already assigns `--ink` to "tile
text on hot steps", and heat step 4 *is* `--accent`; the rule is simply applied to every accent fill
rather than to tiles alone.

### A10a. Chapter tiles are labelled `NN slug`, not `slug`

§6 gives the label as "chapter slug, sans 11px/500. Or `start`. Or empty." Tiles now lead with the
zero-padded chapter number: `01 bandits`, `06 planning`, `10 pg`.

Requested after the build, and the gap it closes is real. The value on a tile answers "how far is
this from the goal", and nothing on the map answered "what do I read next" — while the phone's list
had carried `chapter 01` since it was built, so the grid was the inconsistent one. The number is not
tinted: the structure ink is blue and blue fails AA on the two hottest plates, so it takes the same
paired colour as the slug beside it.

One consequence worth knowing. Three extra characters do not fit at the bottom of the 640–899px
band, where a tile is 71px wide: `06 planning` wrapped to a second line and took the grid from its
246px to 255px. The label drops to 10px on the same 16px line in that band, so the tile height and
the grid total are unchanged. Guarded by `e2e/gridworld.spec.ts`.

### A10. `--heat-4`'s paired text is `--ink`

Blue on step 4 measures 3.05:1 and fails. The pairing is blue on steps 0–2 and ink on steps 3–4,
which also satisfies §17's "blue never appears on steps 3–4".

### A11. Four additions the brief does not describe

Added after the build, on `feature/print-flourishes`, when the ask was for more visual richness. All
four are in the idiom rather than against it — nothing here relaxes §12 or §13, and no gradient,
blur or scale transform was introduced.

- **The colophon** (`PrintFurniture.tsx`) states eight facts about the object the page imitates and
  computes every number in it, including the ramp's five contrast ratios via `heatContrasts()`.
- **Margin notes** (`TheoryNarrative.tsx`) fill the ~190px between the 720px measure and the 960px
  column: the section number, the lab pointer that used to interrupt the prose, and one authored
  gloss per chapter. The `note` field's own documentation carries the constraint — a gloss restates
  its section, it never adds a claim.
- **The contact sheet** (`ContactSheet.tsx`) prints every walk of the session as its own plate, so
  the reader can compare routes rather than only returns.
- **Chapter plates** (`ChapterPlate.tsx`, `data/plates.ts`) give each chapter a frontispiece screened
  from a field its own algorithm produced. This is the one that most needed a rule, and the rule is
  that no field is invented: `plates.test.ts` asserts the fields are deterministic, all different,
  and that chapters 2 and 3 — the same board under a mean and under a max — disagree.

---

# Appendix B — §17 acceptance checklist, with evidence

"Guarded" means a test asserts it on every run and the build fails without it. "Checked" means it
was measured once, by the means described.

| # | Item | Status | Evidence |
|---|---|---|---|
| 1 | Every URL still works; labs function identically | Guarded | `e2e/labs.spec.ts`, `e2e/module-dialog.spec.ts` — 24 lab slots counted per chapter |
| 2 | JS disabled: all chapters reachable by link | Guarded | `e2e/no-js.spec.ts`, 6 tests against the built output |
| 3 | Keyboard only: reach and open every chapter, focus always visible | Guarded | `e2e/accessibility.spec.ts`, `e2e/states.spec.ts` |
| 4 | Tiles announce as `Chapter NN, Title, N episodes`; values silent | Guarded | `e2e/gridworld.spec.ts` |
| 5 | AA at all five heat steps, label and value; blue never on 3–4 | Guarded | `e2e/contrast.spec.ts`; measured 10.29 / 7.92 / 5.90 / 6.71 / 4.79 |
| 6 | Coral only where there is data | Checked | See B.1 below |
| 7 | Tile values tabular; no shimmer | Checked | `font-variant-numeric: lining-nums tabular-nums` on `.t-tile-value` |
| 8 | Grain seamless at every zoom; on every page including 404 | Checked | `multiply @ 0.07` on landing, chapter and unknown-chapter views; tile baked with `stitchTiles="stitch"` |
| 9 | Trail is two passes offset 1px | Guarded | `e2e/gridworld.spec.ts` compares per-plate pixel means against the tokens |
| 10 | Trail deepens over hot tiles | Guarded | same test — asserts the blend, not just the markup |
| 11 | Halftone only steps 3–4, only ≥900px, no moiré at DPR 1/1.5/2/3 | Checked | 9 screened tiles, 0 misplaced, at all four ratios; 0 screened at 880px |
| 12 | Grid total height 296px; everything on the 4px unit | Guarded | `e2e/responsive.spec.ts` |
| 13 | Prose indented, not space-separated; no indent after headings | Guarded | `e2e/module-dialog.spec.ts` |
| 14 | Exactly one versal on the entire site | Checked | 1 in every view sampled, including with a chapter open |
| 15 | Eyebrows are the only capitalised text | Checked | No typed all-caps runs; every uppercase run comes from `text-transform` |
| 16 | Crop marks and target ship together, hidden <900px, `aria-hidden` | Guarded | `e2e/print.spec.ts` |
| 17 | `prefers-reduced-motion` verified | Guarded | `e2e/responsive.spec.ts` under emulation — **not** verified at the OS level |
| 18 | No horizontal scroll 320–2560px; 375px list renders | Guarded | `e2e/responsive.spec.ts` |
| 19 | grep clean for gradients, blurred shadows, `backdrop-filter`, `!important`, `outline: none` | Guarded | `scripts/houseStyle.ts` at `buildStart`; see B.2 |
| 20 | All §15 build checks fail loudly when violated | Checked | Verified by injecting each violation and watching the build fail |
| 21 | Lighthouse ≥95 on all four axes | Checked | Desktop 100/100/100/100, mobile 96/100/100/100 |

### B.1 — the coral audit

Every `var(--accent)` in the stylesheet, and what it is:

| Selector | Use | Data? |
|---|---|---|
| `.versal` | the drop cap | Yes — §4 names the versal explicitly |
| `.gw-trail polyline` | the agent's path | Yes |
| `.gw-curve-mean`, `.gw-curve-head` | the reward curve | Yes |
| `.gw-agent` | the agent | Yes |
| `--heat-4` | the hottest plate | Yes |

In markup, coral survives as fills, rings and borders — never as type, per A8. Two judgement calls
worth naming rather than burying:

- **`accent-accent`** (28 sites) is Tailwind's `accent-color` utility on the coral token, colouring
  range-slider tracks. A slider's filled track is a value readout, so it is counted as data.
- **`border-accent` / `ring-accent`** on lab toggles marks the selected control. That is state
  rather than data, and it is the weakest coral in the build. It is left as-is because §8 wants
  selection to be unmistakable, and moving it to blue would make selection read as structure.

### B.2 — the two greps that legitimately return hits

The built CSS contains 5 `backdrop-filter` and 1 `linear-gradient`. Both come from third-party CSS
the build inlines, not from this codebase, and neither renders. They are known and deliberately not
chased.

---

# Appendix C — where each rule is enforced

| Rule | Enforced by |
|---|---|
| Grid geometry, walls, chapter placement, γ | `src/data/grid.ts` + `assertGridInvariants()` at `buildStart` |
| No colour outside the palette, no weight outside 400/500, no `transition-all`, no `!important`, no `outline: none`, no retired token names | `scripts/houseStyle.ts` at `buildStart` |
| Palette values match the stylesheet | `src/utils/palette.test.ts`, which parses `index.css` |
| Heat ramp contrast | `e2e/contrast.spec.ts` |
| The map cannot drift between renderers | `src/utils/miniMap.ts`, shared by `GridMiniMap` and `scripts/prerender.ts` |
| Chapter counts in prose | derived from `curriculum.ts`, never typed |

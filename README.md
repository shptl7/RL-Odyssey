# RL Odyssey

An interactive visual guide to reinforcement learning, following *Reinforcement Learning: An
Introduction* by Sutton & Barto (2nd edition). Ten curriculum modules, twenty-nine simulation
labs, and a guided theory narrative for each chapter with the maths introduced where it is
motivated rather than listed.

Every lab runs a real algorithm. Nothing on the site is pre-recorded or faked — move a
hyperparameter and the agents retrain in the browser.

## Quick start

```bash
npm install
npm run dev          # http://localhost:5173
```

> **If `npm install` throws `Class extends value undefined is not a constructor or null`,** you are
> on npm 11.19 with Node 26, which is a broken pairing — `npm run <script>` still works, which makes
> it look like something else. Use `corepack pnpm install` instead (corepack ships with Node), and
> invoke local tools directly as `./node_modules/.bin/<tool>` rather than through `npx`.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server with HMR |
| `npm run build` | Typechecks, then builds to `dist/` |
| `npm run preview` | Serves the built output locally, from the root |
| `npm run verify:pages` | Serves `dist/` under its real base path and drives a browser over it¹ |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint over the repo |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | Browser tests (Playwright) |
| `node scripts/favicon.mjs` | Rebuilds the favicon from the palette in `src/index.css` |
| `node scripts/og.mjs` | Regenerates `public/og.png` from the real landing page |

¹ `verify:pages` and `og.mjs` drive a real browser, so they need Playwright's Chromium:
`npx playwright install chromium`. `npm ci` installs the test runner, not the browser.

## Deploying

### GitHub Pages

`.github/workflows/pages.yml` builds and publishes on every push to `main`. The only setup is on
GitHub's side:

**Settings → Pages → Build and deployment → Source: GitHub Actions.**

That is the whole configuration. Nothing in the repository names the site, because nothing needs
to: the workflow works the base path and the canonical origin out from the repository itself, so a
rename or a fork deploys correctly with no edit.

- A project site is served from `/<repo>/`, so the build gets `VITE_BASE=/<repo>/`.
- A user or organisation site — the repository named `<owner>.github.io` — is served from the
  domain root, so it gets `/`.
- `VITE_SITE_URL` is derived the same way, and `absoluteSocialUrls()` in `vite.config.ts` uses it
  to make `og:image` absolute and to add `canonical` and `og:url`. A local build sets neither and
  produces exactly the `index.html` in the repository.

The workflow verifies the artefact under its real base path before uploading it, which is worth a
paragraph of its own.

### Why the base path gets its own check

**A base-path mistake is invisible until it is live.** `npm run preview` serves from the root, so it
passes whether the base is right or wrong, and the first evidence is a blank page on the deployed
URL with four 404s in a console nobody has open.

`npm run verify:pages` mounts `dist/` under whatever base the built `index.html` actually carries —
read out of the artefact, not passed in — and drives Chromium over it: the shell, the fonts, a
chapter through the hash route, a lab chunk under that, KaTeX, the prerendered static pages, and
everything copied from `public/`. It fails on any request that escapes the base path, any 404 and
any page error.

```bash
npm run build && npm run verify:pages
```

> **Building for a subpath on Windows:** set the variable from PowerShell, not Git Bash. MSYS
> rewrites any argument that looks like a POSIX absolute path, so `VITE_BASE=/my-repo/` arrives as
> `/Program Files/Git/my-repo/` and every asset URL in the build is wrong. This is not hypothetical —
> it is how the check above earned its place.
>
> ```powershell
> $env:VITE_BASE = '/my-repo/'; npm run build
> ```

### Any other static host

`dist/` must be served over HTTP — it is not a file you can double-click, because the build is
code-split into an entry chunk plus one chunk per lab and needs a server to fetch them. Netlify,
Vercel, S3, `npm run preview` and GitHub Pages all work. Set `VITE_BASE` only if you are serving
from a subpath.

The prerendered chapter pages reference their assets relatively and are correct either way; it is
`index.html` that needs telling. Nothing else in the build depends on where it is served from,
including the fonts, which live under `src/` precisely so that Vite rewrites their URLs.

### What a visitor actually downloads

Measured on the current build: the landing page is **298 kB raw / 90 kB gzip** of JS and CSS, plus
89.8 kB of self-hosted fonts and a 4.3 kB paper-grain tile — about **185 kB over the wire**.

Everything else is on demand. The labs are 5–13 kB each, the chapter template is its own chunk, the
back-of-book index is another, and KaTeX is 255 kB that only arrives when a formula approaches the
viewport. A visitor who reads one chapter never downloads the labs belonging to the other nine, and
one who reads none never downloads KaTeX at all.

Lighthouse against the built output, measured rather than remembered:

| | Performance | Accessibility | Best practices | SEO |
| --- | --- | --- | --- | --- |
| Desktop | 100 | 100 | 100 | 100 |
| Mobile | 96 | 100 | 100 | 100 |

Cumulative layout shift is 0.00 on both. Desktop LCP is 0.6 s and total blocking time is 0 ms;
mobile LCP is 2.5 s under Lighthouse's throttled profile, which is what holds the mobile
performance score at 96.

## Architecture

```
src/
  rl/           Pure RL core — no React, no DOM. Fully unit-tested.
                  random.ts     Seeded RNG, Gaussian/Gamma/Beta, argmax helpers
                  cliff.ts      Cliff Walking environment (Example 6.6)
                  tabular.ts    Q-Learning, SARSA, Expected SARSA, Double Q
                  nstep.ts      n-step TD on the 19-state walk (Chapter 7)
                  traces.ts     Eligibility traces, forward and backward view
                  gridworld.ts  5x5 DP gridworld (value + policy iteration)
                  maze.ts       Chapter 8 maze layouts (Examples 8.1-8.3)
                  dyna.ts       Dyna-Q / Dyna-Q+, steppable and batch
                  sweeping.ts   Prioritised sweeping against uniform planning (8.4)
                  updates.ts    Expected against sample updates (8.5)
                  trajectory.ts Trajectory sampling against exhaustive sweeps (8.6)
                  mcts.ts       Monte Carlo tree search, checked against exact minimax (8.11)
                  approx.ts     Linear function approximation (Fourier/poly/RBF)
                  baird.ts      Baird's counterexample; semi-gradient, TDC and emphatic TD
                  cartpole.ts   CartPole-v1 dynamics, matching Gymnasium
                  mlp.ts        Small MLP, seeded, for the DQN lab
  hooks/        useCanvas (DPR sizing + resize redraw), useRunLoop, useDeferredCompute,
                ProgressProvider (single source of truth), useDialog (focus trap),
                useModuleRoute (hash routing for chapters, figures and sections),
                useMediaQuery, useGridworldAgent (Figure 1's agent, trail and tile geometry)
  utils/        palette.ts (every colour on the site), miniMap.ts (the map, as data),
                chart.ts (plot primitives), mazeCanvas.ts, anchors.ts (the ids a chapter's
                own parts carry), scroll.ts (reduced-motion aware)
  components/   Page sections + 27 lab components (29 lab slots across modules —
                  BackupTreeVisualizer is reused in three), lazy-loaded per module
  data/         curriculum.ts — module content, formulas, resources
                grid.ts       — the 8x5 map: walls, chapter tiles, BFS, value function
                plates.ts     — each chapter's frontispiece, from its own algorithm
                backIndex.ts  — the index at the back, built from what chapters declare
                theory/       — one guided narrative per chapter
scripts/        Build plugins and generators, all run from vite.config.ts or by hand:
                prerender.ts     — a static page per chapter, KaTeX rendered in Node
                houseStyle.ts    — the design rules that are checkable, checked at build
                verify-pages.mjs — the built artefact, under its real base path
                grain.mjs, halftone.mjs, font-metrics.mjs, favicon.mjs, og.mjs
```

### Two conventions worth knowing

**Simulation logic lives in `src/rl/` as pure functions.** Components call them and hold the
result in state. This keeps the algorithms unit-testable, and it avoids the class of bug where
a simulation runs inside a `setState` updater — React may invoke an updater more than once per
dispatch (it does exactly that under StrictMode), so an impure updater silently double-steps
the simulation.

**Randomness is drawn outside state updaters.** Where an updater needs random numbers, they're
generated in the event handler and passed in, so the updater stays a pure function of its
inputs. `src/rl/random.ts` provides a seeded RNG for anything that needs reproducibility.

## Design system

The site is set as a printed document in two inks, and the rules are not stylistic preference —
most of them are enforced at build time and will fail your build rather than drift.

The authoritative specification is
[`docs/specs/2026-08-08-gridworld-editorial-build-brief.md`](docs/specs/2026-08-08-gridworld-editorial-build-brief.md),
which carries the brief verbatim plus every deviation and a verified acceptance checklist. The short
version:

- **Two inks, strictly divided.** Coral `--accent` is for **data** — the heat plates, the agent, its
  trail, the versal, the reward curve, the marker on a slider. Blue `--second-ink` is for
  **structure** — rings, captions, eyebrows, figure rules, crop marks, the folio, a glossed term.
  Coral used for structure is a bug. When the data ink is set as type it becomes `--accent-deep`,
  because coral as 12px text fails AA; `textInkFor()` in `src/utils/palette.ts` makes that decision
  in one place.
- **Colour lives in exactly two files.** `src/index.css` declares it, `src/utils/palette.ts` mirrors
  it for the canvases, and a test parses the stylesheet to prove they agree. A hex anywhere else
  fails the build.
- **A 4px baseline.** Every line-height is a whole multiple of 4, which is why Figure 1's grid is
  exactly 296px and why a figure dropped into prose leaves the following text where it was.
- **Two font weights, 400 and 500.** No bold, including the browser's: `strong` is pinned to 500,
  because `bolder` against a 400 base resolves to a synthesised 700 the subsets do not ship.
- **Rules, not boxes.** Notes, keys, tables, equations and readouts are set on hairlines with
  nothing behind them. Buttons keep an edge, because a control wants one.
- **Depth comes from paper and hairlines.** Every Tailwind shadow is mapped to `none`; there is no
  `backdrop-filter` and no gradient. `.panel-sunk` and `.panel-lab` are the two recessed surfaces.
- **Ink arrives by soaking, never by moving.** The one motion rule: an arrival animates opacity and
  nothing else — no translate, no scale. `e2e/motion.spec.ts` walks every running animation on a
  chapter and asserts the set of animated properties is exactly `{opacity}`.
- **Typographic marks, not typewriter ones.** No straight apostrophes or quotes in any prose the
  site sets; the unit suite fails on one.
- **Figure 1 is navigation and data at once.** The tile values are a real value function —
  `V(s) = γ^d(s)` by BFS from the goal at γ=0.85 — not decoration. The map's geometry is enforced by
  `assertGridInvariants()`, so a chapter cannot be moved somewhere unreachable.

Run `npm run build` after any visual change: `scripts/houseStyle.ts` checks the palette, the font
weights, `transition-all`, `!important`, suppressed focus rings and retired token names, and reports
the file, the line and the reason.

### Reading apparatus

A chapter is a document, and it carries the furniture one has. Its own contents at the head; a
running head naming the section you are in as you scroll; margin glosses tied to the word they
define; every equation in the chapter summarised at the foot, each citing the section that arrives
at it; and an index at the back of the issue, built from what the chapters declare, whose references
resolve to a chapter or to a section.

Chapters, figures and sections are all addressable: `#/module/td`, `#/module/td/fig/3`,
`#/module/td/sec/1`.

## Testing

Two layers, because they catch different things:

- **`npm test`** — 377 Vitest tests, 254 of them over `src/rl/`. These assert *behaviour*, not just
  types: the optimal Cliff Walking path returns exactly −13; SARSA's online return beats
  Q-Learning's (the signature result of Example 6.6); policy iteration and value iteration converge
  to the same value function; n-step TD is identical to TD(0) at n = 1 and identical to constant-α
  Monte Carlo once n outruns the episode, both written out independently; MCTS never picks a move
  that throws the game away, checked against tic-tac-toe solved exactly by minimax; Dyna-Q+ ends
  ahead of Dyna-Q on both changing mazes of Examples 8.2 and 8.3; Baird's counterexample diverges
  with all three legs of the deadly triad present, stays bounded with any one removed, and stays
  bounded under TDC with none removed. The theory narratives are checked the same way: every figure
  the prose quotes is declared against the constant `src/rl/` owns, so retuning a lab reddens the
  suite rather than quietly falsifying a paragraph.
- **`npm run test:e2e`** — 250 Playwright tests over the real app: routing, dialog focus behaviour,
  progress persistence, the print stylesheet, the motion rule, an accessibility audit (every slider
  and canvas labelled, every grouped toggle exposing `aria-pressed`), contrast measured over every
  text node, and a mobile-overflow check at 390×844.

The e2e layer exists because the unit tests cover the pure core, and historically almost every
bug lived in the components.

## Accessibility

- Every range input has an associated label; every meaningful canvas has a text
  `aria-label` describing its current state.
- The three canvas labs that were pointer-only (learning-curve chart, MDP graph, policy
  landscape) each have a keyboard path — focus the canvas and use the arrow keys.
- Manual-control labs (CartPole, MountainCar) have on-screen press-and-hold buttons, so they
  work on touch as well as with arrow keys.
- Dialogs trap focus, close on Escape, lock background scroll, and restore focus on close.
- The running head is `aria-hidden`. The heading structure already answers "where am I" precisely
  and on demand, and a strip that silently rewrites itself as the page moves is a visual answer to
  a visual problem.
- `prefers-reduced-motion` cuts transitions and arrivals to 0.01ms, zeroes the stagger on a
  sequenced one so nothing is left waiting behind its own delay, and stops the agent animating — it
  walks its route instantly and still draws the whole trail, so the information the walk carries
  survives without the motion.
- Contrast is measured, not assumed: `e2e/contrast.spec.ts` walks every text node on the landing
  page and in a chapter, labs included, and `e2e/axe.spec.ts` runs axe over the same pages.

## Notes and caveats

- **Progress** (completed modules, time spent) is stored in `localStorage` under
  `rl-odyssey-progress`. It is per-browser and not synced.
- **KaTeX version coupling.** The stylesheet is loaded from a CDN in `index.html` and pinned
  with an SRI hash. It must stay in lockstep with the `katex` dependency in `package.json`, or
  glyph metrics break silently. Bundling it instead would inline ~1.4 MB of base64 fonts.
- **Webfonts are self-hosted**, not fetched from Google: Inter, Newsreader and JetBrains Mono, Latin
  subset, variable, 89.8 kB for all three. They live under `src/assets/fonts/` rather than `public/`
  so Vite fingerprints and rewrites the URLs. Each has a metric-matched fallback measured by
  `scripts/font-metrics.mjs` — that is what holds cumulative layout shift at 0.00 across the swap.
- **No small caps and no oldstyle figures.** Tested rather than assumed, with
  `font-feature-settings`, which browsers never synthesise: of the three shipped subsets only
  Newsreader carries any OpenType feature at all, and only `pnum`. Nothing here fakes them, for the
  same reason nothing fakes bold.
- The DQN lab's network is **untrained** — fixed seeded weights. It shows a real forward pass
  (real matrix multiplies, real activations on every neuron), not a skilled agent.

## Not yet covered

The curriculum spans chapters 2–13. Chapter 8 is covered in full — Dyna-Q and Dyna-Q+, prioritised
sweeping (8.4), expected against sample updates (8.5), trajectory sampling (8.6) and Monte Carlo
tree search (8.11) — as is chapter 7, and chapter 11 including the gradient-TD and emphatic methods
of its second half.

What remains uncovered: chapter 8.7's real-time dynamic programming; the average-reward setting of
chapter 10, which has a narrative but no lab; and the book's later chapters, 14 onwards, which leave
tabular and approximate methods for psychology, neuroscience and applications rather than adding
algorithms.

The chapter references in each narrative are also not yet citations — the **Curated references** at
the foot of a chapter are a reading list that nothing in the prose points at.

## Licence

[MIT](LICENSE).

The curriculum follows Sutton & Barto's *Reinforcement Learning: An Introduction*, which is
[freely available](http://incompleteideas.net/book/the-book-2nd.html). The explanatory prose here is
original, but the structure, the examples and the reference results it is checked against are the
book's.

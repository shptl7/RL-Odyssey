# RL Odyssey

An interactive visual guide to reinforcement learning, following *Reinforcement Learning: An
Introduction* by Sutton & Barto (2nd edition). Ten curriculum modules, twenty-eight simulation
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
| `npm run preview` | Serves the built output locally |
| `node scripts/favicon.mjs` | Rebuilds the favicon from the palette in `src/index.css` |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint over `src/` |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | Browser tests (Playwright) |

## Deploying

**`dist/` must be served over HTTP — it is not a file you can double-click.** The build is
code-split into an entry chunk plus one chunk per lab, so it needs a server to fetch them.
Any static host works (GitHub Pages, Netlify, Vercel, S3, `npm run preview`).

**Serving from a subpath** — a GitHub Pages project site, say — needs the base path set at build
time, or the shell will ask for `/assets/...` at the domain root and get nothing:

```bash
VITE_BASE=/your-repo-name/ npm run build
```

The prerendered chapter pages reference their assets relatively and are correct either way; it is
`index.html` that needs telling. Nothing else in the build depends on where it is served from,
including the fonts, which live under `src/` precisely so Vite rewrites their URLs.

Initial payload is ~293 kB raw / ~89 kB gzip of JS and CSS, plus 90 kB of self-hosted fonts and a
4.3 kB paper-grain tile — about 185 kB over the wire for the landing page. The labs (5–13 kB each),
the chapter template, and KaTeX (261 kB) all load on demand, so a visitor who reads one chapter
never downloads the labs belonging to the other nine. A visitor who reads none never downloads KaTeX
at all.

Lighthouse on the built output: **100 / 100 / 100 / 100** desktop, **96 / 100 / 100 / 100** mobile.
Cumulative layout shift is 0.00 and total blocking time is 0 ms.

## Architecture

```
src/
  rl/           Pure RL core — no React, no DOM. Fully unit-tested.
                  cliff.ts      Cliff Walking environment (Example 6.6)
                  tabular.ts    Q-Learning, SARSA, Expected SARSA, Double Q
                  maze.ts       Chapter 8 maze layouts (Examples 8.1-8.3)
                  dyna.ts       Dyna-Q / Dyna-Q+, steppable and batch
                  gridworld.ts  5x5 DP gridworld (value + policy iteration)
                  cartpole.ts   CartPole-v1 dynamics, matching Gymnasium
                  approx.ts     Linear function approximation (Fourier/poly/RBF)
                  mlp.ts        Small MLP, seeded, for the DQN lab
                  random.ts     Seeded RNG, Gaussian/Gamma/Beta, argmax helpers
  hooks/        useCanvas (DPR sizing + resize redraw), useRunLoop, useDeferredCompute,
                ProgressProvider (single source of truth), useDialog (focus trap),
                useModuleRoute (hash routing), useMediaQuery,
                useGridworldAgent (Figure 1's agent, its trail and the tile geometry)
  utils/        palette.ts (every colour on the site), miniMap.ts (the map, as data),
                chart.ts (plot primitives), mazeCanvas.ts, scroll.ts (reduced-motion aware)
  components/   Page sections + 26 lab components (28 lab slots across modules —
                  BackupTreeVisualizer is reused in three), lazy-loaded per module
  data/         curriculum.ts — module content, formulas, resources
                grid.ts       — the 8x5 map: walls, chapter tiles, BFS, value function
                theory/       — one guided narrative per chapter
scripts/        Build plugins and generators, all run from vite.config.ts or by hand:
                prerender.ts  — emits a static page per chapter, KaTeX rendered in Node
                houseStyle.ts — the design rules that are checkable, checked at build
                grain.mjs, halftone.mjs, font-metrics.mjs, og.mjs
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
  trail, the versal, the reward curve. Blue `--second-ink` is for **structure** — rings, captions,
  eyebrows, figure rules, crop marks, the folio. Coral used for structure is a bug. When the data ink
  is set as type it becomes `--accent-deep`, because coral as 12px text fails AA; `textInkFor()` in
  `src/utils/palette.ts` makes that decision in one place.
- **Colour lives in exactly two files.** `src/index.css` declares it, `src/utils/palette.ts` mirrors
  it for the canvases, and a test parses the stylesheet to prove they agree. A hex anywhere else
  fails the build.
- **A 4px baseline.** Every line-height is a whole multiple of 4, which is why Figure 1's grid is
  exactly 296px and why a figure dropped into prose leaves the following text where it was.
- **Two font weights, 400 and 500.** No bold. At these sizes 700 reads as a different typeface
  rather than as emphasis.
- **Depth comes from paper and hairlines.** Every Tailwind shadow is mapped to `none`; there is no
  `backdrop-filter` and no gradient. `.panel-sunk` and `.panel-lab` are the two recessed surfaces.
- **Figure 1 is navigation and data at once.** The tile values are a real value function —
  `V(s) = γ^d(s)` by BFS from the goal at γ=0.85 — not decoration. The map's geometry is enforced by
  `assertGridInvariants()`, so a chapter cannot be moved somewhere unreachable.

Run `npm run build` after any visual change: `scripts/houseStyle.ts` checks the palette, the font
weights, `transition-all`, `!important`, suppressed focus rings and retired token names, and reports
the file, the line and the reason.

## Testing

Two layers, because they catch different things:

- **`npm test`** — 212 Vitest tests, 195 of them over `src/rl/`. These assert *behaviour*, not just types:
  the optimal Cliff Walking path returns exactly −13; SARSA's online return beats
  Q-Learning's (the signature result of Example 6.6); policy iteration and value iteration
  converge to the same value function; Dyna-Q+ ends ahead of Dyna-Q on cumulative reward on
  both changing mazes of Examples 8.2 and 8.3; the Bellman optimality equation holds at every
  decision state; `argmaxRandomTies` is uniform over ties; Baird's counterexample diverges with
  all three legs of the deadly triad present and stays bounded with any one removed. The theory
  narratives are checked the same way: every figure the prose quotes is declared against the
  constant `src/rl/` owns, so retuning a lab reddens the suite rather than quietly falsifying a
  paragraph.
- **`npm run test:e2e`** — Playwright tests over the real app: routing, dialog focus
  behaviour, progress persistence, an accessibility audit (every slider and canvas labelled,
  every grouped toggle exposing `aria-pressed`), and a mobile-overflow check at 390×844.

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
- `prefers-reduced-motion` cuts transitions to 0.01ms and stops the agent animating — it walks its
  route instantly and still draws the whole trail, so the information the walk carries survives
  without the motion. There are no looping decorative animations left to disable.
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
- The DQN lab's network is **untrained** — fixed seeded weights. It shows a real forward pass
  (real matrix multiplies, real activations on every neuron), not a skilled agent.

## Not yet covered

The curriculum spans chapters 2–13, and chapter 8 is now covered in full: Dyna-Q and Dyna-Q+,
prioritised sweeping (8.4), expected vs sample updates (8.5), trajectory sampling (8.6) and
Monte Carlo tree search (8.11).

What remains uncovered is chapter 8.7's discussion of real-time dynamic programming, and the
book's later chapters — 14 onwards — which leave tabular and approximate methods for psychology,
neuroscience and applications rather than adding algorithms.

## Licence

[MIT](LICENSE).

The curriculum follows Sutton & Barto's *Reinforcement Learning: An Introduction*, which is
[freely available](http://incompleteideas.net/book/the-book-2nd.html). The explanatory prose here is
original, but the structure, the examples and the reference results it is checked against are the
book's.

# RL Odyssey

An interactive visual guide to reinforcement learning, following *Reinforcement Learning: An
Introduction* by Sutton & Barto (2nd edition). Eight curriculum modules, twenty-two simulation
labs, and a guided theory narrative for each chapter with the maths introduced where it is
motivated rather than listed.

Every lab runs a real algorithm. Nothing on the site is pre-recorded or faked — move a
hyperparameter and the agents retrain in the browser.

## Quick start

```bash
npm install
npm run dev          # http://localhost:5173
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server with HMR |
| `npm run build` | Typechecks, then builds to `dist/` |
| `npm run preview` | Serves the built output locally |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint over `src/` |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | Browser tests (Playwright) |

## Deploying

**`dist/` must be served over HTTP — it is not a file you can double-click.** The build is
code-split into an entry chunk plus one chunk per lab, so it needs a server to fetch them.
Any static host works (GitHub Pages, Netlify, Vercel, S3, `npm run preview`).

Initial payload is ~302 kB raw / ~87 kB gzip. The labs (5–13 kB each) and KaTeX (261 kB)
load on demand, so a visitor who reads one module never downloads the labs belonging to the
other seven.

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
  hooks/        useCanvas (DPR sizing + resize redraw), useRunLoop,
                useProgress (single source of truth), useDialog (focus trap),
                useModuleRoute (hash routing), useActiveSection (scroll spy)
  utils/        chart.ts (plot primitives), scroll.ts (reduced-motion aware)
  components/   Page sections + 20 lab components (22 lab slots across modules —
                  BackupTreeVisualizer is reused in three), lazy-loaded per module
  data/         curriculum.ts — module content, formulas, resources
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

## Testing

Two layers, because they catch different things:

- **`npm test`** — 183 Vitest tests, 166 of them over `src/rl/`. These assert *behaviour*, not just types:
  the optimal Cliff Walking path returns exactly −13; SARSA's online return beats
  Q-Learning's (the signature result of Example 6.6); policy iteration and value iteration
  converge to the same value function; Dyna-Q+ ends ahead of Dyna-Q on cumulative reward on
  both changing mazes of Examples 8.2 and 8.3; the Bellman optimality equation holds at every
  decision state; `argmaxRandomTies` is uniform over ties. The theory narratives are checked the
  same way: every figure the prose quotes is declared against the constant `src/rl/` owns, so
  retuning a lab reddens the suite rather than quietly falsifying a paragraph.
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
- `prefers-reduced-motion` disables the looping decorative animations.

## Notes and caveats

- **Progress** (completed modules, time spent) is stored in `localStorage` under
  `rl-odyssey-progress`. It is per-browser and not synced.
- **KaTeX version coupling.** The stylesheet is loaded from a CDN in `index.html` and pinned
  with an SRI hash. It must stay in lockstep with the `katex` dependency in `package.json`, or
  glyph metrics break silently. Bundling it instead would inline ~1.4 MB of base64 fonts.
- **Webfonts** (Inter, JetBrains Mono) come from Google Fonts. There's a full system-font
  fallback stack, so a blocked CDN degrades cleanly rather than breaking layout.
- The DQN lab's network is **untrained** — fixed seeded weights. It shows a real forward pass
  (real matrix multiplies, real activations on every neuron), not a skilled agent.

## Not yet covered

The curriculum spans chapters 2–6, 8–10 and 13. Notable gaps:

- **Chapter 11** — off-policy methods with function approximation (the deadly triad).
- **Chapter 12** — eligibility traces exist as a lab, but not as a module.

Chapter 8 covers Dyna-Q and Dyna-Q+; prioritised sweeping (8.4), expected vs sample updates
(8.5), trajectory sampling (8.6) and decision-time planning / MCTS (8.8–8.11) are not covered.

## Licence

[MIT](LICENSE).

The curriculum follows Sutton & Barto's *Reinforcement Learning: An Introduction*, which is
[freely available](http://incompleteideas.net/book/the-book-2nd.html). The explanatory prose here is
original, but the structure, the examples and the reference results it is checked against are the
book's.

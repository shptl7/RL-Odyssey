# Theory Narrative (Phase 1) Implementation Plan

**Goal:** Give each of the eight existing curriculum modules a guided theory narrative — ordered prose sections that build the chapter's idea, with each formula introduced where it is motivated — replacing a theory tab that currently shows only labels.

**Architecture:** One data file per chapter under `src/data/theory/`, collected into a registry keyed by module id. A single presentational component renders a chapter's sections. `ModuleDetail` looks theory up by id, so a module with no theory registered renders exactly as it does today and chapters can ship one at a time.

**Tech Stack:** TypeScript, React 19, Vitest (unit), Playwright (e2e), KaTeX via the existing `MathBlock` deferred dynamic import.

## Global Constraints

- Design doc: `docs/specs/2026-08-04-theory-narrative-design.md`
- **Cited numbers must come from `src/rl/` constants**, declared in a `cites` array and checked by test against the live import. Never restate a figure the code owns without citing it.
- **Cited numbers are written in ASCII digits with an ASCII hyphen for negatives** — `-13`, not `−13`, not "minus 13", not "thirteen". The test asserts `body.includes(value)` and fails loudly on any other rendering.
- **`body` contains no math markup.** No `$`, no `\(`, no `\[`. Math belongs in the section's `formula`.
- **`lab.note` never names a control, a button label, or a slider value** — only what the lab shows. This project already shipped stale prose describing a chart that had become button-triggered.
- Section headings are sentence case with no trailing period.
- Target 600–900 words per chapter across 4–6 sections. A section running past three paragraphs should be two sections.
- Voice: direct, second person where it helps, no exclamation marks, no "simply" or "just". Assume a reader comfortable with probability and mathematical notation who does not know RL. Define every term before using it.
- Every chapter answers, in order: why this chapter exists given the previous one; what its central object is; how the key formula is arrived at; what algorithm falls out; what it costs or assumes. The last is the most often skipped and the most useful.
- Verified against the running code before this plan was written (do not re-derive; the tests assert them): `OPTIMAL_RETURN = -13`; Dyna maze shortest path `14`; blocking maze `10` before the switch, `16` after; shortcut maze `16` before, `10` after; maze `GAMMA = 0.95`; gridworld `GAMMA = 0.9`, `STEP_REWARD = -0.04`, `GOAL_REWARD = 1`, `EVAL_SWEEPS = 10`; `DYNA_PLUS_KAPPA = 0.001`; CartPole failure angle `12` degrees and cart limit `2.4`; Cliff Walking defaults `{ episodes: 200, alpha: 0.5, gamma: 1, epsilon: 0.1, maxSteps: 1000 }`.
- Run `npm run lint && npm run typecheck && npm test` before every commit. All three must pass. The suite currently has 166 tests and must stay green.

## File Structure

| File | Responsibility |
| --- | --- |
| `src/data/theory/types.ts` (new) | `TheorySection`, `TheoryCitation`, `TheoryRegistry`. Types only. |
| `src/data/theory/index.ts` (new) | Collects the per-chapter arrays into one registry; exports `theoryFor`. Imports no components and not `curriculum.ts`. |
| `src/data/theory/bandits.ts` … `pg.ts` (new, 8 files) | One chapter's narrative each. Data only. |
| `src/data/theory/theory.test.ts` (new) | Structural invariants over the registry, plus the prose-vs-constants binding. |
| `src/components/TheoryNarrative.tsx` (new) | Renders one chapter's sections. Presentational only. |
| `src/components/ModuleDetail.tsx` (modify) | Look theory up by id, render the block after the Key Insight callout. |
| `e2e/navigation.spec.ts` (modify) | Extend the existing raw-LaTeX-leak test to the narrative. |
| `README.md` (modify) | Note that the theory tab carries narratives. |

## A note on prose in this plan

Task 1 contains the **bandits narrative written out in full**. It is the exemplar: it fixes voice, depth, section rhythm and the citation mechanism, and every later chapter is written to match it.

Tasks 2–8 specify each chapter's **exact section headings, exact formula LaTeX, exact citations, and the specific claims each body must establish** — but not the finished sentences. This is a deliberate departure from writing every deliverable verbatim into the plan, and the reasoning is in the self-review at the end. What it means for an implementer: you invent no structure and no facts, and you write the sentences.

---

### Task 1: Foundation, renderer, and Chapter 2

**Files:**
- Create: `src/data/theory/types.ts`, `src/data/theory/index.ts`, `src/data/theory/bandits.ts`, `src/data/theory/theory.test.ts`, `src/components/TheoryNarrative.tsx`
- Modify: `src/components/ModuleDetail.tsx`
- Test: `src/data/theory/theory.test.ts`

**Interfaces:**
- Consumes: `modules` from `src/data/curriculum.ts`; `MathBlock` from `src/components/MathBlock.tsx`; constants from `src/rl/tabular.ts` and `src/rl/maze.ts`.
- Produces: `TheorySection`, `TheoryCitation`, `TheoryRegistry` (`src/data/theory/types.ts`); `theory: TheoryRegistry` and `theoryFor(moduleId: string): readonly TheorySection[] | undefined` (`src/data/theory/index.ts`); `banditsTheory: readonly TheorySection[]` (`src/data/theory/bandits.ts`); default-exported `TheoryNarrative({ sections, accent }: { sections: readonly TheorySection[]; accent: string })`.

- [ ] **Step 1: Write the failing test**

Create `src/data/theory/theory.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { modules } from '../curriculum';
import { theory, theoryFor } from './index';
import type { TheorySection } from './types';

import { OPTIMAL_RETURN, DEFAULT_CONFIG } from '../../rl/tabular';
import {
  DYNA_MAZE,
  BLOCKING_MAZE,
  SHORTCUT_MAZE,
  shortestPathLength,
  GAMMA as MAZE_GAMMA,
} from '../../rl/maze';
import {
  GAMMA as GRIDWORLD_GAMMA,
  STEP_REWARD,
  GOAL_REWARD,
  EVAL_SWEEPS,
} from '../../rl/gridworld';
import { DYNA_PLUS_KAPPA } from '../../rl/dyna';
import { THETA_THRESHOLD, X_THRESHOLD } from '../../rl/cartpole';

/**
 * The only figures the prose is allowed to state. Values are derived from the live constants,
 * so retuning a lab makes the declared citation mismatch and reddens the suite instead of
 * quietly falsifying a paragraph.
 */
const CITABLE: Record<string, string> = {
  OPTIMAL_RETURN: String(OPTIMAL_RETURN),
  CLIFF_EPSILON: String(DEFAULT_CONFIG.epsilon),
  DYNA_PATH: String(shortestPathLength(DYNA_MAZE)),
  BLOCKING_BEFORE: String(shortestPathLength(BLOCKING_MAZE, false)),
  BLOCKING_AFTER: String(shortestPathLength(BLOCKING_MAZE, true)),
  SHORTCUT_BEFORE: String(shortestPathLength(SHORTCUT_MAZE, false)),
  SHORTCUT_AFTER: String(shortestPathLength(SHORTCUT_MAZE, true)),
  MAZE_GAMMA: String(MAZE_GAMMA),
  GRIDWORLD_GAMMA: String(GRIDWORLD_GAMMA),
  GRIDWORLD_STEP_REWARD: String(STEP_REWARD),
  GRIDWORLD_GOAL_REWARD: String(GOAL_REWARD),
  EVAL_SWEEPS: String(EVAL_SWEEPS),
  DYNA_PLUS_KAPPA: String(DYNA_PLUS_KAPPA),
  CARTPOLE_ANGLE_DEG: String(Math.round((THETA_THRESHOLD * 180) / Math.PI)),
  CARTPOLE_X_LIMIT: String(X_THRESHOLD),
};

const moduleIds = new Set(modules.map(m => m.id));
const entries = Object.entries(theory);

/** Every section of every registered chapter, tagged with where it came from. */
const allSections: { id: string; index: number; section: TheorySection }[] = entries.flatMap(
  ([id, sections]) => sections.map((section, index) => ({ id, index, section }))
);

describe('theory registry', () => {
  it('registers at least one chapter', () => {
    expect(entries.length).toBeGreaterThan(0);
  });

  it('keys every chapter to a real module id', () => {
    for (const [id] of entries) expect(moduleIds, `unknown module id "${id}"`).toContain(id);
  });

  it('gives every registered chapter at least four sections', () => {
    // Fewer than four means it is a summary, not a narrative.
    for (const [id, sections] of entries) {
      expect(sections.length, `chapter "${id}"`).toBeGreaterThanOrEqual(4);
    }
  });

  it('returns undefined for a module with no theory', () => {
    expect(theoryFor('definitely-not-a-module')).toBeUndefined();
  });

  it('returns the same array the registry holds', () => {
    for (const [id, sections] of entries) expect(theoryFor(id)).toBe(sections);
  });
});

describe('theory sections', () => {
  it('have a non-empty heading and body', () => {
    for (const { id, index, section } of allSections) {
      expect(section.heading.trim(), `${id}[${index}] heading`).not.toBe('');
      expect(section.body.trim().length, `${id}[${index}] body`).toBeGreaterThan(80);
    }
  });

  it('have sentence-case headings with no trailing period', () => {
    for (const { id, index, section } of allSections) {
      const where = `${id}[${index}] heading "${section.heading}"`;
      expect(section.heading.endsWith('.'), where).toBe(false);
      // Sentence case: the second word onward must not start with a capital unless it is a
      // proper noun or notation. Checking the first character is the part worth automating.
      expect(section.heading[0], where).toBe(section.heading[0].toUpperCase());
    }
  });

  it('keep math out of the body', () => {
    // Math belongs in `formula`, which MathBlock renders. Raw delimiters in prose would
    // reach the reader as literal source.
    for (const { id, index, section } of allSections) {
      const where = `${id}[${index}] body`;
      expect(section.body, where).not.toMatch(/\$/);
      expect(section.body, where).not.toMatch(/\\\(/);
      expect(section.body, where).not.toMatch(/\\\[/);
    }
  });

  it('have non-empty formulas with balanced braces', () => {
    for (const { id, index, section } of allSections) {
      if (!section.formula) continue;
      const where = `${id}[${index}] formula "${section.formula.name}"`;
      expect(section.formula.name.trim(), where).not.toBe('');
      expect(section.formula.latex.trim(), where).not.toBe('');
      const opens = (section.formula.latex.match(/(?<!\\)\{/g) ?? []).length;
      const closes = (section.formula.latex.match(/(?<!\\)\}/g) ?? []).length;
      expect(opens, `${where} braces`).toBe(closes);
    }
  });

  it('point lab references at real modules', () => {
    for (const { id, index, section } of allSections) {
      if (!section.lab) continue;
      const where = `${id}[${index}] lab`;
      expect(moduleIds, `${where} moduleId`).toContain(section.lab.moduleId);
      expect(section.lab.note.trim(), `${where} note`).not.toBe('');
    }
  });
});

describe('cited figures', () => {
  it('name a constant the code actually owns', () => {
    for (const { id, index, section } of allSections) {
      for (const cite of section.cites ?? []) {
        expect(Object.keys(CITABLE), `${id}[${index}] cites "${cite.name}"`).toContain(cite.name);
      }
    }
  });

  it('declare the value the live constant currently has', () => {
    // This is the assertion that bites: change a lab's constant and the declared value in the
    // prose data no longer matches, so the suite fails rather than the paragraph going stale.
    for (const { id, index, section } of allSections) {
      for (const cite of section.cites ?? []) {
        expect(cite.value, `${id}[${index}] cites ${cite.name}`).toBe(CITABLE[cite.name]);
      }
    }
  });

  it('actually state the cited value in the prose', () => {
    for (const { id, index, section } of allSections) {
      for (const cite of section.cites ?? []) {
        expect(section.body, `${id}[${index}] body should state ${cite.name}`).toContain(
          cite.value
        );
      }
    }
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/data/theory/theory.test.ts`
Expected: FAIL — cannot resolve `./index` or `./types`.

- [ ] **Step 3: Create the types**

Create `src/data/theory/types.ts`:

```ts
/**
 * A figure the prose states that the code owns. Declaring it here lets a test check the
 * written value against the live constant, so retuning a lab cannot silently falsify a
 * paragraph.
 */
export interface TheoryCitation {
  /** Key into the CITABLE map in theory.test.ts. */
  name: string;
  /** The value as written in the body: ASCII digits, ASCII hyphen for negatives. */
  value: string;
}

/** One step of a chapter's narrative. Sections render in array order. */
export interface TheorySection {
  /** Sentence case, no trailing period. */
  heading: string;
  /**
   * The explanation: one to three paragraphs separated by a blank line. Plain text only —
   * math goes in `formula`, because the body is rendered as text and raw LaTeX would reach
   * the reader as source.
   */
  body: string;
  /** The formula this section motivates, rendered in display mode below the body. */
  formula?: { name: string; latex: string };
  /** A module whose lab demonstrates this section. `note` must not name a control. */
  lab?: { moduleId: string; note: string };
  /** Figures in `body` that the code owns. */
  cites?: readonly TheoryCitation[];
}

export type TheoryRegistry = Record<string, readonly TheorySection[]>;
```

- [ ] **Step 4: Create the registry**

Create `src/data/theory/index.ts`:

```ts
import type { TheoryRegistry, TheorySection } from './types';
import { banditsTheory } from './bandits';

/**
 * Chapters keyed by module id. A module absent from this map renders its theory tab exactly
 * as it did before narratives existed, which is what lets chapters ship one at a time.
 */
export const theory: TheoryRegistry = {
  bandits: banditsTheory,
};

export function theoryFor(moduleId: string): readonly TheorySection[] | undefined {
  return theory[moduleId];
}
```

- [ ] **Step 5: Write the Chapter 2 narrative**

Create `src/data/theory/bandits.ts`. This is the exemplar for all later chapters — match its
voice, its section rhythm, and its use of `cites`:

```ts
import type { TheorySection } from './types';

export const banditsTheory: readonly TheorySection[] = [
  {
    heading: 'Why start without states',
    body: `Reinforcement learning is about choosing actions whose consequences unfold over time. The bandit problem strips that down to its smallest interesting form: there is one situation, k available actions, and each action pays a numerical reward drawn from a distribution you cannot see. Nothing you do changes what happens next. There is no sequence to plan.

What remains when you remove sequence is the part of the problem that never goes away. You have to estimate how good each action is, and you can only learn that by trying them — which costs you the reward you would have earned by taking the action you already believe is best. Every method in the rest of the subject inherits this tension, so it is worth understanding where it lives in isolation before states, transitions and long-run consequences are layered on top.`,
  },
  {
    heading: 'The value of an action',
    body: `Define the value of an action as the reward you expect from it. This is the object every bandit method estimates, and writing it down makes clear why the problem is hard: the expectation is taken over a distribution you have no access to. You never observe this quantity. You only ever observe individual rewards drawn from it.

So the goal is not to compute the value of an action but to estimate it from samples, and to do so while the estimates themselves are steering which action you sample next. An action you have not tried has no samples, and an action you have tried once has a very poor estimate — but you cannot tell which case you are in by looking at the estimate alone.`,
    formula: { name: 'Action value', latex: 'q_*(a) = \\mathbb{E}[R_t \\mid A_t = a]' },
  },
  {
    heading: 'Estimating from samples',
    body: `The obvious estimator is the average of the rewards you have received from an action so far. It is unbiased, and by the law of large numbers it converges to the true value as the number of samples grows.

Stored naively, that average needs every past reward. It does not have to. Rewriting the sample average recursively gives an update that carries only the current estimate and a count: move the estimate a fraction of the way toward the reward you just saw. With that fraction set to one over the number of samples, this is exactly the sample average. Set it to a constant instead and you get an exponentially weighted average that keeps tracking a target that moves — which is what you want when the payoffs drift over time, and the reason the constant-step form is the one that survives into every later chapter.`,
    formula: { name: 'Incremental update', latex: 'Q_{n+1} = Q_n + \\alpha\\,[R_n - Q_n]' },
  },
  {
    heading: 'Spending samples on purpose',
    body: `A method that always takes the action with the highest current estimate can lock onto a bad action forever: one unlucky early sample from the best action is enough to stop it ever being tried again. Some deliberate exploration is required.

The cheapest fix is to act greedily most of the time and pick uniformly at random the rest of the time. This is what the ε-greedy rule does, and with ε = 0.1 the site's other tabular labs spend a tenth of their steps exploring. It works, and it never stops working, but it is indiscriminate: it is as likely to re-sample an action it has already established is poor as one it knows nothing about.

Upper-confidence-bound selection spends exploration more carefully. It adds a bonus that grows with how long an action has gone untried and shrinks as evidence accumulates, then acts greedily with respect to the sum. The effect is that uncertainty itself becomes attractive, so exploration concentrates where the estimates are weakest and fades where they are firm.`,
    formula: {
      name: 'UCB action selection',
      latex: 'A_t = \\arg\\max_a\\left[Q_t(a) + c\\sqrt{\\frac{\\ln t}{N_t(a)}}\\right]',
    },
    cites: [{ name: 'CLIFF_EPSILON', value: '0.1' }],
  },
  {
    heading: 'What this costs you',
    body: `Every one of these methods has a knob, and none of the knobs has a setting that is right in general. The exploration rate that finds the best action quickly also keeps paying for exploration long after the answer is settled. The step size that tracks a drifting payoff also refuses to converge on a stationary one. The confidence bonus that works well for rewards spread over a wide range is badly scaled for rewards confined to a narrow one — the constant in front of it is not dimensionless, and a value tuned for one reward scale misbehaves on another.

This is the honest shape of the result: bandit algorithms do not remove the exploration problem, they let you choose how to pay for it. Keep that in mind through the later chapters, where the same knobs reappear with the added difficulty that an action's consequences now arrive many steps after you take it.`,
    lab: {
      moduleId: 'bandits',
      note: 'The lab runs these strategies side by side and plots how much reward each one gives up over time.',
    },
  },
];
```

- [ ] **Step 6: Run the test to verify it passes**

Run: `npx vitest run src/data/theory/theory.test.ts`
Expected: PASS, all cases.

- [ ] **Step 7: Verify the citation test has teeth**

Temporarily change the bandits `cites` value from `'0.1'` to `'0.2'`.

Run: `npx vitest run src/data/theory/theory.test.ts`
Expected: FAIL on "declare the value the live constant currently has".

Then temporarily restore `'0.1'` but change the body's "ε = 0.1" to "ε = 0.2".
Expected: FAIL on "actually state the cited value in the prose".

Restore both. Expected: PASS. If either mutation passes, the mechanism does not work and must be fixed before continuing — it is the whole reason this structure exists.

- [ ] **Step 8: Create the renderer**

Create `src/components/TheoryNarrative.tsx`:

```tsx
import MathBlock from './MathBlock';
import type { TheorySection } from '../data/theory/types';

interface TheoryNarrativeProps {
  sections: readonly TheorySection[];
  accent: string;
}

/**
 * Renders one chapter's narrative. Presentational only: the caller decides whether a chapter
 * has theory at all, so this component never has to represent "missing".
 */
export default function TheoryNarrative({ sections, accent }: TheoryNarrativeProps) {
  return (
    <div className="glass-card rounded-2xl p-6 mb-8">
      <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: accent }} />
        Theory
      </h3>

      <div className="space-y-8">
        {sections.map((section, i) => (
          <section key={i}>
            <h4 className="text-base font-semibold text-white mb-3">{section.heading}</h4>

            {section.body.split(/\n\s*\n/).map((paragraph, p) => (
              <p key={p} className="text-sm text-slate-300 leading-relaxed mb-3">
                {paragraph.trim()}
              </p>
            ))}

            {section.formula && (
              <div className="bg-dark-800 rounded-xl p-4 border border-white/5 mt-4">
                <div className="text-xs font-mono text-slate-500 mb-2">{section.formula.name}</div>
                <div className="text-center overflow-x-auto py-2">
                  <MathBlock latex={section.formula.latex} display />
                </div>
              </div>
            )}

            {section.lab && (
              <a
                href={`#/module/${section.lab.moduleId}`}
                className="inline-flex items-center gap-2 mt-4 text-sm text-slate-400 hover:text-white transition-colors group"
              >
                <span className="text-xs px-1.5 py-0.5 rounded bg-dark-600 text-slate-500 group-hover:text-slate-300">
                  lab
                </span>
                <span className="group-hover:underline">{section.lab.note}</span>
              </a>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 9: Wire it into ModuleDetail**

In `src/components/ModuleDetail.tsx`, add to the imports:

```tsx
import TheoryNarrative from './TheoryNarrative';
import { theoryFor } from '../data/theory';
```

Inside the component, before the returned markup:

```tsx
  const theorySections = theoryFor(mod.id);
```

Then in the `activeTab === 'learn'` branch, immediately after the Key Insight `</div>` and
before the `<div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">` that holds Core
Concepts:

```tsx
            {theorySections && <TheoryNarrative sections={theorySections} accent={mod.colorAccent} />}
```

`TheoryNarrative` is a small static component, so import it directly rather than lazily — the
lazy boundary in this file exists for the heavy canvas labs.

- [ ] **Step 10: Verify in a browser**

Run `npm run dev`. Open `#/module/bandits` on the Theory & Math tab and confirm: the narrative
renders between the Key Insight callout and Core Concepts, paragraphs are separated, the three
formulas render as math rather than source, the lab link resolves, and the console is free of
errors and React warnings. Then open `#/module/mdps` and confirm it looks exactly as it did
before — no empty Theory card.

- [ ] **Step 11: Full gate and commit**

```bash
npm run lint && npm run typecheck && npm test
git add src/data/theory src/components/TheoryNarrative.tsx src/components/ModuleDetail.tsx
git commit -m "Add theory narratives, starting with Chapter 2"
```

---

### Task 2: Chapter 3 — Markov Decision Processes

**Files:**
- Create: `src/data/theory/mdps.ts`
- Modify: `src/data/theory/index.ts`

**Interfaces:**
- Consumes: `TheorySection` from `./types`.
- Produces: `mdpsTheory: readonly TheorySection[]`, registered under `mdps`.

- [ ] **Step 1: Write the narrative**

Create `src/data/theory/mdps.ts` exporting `mdpsTheory` with these five sections. Headings and
LaTeX are fixed; write the bodies to the Global Constraints and to Task 1's voice.

1. **`heading: 'What a state has to be'`** — no formula. Establish: the bandit setting had one
   situation, so add situations that change; a state is a summary of the past sufficient to
   predict the future; the Markov property is that claim, and it is an assumption about your
   state representation, not a fact about the world; if it fails you have chosen your state
   badly, and every method downstream degrades quietly rather than loudly.

2. **`heading: 'Returns, and why discounting is not a trick'`** — formula
   `{ name: 'Discounted return', latex: 'G_t = \\sum_{k=0}^{\\infty} \\gamma^k R_{t+k+1}' }`.
   Establish: the agent maximises cumulative reward, not immediate reward; for continuing
   tasks the undiscounted sum need not converge; γ makes it finite and simultaneously encodes
   how far ahead you care; γ = 0 is myopic and γ → 1 is far-sighted; the site's gridworld uses
   `0.9` and the Dyna maze `0.95`. Cite `GRIDWORLD_GAMMA` (`0.9`) and `MAZE_GAMMA` (`0.95`).

3. **`heading: 'Value functions'`** — formula
   `{ name: 'Bellman equation for v_pi', latex: 'v_\\pi(s) = \\sum_a \\pi(a\\mid s) \\sum_{s\',r} p(s\',r\\mid s,a)\\,[\\,r + \\gamma v_\\pi(s\')\\,]' }`.
   Establish: a policy maps states to action probabilities; the value of a state under a policy
   is the expected return from it; this decomposes into immediate reward plus the discounted
   value of the successor; the decomposition is what makes the problem tractable, turning one
   expectation over infinite futures into a relation among finitely many unknowns.

4. **`heading: 'Optimality'`** — formula
   `{ name: 'Bellman optimality for v*', latex: 'v_*(s) = \\max_a \\sum_{s\',r} p(s\',r\\mid s,a)\\,[\\,r + \\gamma v_*(s\')\\,]' }`.
   Establish: at least one policy is at least as good as every other from every state; its
   value function satisfies the same decomposition with the policy-average replaced by a
   maximum; the max is what makes the system non-linear and rules out solving it by linear
   algebra; given the optimal values, acting greedily with respect to them is optimal — so
   the whole problem reduces to finding them.

5. **`heading: 'What this assumes'`** — no formula. `lab: { moduleId: 'mdps', note: 'The lab lets you build a small MDP and watch how transition probabilities and the discount change what is worth doing.' }`
   Establish: this framework buys tractability by assuming a Markov state, a stationary
   transition law, and a scalar reward capturing everything you want; each is routinely false
   in practice; the transition probabilities appear in every equation above, and the next
   chapter is what you do when you have them, while every chapter after is what you do when
   you do not.

- [ ] **Step 2: Register the chapter**

In `src/data/theory/index.ts` add the import and the entry:

```ts
import { mdpsTheory } from './mdps';
```
```ts
  mdps: mdpsTheory,
```

- [ ] **Step 3: Run the tests**

Run: `npx vitest run src/data/theory/theory.test.ts`
Expected: PASS. A failure on "declare the value the live constant currently has" means a cited
value was mistyped — fix the prose, not the test.

- [ ] **Step 4: Verify in a browser**

`npm run dev`, open `#/module/mdps`, Theory tab. Confirm five sections render in order, both
formulas render as math, the lab link resolves, and the console is clean.

- [ ] **Step 5: Full gate and commit**

```bash
npm run lint && npm run typecheck && npm test
git add src/data/theory
git commit -m "Add the Chapter 3 theory narrative"
```

---

### Task 3: Chapter 4 — Dynamic Programming

**Files:**
- Create: `src/data/theory/dp.ts`
- Modify: `src/data/theory/index.ts`

**Interfaces:**
- Consumes: `TheorySection` from `./types`.
- Produces: `dpTheory: readonly TheorySection[]`, registered under `dp`.

- [ ] **Step 1: Write the narrative**

Create `src/data/theory/dp.ts` exporting `dpTheory` with these five sections.

1. **`heading: 'When you already know the rules'`** — no formula. Establish: the previous
   chapter left a system of equations whose unknowns are the values; this chapter solves it
   when the transition probabilities and rewards are known; that is a strong assumption and
   almost never holds, but the algorithms it produces are the template every later method
   approximates; the site's gridworld gives every step a reward of `-0.04` and the goal `1`,
   so the optimal policy is a compromise between reaching the goal and how long it takes.
   Cite `GRIDWORLD_STEP_REWARD` (`-0.04`) and `GRIDWORLD_GOAL_REWARD` (`1`).

2. **`heading: 'Turning an equation into an update'`** — formula
   `{ name: 'Iterative policy evaluation', latex: 'v_{k+1}(s) = \\sum_a \\pi(a\\mid s) \\sum_{s\',r} p(s\',r\\mid s,a)\\,[\\,r + \\gamma v_k(s\')\\,]' }`.
   Establish: read the Bellman equation as an assignment rather than an identity; sweeping it
   over every state repeatedly converges to the true values for that policy; each sweep uses
   the previous sweep's estimates, which is bootstrapping — learning an estimate from other
   estimates; convergence follows from γ < 1 making the update a contraction. Note the lab
   runs `10` sweeps per evaluation phase by default. Cite `EVAL_SWEEPS` (`10`).

3. **`heading: 'Improving a policy you can evaluate'`** — formula
   `{ name: 'Policy improvement', latex: '\\pi\'(s) = \\arg\\max_a \\sum_{s\',r} p(s\',r\\mid s,a)\\,[\\,r + \\gamma v_\\pi(s\')\\,]' }`.
   Establish: given accurate values for a policy, acting greedily with respect to them gives a
   policy no worse anywhere and strictly better somewhere unless the original was already
   optimal; that guarantee is what makes alternating evaluation and improvement terminate;
   since the policy space is finite, the alternation must reach a fixed point, and a fixed
   point of both steps satisfies the Bellman optimality equation.

4. **`heading: 'Cutting the middle out'`** — formula
   `{ name: 'Value iteration', latex: 'v_{k+1}(s) = \\max_a \\sum_{s\',r} p(s\',r\\mid s,a)\\,[\\,r + \\gamma v_k(s\')\\,]' }`.
   `lab: { moduleId: 'dp', note: 'The lab runs both schemes on the same gridworld so you can watch value iteration and policy iteration converge at different rates.' }`
   Establish: evaluation need not run to convergence before improving; taking the maximum
   inside the sweep collapses the two steps into one; both find the same optimal values, and
   which is faster depends on the problem rather than one dominating.

5. **`heading: 'Why this does not scale'`** — no formula. Establish: every sweep touches every
   state, and every state's update sums over every action and every successor; the state count
   grows exponentially in the number of variables describing it, so exact sweeps are hopeless
   for real problems; two separate escapes follow — sample instead of enumerating, which is
   the next chapter, and approximate the value function instead of tabulating it, which is
   Chapter 9; needing the transition probabilities at all is the more fundamental limitation.

- [ ] **Step 2: Register the chapter**

```ts
import { dpTheory } from './dp';
```
```ts
  dp: dpTheory,
```

- [ ] **Step 3: Run the tests**

Run: `npx vitest run src/data/theory/theory.test.ts`
Expected: PASS.

- [ ] **Step 4: Verify in a browser**

`npm run dev`, `#/module/dp`, Theory tab. Five sections, three formulas rendering as math,
working lab link, clean console.

- [ ] **Step 5: Full gate and commit**

```bash
npm run lint && npm run typecheck && npm test
git add src/data/theory
git commit -m "Add the Chapter 4 theory narrative"
```

---

### Task 4: Chapter 5 — Monte Carlo Methods

**Files:**
- Create: `src/data/theory/mc.ts`
- Modify: `src/data/theory/index.ts`

**Interfaces:**
- Consumes: `TheorySection` from `./types`.
- Produces: `mcTheory: readonly TheorySection[]`, registered under `mc`.

- [ ] **Step 1: Write the narrative**

Create `src/data/theory/mc.ts` exporting `mcTheory` with these five sections.

1. **`heading: 'Learning without a model'`** — no formula. Establish: dynamic programming
   needed the transition probabilities; you rarely have them, but you can usually sample the
   environment; the value of a state is an expectation, and an expectation can be estimated by
   averaging samples of it; so play an episode to its end, compute the return that actually
   followed each state, and average those returns over many episodes.

2. **`heading: 'Averaging complete returns'`** — formula
   `{ name: 'Monte Carlo estimate', latex: 'V(s) \\approx \\frac{1}{N(s)} \\sum_{i=1}^{N(s)} G_i(s)' }`.
   Establish: this estimate is unbiased, because each return is a genuine sample of the
   expectation; unlike DP it never bootstraps, so one state's error does not propagate to
   another; the price is that nothing can be learned until an episode terminates, which rules
   out continuing tasks entirely and makes long episodes slow to learn from; first-visit and
   every-visit variants differ in whether repeated visits within one episode each contribute.

3. **`heading: 'You can only average what you visit'`** — no formula. Establish: a state never
   visited gets no estimate, and a greedy policy visits very few states; so the behaviour that
   generates episodes must keep exploring; two families follow — keep exploration in the
   policy you are evaluating (on-policy), or evaluate one policy while behaving according to
   another (off-policy); the second is more useful and considerably more delicate.

4. **`heading: 'Correcting for the policy you did not follow'`** — formula
   `{ name: 'Importance sampling ratio', latex: '\\rho_{t:T-1} = \\prod_{k=t}^{T-1} \\frac{\\pi(A_k\\mid S_k)}{b(A_k\\mid S_k)}' }`.
   Establish: returns generated under a behaviour policy are samples of the wrong
   expectation; reweighting each return by the ratio of the probabilities the two policies
   assign to the actions taken corrects it; the ratio is a product over the whole remaining
   episode, so it compounds — a long episode can produce an enormous or vanishing weight, and
   the variance of the ordinary estimator can be unbounded; weighted importance sampling
   trades a little bias for far less variance and is usually the better choice in practice.

5. **`heading: 'What this costs you'`** — no formula.
   `lab: { moduleId: 'mc', note: 'The lab learns blackjack from played hands alone, with no model of the dealer, and shows the value estimate filling in only where play actually goes.' }`
   Establish: Monte Carlo buys freedom from a model at the cost of needing episodes to end,
   high variance from full returns, and — off-policy — importance ratios that can explode;
   the next chapter recovers most of the benefit without waiting for termination by
   reintroducing bootstrapping, which is the one thing this chapter deliberately gave up.

- [ ] **Step 2: Register the chapter**

```ts
import { mcTheory } from './mc';
```
```ts
  mc: mcTheory,
```

- [ ] **Step 3: Run the tests**

Run: `npx vitest run src/data/theory/theory.test.ts`
Expected: PASS.

- [ ] **Step 4: Verify in a browser**

`npm run dev`, `#/module/mc`, Theory tab. Five sections, two formulas, working lab link, clean
console.

- [ ] **Step 5: Full gate and commit**

```bash
npm run lint && npm run typecheck && npm test
git add src/data/theory
git commit -m "Add the Chapter 5 theory narrative"
```

---

### Task 5: Chapters 6–7 — Temporal-Difference Learning

**Files:**
- Create: `src/data/theory/td.ts`
- Modify: `src/data/theory/index.ts`

**Interfaces:**
- Consumes: `TheorySection` from `./types`.
- Produces: `tdTheory: readonly TheorySection[]`, registered under `td`.

**Note on correctness:** the update rules below are implemented in `src/rl/tabular.ts`. Read
that file and make the prose agree with it, in particular that the bootstrap term is dropped
on a transition into a terminal state. This project has shipped that error before.

- [ ] **Step 1: Write the narrative**

Create `src/data/theory/td.ts` exporting `tdTheory` with these six sections.

1. **`heading: 'Bootstrapping without a model'`** — no formula. Establish: DP bootstrapped but
   needed a model; Monte Carlo needed no model but could not bootstrap; temporal-difference
   learning does both — sample a single transition, then use the current estimate of where you
   landed in place of the rest of the episode; that one substitution is the central idea of
   the subject.

2. **`heading: 'The TD error'`** — formula
   `{ name: 'TD(0) update', latex: 'V(S_t) \\leftarrow V(S_t) + \\alpha\\,[\\,R_{t+1} + \\gamma V(S_{t+1}) - V(S_t)\\,]' }`.
   Establish: the bracket is the difference between a one-step estimate of the return and the
   current estimate; it is available immediately after one transition, so learning happens
   online rather than at episode end; the estimate is biased, because it leans on another
   estimate, but its variance is far lower than a full return's; on a transition into a
   terminal state the successor's value is zero by definition and the term disappears —
   forgetting this is a common and quiet bug.

3. **`heading: 'From values to control'`** — formula
   `{ name: 'SARSA', latex: 'Q(S_t,A_t) \\leftarrow Q(S_t,A_t) + \\alpha\\,[\\,R_{t+1} + \\gamma Q(S_{t+1},A_{t+1}) - Q(S_t,A_t)\\,]' }`.
   Establish: to choose actions without a model you need action values, not state values;
   SARSA is the same update over state-action pairs, and its target uses the action actually
   taken next, so it evaluates the policy being followed, exploration included.

4. **`heading: 'Learning about a policy you do not follow'`** — formula
   `{ name: 'Q-learning', latex: 'Q(S_t,A_t) \\leftarrow Q(S_t,A_t) + \\alpha\\,[\\,R_{t+1} + \\gamma \\max_a Q(S_{t+1},a) - Q(S_t,A_t)\\,]' }`.
   `lab: { moduleId: 'td', note: 'The lab runs both on Cliff Walking, where the difference is visible in the route each one settles on.' }`
   Establish: replace the next action's value with the best available value and the update
   describes the greedy policy regardless of what was actually done — off-policy learning in
   one character's difference; on Cliff Walking this produces the textbook split, where
   Q-learning learns the optimal route along the edge with a return of `-13` while SARSA
   learns a safer detour that earns more during training because it accounts for the
   exploratory steps that occasionally push it off; note explicitly that the better online
   performance belongs to SARSA while the better final policy belongs to Q-learning.
   Cite `OPTIMAL_RETURN` (`-13`).

5. **`heading: 'Reducing the maximisation bias'`** — no formula. Establish: taking a maximum
   over noisy estimates is biased upward, because the maximum of overestimates is an
   overestimate; Double Q-learning splits the roles of selecting and evaluating the best
   action across two tables so the noise in one does not inflate the other; Expected SARSA
   instead replaces the sampled next action with its expectation under the policy, cutting the
   variance the sampled choice introduces at the cost of more computation per step.

6. **`heading: 'Between one step and the whole episode'`** — no formula. Establish: one-step TD
   and Monte Carlo are the two ends of a spectrum, not rivals; n-step methods bootstrap after
   n transitions; eligibility traces average over all n at once by keeping a decaying record
   of recently visited states and updating them all in proportion; intermediate settings
   usually beat both extremes, and the parameter that chooses among them is the one worth
   tuning first.

- [ ] **Step 2: Register the chapter**

```ts
import { tdTheory } from './td';
```
```ts
  td: tdTheory,
```

- [ ] **Step 3: Run the tests**

Run: `npx vitest run src/data/theory/theory.test.ts`
Expected: PASS.

- [ ] **Step 4: Verify in a browser**

`npm run dev`, `#/module/td`, Theory tab. Six sections, three formulas, working lab link,
clean console.

- [ ] **Step 5: Full gate and commit**

```bash
npm run lint && npm run typecheck && npm test
git add src/data/theory
git commit -m "Add the Chapter 6-7 theory narrative"
```

---

### Task 6: Chapter 8 — Planning & Learning

**Files:**
- Create: `src/data/theory/planning.ts`
- Modify: `src/data/theory/index.ts`

**Interfaces:**
- Consumes: `TheorySection` from `./types`.
- Produces: `planningTheory: readonly TheorySection[]`, registered under `planning`.

**Note on correctness:** this chapter's algorithms are implemented in `src/rl/dyna.ts`. Read it.
The step order is act, then update the model, then plan — matching §8.2 — and the exploration
bonus applies only inside planning backups, never to real experience. The `κ` and planning-step
values the labs use were determined empirically for the changing-maze scenarios and are not
stated by the book; do not attribute them to it.

- [ ] **Step 1: Write the narrative**

Create `src/data/theory/planning.ts` exporting `planningTheory` with these five sections.

1. **`heading: 'A model is a thing you can query'`** — no formula. Establish: DP had a model
   given to it; the previous two chapters threw models away entirely; the third option is to
   learn one from experience and then use it; a model is anything that answers "if I did this
   here, what would happen" — the distinction that matters is between one that returns a
   sample and one that returns a distribution.

2. **`heading: 'Simulated experience is still experience'`** — formula
   `{ name: 'Learned model (deterministic)', latex: '\\text{Model}(S_t, A_t) \\leftarrow (R_{t+1}, S_{t+1})' }`.
   Establish: in a deterministic environment, remembering the observed reward and successor for
   each state-action pair is a complete model; queries against it produce transitions
   indistinguishable in form from real ones, so the same one-step update can consume them;
   planning and learning stop being different activities and become the same update fed from
   two sources.

3. **`heading: 'Dyna: interleaving the two'`** — formula
   `{ name: 'Planning backup', latex: 'Q(S,A) \\leftarrow Q(S,A) + \\alpha\\left[\\,R + \\gamma \\max_a Q(S\',a) - Q(S,A)\\,\\right]' }`.
   `lab: { moduleId: 'planning', note: 'The lab varies how many planning updates run per real step and plots the effect on how fast the maze is solved.' }`
   Establish: after each real step, update the model, then run some number of updates from
   remembered transitions; real steps are the expensive resource and planning updates are
   nearly free, so this converts computation into sample efficiency; on the site's maze the
   optimal path is `14` steps and more planning per step reaches it in fewer episodes, because
   value propagates backward from the goal through many remembered transitions instead of one
   per step. Cite `DYNA_PATH` (`14`).

4. **`heading: 'When the model is wrong'`** — formula
   `{ name: 'Dyna-Q+ exploration bonus', latex: 'R + \\kappa\\sqrt{\\tau(S,A)}' }`.
   `lab: { moduleId: 'planning', note: 'The lab changes the walls mid-run so you can watch one agent notice and the other keep planning against a memory.' }`
   Establish: a learned model records what was true when it was recorded; if the environment
   changes, planning faithfully reproduces a world that no longer exists; blocking the short
   route lengthens the maze's optimal path from `10` steps to `16`, and opening a shortcut
   shortens it from `16` back to `10` — the second is the harder case, because the current
   policy still works and nothing forces the agent to look; adding a bonus that grows with how
   long a transition has gone untried makes staleness itself attractive, and the bonus applies
   only to simulated updates, never to real rewards. Cite `BLOCKING_BEFORE` (`10`),
   `BLOCKING_AFTER` (`16`), `SHORTCUT_BEFORE` (`16`), `SHORTCUT_AFTER` (`10`).

5. **`heading: 'What this costs you'`** — no formula. Establish: model-based methods add a
   second source of error, since a wrong model produces confidently wrong backups and more
   planning makes it worse rather than better; the bonus that fixes staleness costs reward
   while it explores, and its scale interacts with the step size — the values these labs use
   were found by measurement for these specific scenarios rather than taken from the book;
   mention that this chapter's uniform sampling from remembered transitions is the crudest
   choice available, and that prioritising updates by how much they would change, or planning
   only from the state you are actually in, are the directions the rest of the chapter takes.

- [ ] **Step 2: Register the chapter**

```ts
import { planningTheory } from './planning';
```
```ts
  planning: planningTheory,
```

- [ ] **Step 3: Run the tests**

Run: `npx vitest run src/data/theory/theory.test.ts`
Expected: PASS. Four citations in section 4 and one in section 3 must all match live constants.

- [ ] **Step 4: Verify in a browser**

`npm run dev`, `#/module/planning`, Theory tab. Five sections, three formulas, both lab links
working, clean console.

- [ ] **Step 5: Full gate and commit**

```bash
npm run lint && npm run typecheck && npm test
git add src/data/theory
git commit -m "Add the Chapter 8 theory narrative"
```

---

### Task 7: Chapters 9–10 — Function Approximation

**Files:**
- Create: `src/data/theory/fa.ts`
- Modify: `src/data/theory/index.ts`

**Interfaces:**
- Consumes: `TheorySection` from `./types`.
- Produces: `faTheory: readonly TheorySection[]`, registered under `fa`.

**Note on correctness:** `src/rl/approx.ts` implements the linear methods and its
`hasDiverged` check is deliberately strict. A measured fact from this repo, established by
running it: with a step size of 0.5, Fourier features diverge within about fifty steps while
polynomial features stay bounded. Do not state the reverse, and do not claim polynomial
features diverge at that setting.

- [ ] **Step 1: Write the narrative**

Create `src/data/theory/fa.ts` exporting `faTheory` with these five sections.

1. **`heading: 'When you cannot store a table'`** — no formula. Establish: everything so far
   kept one number per state or per state-action pair; that is impossible when states are
   continuous or merely numerous, and pointless when states are similar to each other; the
   site's CartPole has four continuous variables, and the pole must stay within `12` degrees
   while the cart stays within `2.4` units of centre; a table over four real numbers does not
   exist, and the real goal is generalisation — visiting one state should teach you about
   states like it. Cite `CARTPOLE_ANGLE_DEG` (`12`) and `CARTPOLE_X_LIMIT` (`2.4`).

2. **`heading: 'Values as a parameterised function'`** — formula
   `{ name: 'Linear value approximation', latex: '\\hat{v}(s,\\mathbf{w}) = \\mathbf{w}^\\top \\mathbf{x}(s)' }`.
   Establish: replace the table with a function of a weight vector far shorter than the number
   of states; the linear case takes a fixed feature vector for each state and weights it;
   generalisation is then entirely determined by the features, since two states with similar
   features must get similar values whether or not that is appropriate; choosing features is
   the real design work, and tile coding, polynomials and Fourier bases are different answers
   to it.

3. **`heading: 'Gradient descent on an error you cannot see'`** — formula
   `{ name: 'Semi-gradient TD(0)', latex: '\\mathbf{w} \\leftarrow \\mathbf{w} + \\alpha\\,\\delta_t \\nabla \\hat{v}(S_t,\\mathbf{w})' }`.
   Establish: with no table entry to assign, adjust the weights to reduce the error at the
   state you visited; the target itself depends on the weights, and the gradient of that
   dependence is deliberately ignored — hence semi-gradient; this is not gradient descent on
   any objective, which is exactly why the convergence guarantees from the tabular case do not
   survive.

4. **`heading: 'What breaks'`** — no formula.
   `lab: { moduleId: 'fa', note: 'The lab fits the same target with different feature families and step sizes, and flags the runs whose weights leave any sensible range.' }`
   Establish: with approximation, off-policy targets and bootstrapping together, learning can
   diverge rather than merely converge slowly; the three ingredients are individually fine and
   jointly dangerous; on-policy semi-gradient TD with linear features converges to a bounded
   error, but the bound depends on the feature choice; a concrete instance measured in this
   repo: at a step size of 0.5 a Fourier basis diverges within roughly fifty steps while a
   polynomial basis on the same problem stays bounded but fits poorly — the failure is a
   property of the feature scaling, not of one basis being universally worse.

5. **`heading: 'What this costs you'`** — no formula. Establish: you trade guarantees for
   reach; a diverged run is loud but a poorly generalising one is quiet, and the second is
   more common; the error a method converges to is now a property of the features rather than
   of the algorithm, so effort moves from tuning learning rules to designing representations;
   deep RL replaces hand-designed features with learned ones, which does not remove the
   problem so much as move it into the network.

- [ ] **Step 2: Register the chapter**

```ts
import { faTheory } from './fa';
```
```ts
  fa: faTheory,
```

- [ ] **Step 3: Run the tests**

Run: `npx vitest run src/data/theory/theory.test.ts`
Expected: PASS.

- [ ] **Step 4: Verify in a browser**

`npm run dev`, `#/module/fa`, Theory tab. Five sections, two formulas, working lab link, clean
console.

- [ ] **Step 5: Full gate and commit**

```bash
npm run lint && npm run typecheck && npm test
git add src/data/theory
git commit -m "Add the Chapter 9-10 theory narrative"
```

---

### Task 8: Chapter 13 — Policy Gradient Methods

**Files:**
- Create: `src/data/theory/pg.ts`
- Modify: `src/data/theory/index.ts`

**Interfaces:**
- Consumes: `TheorySection` from `./types`.
- Produces: `pgTheory: readonly TheorySection[]`, registered under `pg`.

- [ ] **Step 1: Write the narrative**

Create `src/data/theory/pg.ts` exporting `pgTheory` with these five sections.

1. **`heading: 'Optimising the policy directly'`** — no formula. Establish: every method so far
   learned values and derived a policy from them by maximising; that has three costs — the
   policy is deterministic when the best policy may be stochastic, a small value change can
   swing the action choice discontinuously, and the maximisation is awkward over continuous
   action spaces; parameterising the policy itself and adjusting its parameters to increase
   expected return avoids all three.

2. **`heading: 'The gradient you can estimate'`** — formula
   `{ name: 'Policy gradient theorem', latex: '\\nabla J(\\theta) = \\mathbb{E}_\\pi\\!\\left[\\sum_a q_\\pi(s,a)\\, \\nabla \\pi(a\\mid s,\\theta)\\right]' }`.
   Establish: performance depends on the parameters through both the action choices and the
   distribution of states you end up in; the second dependence involves the environment and
   looks intractable; the policy gradient theorem's content is that it drops out, leaving an
   expectation involving only action values and the gradient of the policy — which is why any
   of this is possible.

3. **`heading: 'REINFORCE'`** — formula
   `{ name: 'REINFORCE update', latex: '\\theta_{t+1} = \\theta_t + \\alpha\\, G_t \\nabla \\ln \\pi(A_t\\mid S_t,\\theta)' }`.
   Establish: sample a full episode, and for each action taken push its log-probability up in
   proportion to the return that followed; the log form comes from dividing the policy
   gradient by the policy, which is what converts the sum over actions into an expectation you
   can sample; it is unbiased and it works, and its variance is severe because a whole
   episode's return is credited to every single action in it.

4. **`heading: 'Baselines and advantage'`** — formula
   `{ name: 'Advantage', latex: 'A_\\pi(s,a) = q_\\pi(s,a) - v_\\pi(s)' }`.
   `lab: { moduleId: 'pg', note: 'The lab shows the same policy trained with and without a baseline, where the difference is in how noisy the ascent is rather than where it ends up.' }`
   Establish: subtracting any function of state from the return leaves the gradient unbiased,
   because that term has zero expectation under the policy; subtracting an estimate of the
   state's value replaces "how good was this return" with "how much better than expected",
   which is what actually carries information about the action; that difference is the
   advantage, and learning a value function alongside the policy to compute it is what makes a
   method actor-critic — the critic reduces variance rather than choosing actions.

5. **`heading: 'What this costs you'`** — no formula. Establish: policy gradients are on-policy
   by construction, so data collected under an old policy is not directly reusable and sample
   efficiency suffers; they ascend a non-convex objective and converge to a local optimum;
   they are sensitive to step size in a specific way — one bad update changes the data
   distribution the next update learns from, so a step that is too large can destroy a working
   policy irrecoverably; limiting how far the policy moves per update, by clipping the ratio
   between new and old action probabilities, is what the modern methods add and why they are
   stable enough to use.

- [ ] **Step 2: Register the chapter**

```ts
import { pgTheory } from './pg';
```
```ts
  pg: pgTheory,
```

- [ ] **Step 3: Run the tests**

Run: `npx vitest run src/data/theory/theory.test.ts`
Expected: PASS.

- [ ] **Step 4: Verify in a browser**

`npm run dev`, `#/module/pg`, Theory tab. Five sections, three formulas, working lab link,
clean console.

- [ ] **Step 5: Full gate and commit**

```bash
npm run lint && npm run typecheck && npm test
git add src/data/theory
git commit -m "Add the Chapter 13 theory narrative"
```

---

### Task 9: End-to-end coverage, docs, and the final gate

**Files:**
- Modify: `e2e/navigation.spec.ts`, `README.md`
- Test: `e2e/navigation.spec.ts`

**Interfaces:**
- Consumes: the eight registered chapters; `MODULE_IDS` from `e2e/helpers.ts`.
- Produces: nothing later tasks depend on.

- [ ] **Step 1: Read the existing test**

Open `e2e/navigation.spec.ts` and find the test named `no raw LaTeX source leaks into rendered
prose`. Note how it navigates and what it asserts — the new test follows its idiom rather than
inventing one. `MODULE_IDS` is already imported at the top of this file, and `ModuleDetail`
defaults to the `learn` tab, so navigating to a module lands on the theory tab without a click.

- [ ] **Step 2: Write the failing test**

Add to `e2e/navigation.spec.ts`:

```ts
test('every registered theory narrative renders as prose and math', async ({ page }) => {
  // The narratives are data-driven, so a body that smuggled in raw LaTeX would render as
  // visible source rather than failing to build. The existing pg-only test covers one module;
  // this covers every chapter as it lands.
  for (const id of MODULE_IDS) {
    await page.goto(`/#/module/${id}`);

    // Detect the narrative by its own card heading. Three lab components also use <h4>, so a
    // heading-level probe would be ambiguous; this name is unique to TheoryNarrative.
    const dialog = page.getByRole('dialog');
    if ((await dialog.getByRole('heading', { level: 3, name: 'Theory' }).count()) === 0) {
      continue; // no narrative registered for this chapter yet
    }

    // Math rendered rather than dropped: KaTeX leaves its own markup behind.
    await expect(dialog.locator('.katex').first()).toBeVisible();

    // Same tree walk as the test above, and for the same reason: KaTeX embeds the TeX source
    // in an annotation node, so anything inside .katex must be skipped or every rendered
    // formula reads as a leak.
    const leaks = await page.evaluate(() => {
      const bad: string[] = [];
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let node: Node | null;
      while ((node = walk.nextNode())) {
        const parent = (node as Text).parentElement;
        if (parent?.closest('.katex') || parent?.closest('pre')) continue;
        const text = node.textContent ?? '';
        if (/\$[^$]{1,40}\$/.test(text) || /\\[a-zA-Z]{2,}/.test(text) || /_\{[^}]+\}/.test(text)) {
          bad.push(text.trim().slice(0, 80));
        }
      }
      return bad;
    });

    expect(leaks, `unrendered LaTeX in the ${id} narrative`).toEqual([]);
  }
});
```

- [ ] **Step 3: Run it to verify it passes against real content**

Run: `npx playwright test e2e/navigation.spec.ts --project=desktop`
Expected: PASS.

Then verify it can fail: temporarily add `\\frac{1}{2}` to any chapter's `body`, re-run, and
confirm it goes red on that module. Remove it and confirm green. A test that cannot fail is
worse than no test.

- [ ] **Step 4: Update the README**

In `README.md`, find the sentence describing the theory tab. Replace the description so it
says each module carries a guided narrative with formulas introduced where they are motivated,
and that the concepts, algorithms and formula lists remain below it as reference. Do not
restate a module or test count — those numbers have gone stale twice in this repo already;
if a count is already written there, verify it against `npm test` output rather than adjusting
it from memory.

- [ ] **Step 5: Run the full gate**

Run each and confirm:

```bash
npm run lint
npm run typecheck
npm test
npm run build
npx playwright test --project=desktop
npx playwright test --project=mobile
```

- [ ] **Step 6: Verify the production build**

Lab chunks are code-split and KaTeX is a deferred dynamic import, so a broken import passes
against the dev server and fails only in the built output.

```bash
npm run preview
```

Open `#/module/bandits` and one other module, confirm the narratives render with math and the
console is clean.

- [ ] **Step 7: Commit**

```bash
git add e2e/navigation.spec.ts README.md
git commit -m "Cover the theory narratives end to end and document them"
```

---

## Not yet covered

Phase 2, in its own spec: Chapter 11 (off-policy with function approximation, the deadly
triad) and Chapter 12 (eligibility traces as a module rather than only a lab). Also still
uncovered, and out of scope here: Chapter 8's prioritised sweeping, expected versus sample
updates, trajectory sampling and decision-time planning.

## Self-review

**Spec coverage.** Data model → Task 1 Step 3. Registry and one-file-per-chapter → Task 1
Step 4 plus a registration step in Tasks 2–8. Rendering, including the `<h3>`/`<h4>` nesting
and the omit-when-absent rule → Task 1 Steps 8–9. The three honesty mechanisms → the citation
tests in Task 1 Step 1, the correctness notes on Tasks 5, 6 and 7, and the attribution
instruction in Task 6. Voice and audience → Global Constraints, with Task 1's full text as the
exemplar. Unit tests → Task 1 Step 1. E2E → Task 9. Delivery order (foundation with the first
chapter, then one chapter per unit in curriculum order) → task order. The spec's eight-module
table maps one-to-one onto Tasks 1–8.

**Two deliberate deviations from the spec.**

1. **The prose-vs-constants check is stronger than specified.** The spec said the test asserts
   the chapter's combined body contains `String(constant)`. Unscoped containment is a weak
   test: `String(EVAL_SWEEPS)` is `"10"`, which would match incidentally almost anywhere in
   900 words, so the check would pass even after the constant changed. Replaced with a `cites`
   array on each section, giving three assertions — the cited name must be a constant the code
   owns, the declared value must equal the live constant, and the section's own body must
   contain it. Task 1 Step 7 verifies both failure modes by mutation before any chapter is
   written.
2. **Tasks 2–8 specify structure and content rather than finished sentences.** Task 1 carries
   its chapter's prose in full as the exemplar; the rest carry exact headings, exact LaTeX,
   exact citations, and the specific claims each body must establish. Writing all eight
   narratives verbatim here would reproduce the entire deliverable in the plan and make
   execution pure transcription, while the actual risk in this work — a fluent, wrong
   explanation — is caught by per-chapter review against the book and the code, not by having
   written the sentences earlier. An implementer still invents no structure and no facts.

**Placeholder scan.** No "TBD" or "handle edge cases". Every code step has real code. The
per-chapter content steps enumerate concrete claims and exact LaTeX rather than saying "write
the theory". Task 9 Step 4 deliberately does not prescribe a README sentence verbatim, because
the surrounding text must be read first and its counts verified — the instruction says what to
check and what not to invent.

**Type consistency.** `TheorySection`, `TheoryCitation` and `TheoryRegistry` are defined once
in Task 1 Step 3 and referenced unchanged. `theoryFor` keeps one signature throughout. Each
chapter's export follows one convention — `<id>Theory` — and the registry key matches the
module id in `curriculum.ts` (`bandits`, `mdps`, `dp`, `mc`, `td`, `planning`, `fa`, `pg`); the
Task 1 test asserts that correspondence rather than trusting it. `TheoryNarrative`'s props
(`sections`, `accent`) match its call site in Task 1 Step 9.

**One risk carried into execution.** The `cites` mechanism only protects figures a chapter
chooses to cite. A chapter that states a number without citing it is invisible to the suite —
so a reviewer's first check on each chapter should be whether any figure in the prose belongs
in `cites` and was left out.

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { modules } from '../curriculum';
import { labCount } from '../../components/labRegistry';
import { anchorFor, findAnchor, sectionForFormula, theory, theoryFor } from './index';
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
import { CHAIN_GAMMA } from '../../rl/traces';
import {
  DEFAULT_TRIAD_CONFIG,
  INITIAL_WEIGHTS as BAIRD_INITIAL_WEIGHTS,
  SOLID_TARGET as BAIRD_W6,
  runBaird as runBairdChapter11,
  value as bairdValue,
} from '../../rl/baird';
import {
  LEFT_REWARD as WALK_LEFT_REWARD,
  NUM_STATES as WALK_STATES,
  RIGHT_REWARD as WALK_RIGHT_REWARD,
  TRUE_VALUES as WALK_TRUE_VALUES,
} from '../../rl/nstep';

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
  CHAIN_GAMMA: String(CHAIN_GAMMA),
  WALK_STATES: String(WALK_STATES),
  WALK_LEFT_REWARD: String(WALK_LEFT_REWARD),
  WALK_RIGHT_REWARD: String(WALK_RIGHT_REWARD),
  // Both ends of the true value function, from the array the error is measured against — so the
  // prose cannot state a range the walk does not have.
  WALK_LOW_VALUE: WALK_TRUE_VALUES[0].toFixed(1),
  WALK_EDGE_VALUE: WALK_TRUE_VALUES[WALK_STATES - 1].toFixed(1),
  BAIRD_W6_INITIAL: String(BAIRD_INITIAL_WEIGHTS[BAIRD_W6]),
  /**
   * Where TDC actually is after the run the figure performs — measured, not remembered.
   *
   * The prose says the values sit near 1.9 and are therefore nowhere near the answer, which is a
   * claim about this method on this problem at this step count. Retuning any of the three would
   * change the number, and this is the arrangement where the paragraph finds out.
   */
  TDC_VALUE_AT_5000: bairdValue(
    runBairdChapter11({ ...DEFAULT_TRIAD_CONFIG, method: 'tdc' }, 5000, 1).weights,
    0,
    'aliased'
  ).toFixed(1),
};

/**
 * Does the prose state this exact figure?
 *
 * Plain substring matching is too loose for numbers: "0.95" contains "0.9", so citing both the
 * gridworld's discount and the maze's in one section would let the 0.9 assertion pass without
 * 0.9 ever appearing. Requiring a non-numeric boundary on both sides closes that.
 */
function statesFigure(body: string, value: string): boolean {
  const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![\\d.])${escaped}(?!\\d)`).test(body);
}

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

  it('contain no control characters other than the newlines separating paragraphs', () => {
    /**
     * Bodies are template literals, so a TeX command written into one is eaten by JavaScript's
     * escape rules before any test can see a backslash. Several common ones become control
     * characters — \frac is a form feed followed by "rac", \tau and \theta are tabs, \beta is a
     * backspace, \nabla is a newline — which corrupt the prose invisibly rather than showing up as
     * a visible leak. This catches that half.
     */
    for (const { id, index, section } of allSections) {
      const offenders = [...section.body]
        .map((ch, at) => ({ code: ch.charCodeAt(0), at }))
        .filter(c => c.code < 32 && c.code !== 10);
      expect(offenders, `${id}[${index}] body has control characters`).toEqual([]);
    }
  });
});

/**
 * The other half of the same problem, and it can only be checked in the source. An unrecognised
 * escape in a template literal silently drops its backslash: `\alpha` becomes "alpha", `\sum`
 * becomes "sum". Nothing is corrupted and nothing looks wrong at runtime — the prose just reads as
 * though a word were missing its symbol. No DOM or runtime-string assertion can detect it, so this
 * reads the chapter files and requires that body literals contain no backslash at all.
 */
describe('chapter source files', () => {
  const dir = join(process.cwd(), 'src/data/theory');
  const chapterFiles = readdirSync(dir).filter(
    f => f.endsWith('.ts') && !['index.ts', 'types.ts', 'theory.test.ts'].includes(f)
  );

  it('finds one file per registered chapter', () => {
    expect(chapterFiles.length).toBe(entries.length);
  });

  it('use no backslash inside a body literal', () => {
    for (const file of chapterFiles) {
      const src = readFileSync(join(dir, file), 'utf8');
      const bodies = [...src.matchAll(/body:\s*`([\s\S]*?)`,\n/g)].map(m => m[1]);
      expect(bodies.length, `${file}: no body literals matched`).toBeGreaterThan(0);
      bodies.forEach((body, i) => {
        expect(body.includes('\\'), `${file} body[${i}] contains a backslash`).toBe(false);
      });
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

  it('point at a plate that chapter actually has', () => {
    /**
     * The figure number is what the link scrolls to, and a number past the end of a chapter's labs
     * would scroll to nothing — a dead pointer again, in the quietest possible way. Checked against
     * the registry the labs tab renders from, so adding a lab cannot make this pass by accident and
     * removing one cannot make it fail silently.
     */
    for (const { id, index, section } of allSections) {
      if (!section.lab) continue;
      const figure = section.lab.figure ?? 1;
      const available = labCount(section.lab.moduleId);
      expect(figure, `${id}[${index}] lab figure`).toBeGreaterThanOrEqual(1);
      expect(figure, `${id}[${index}] lab figure, chapter has ${available}`).toBeLessThanOrEqual(
        available
      );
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
        expect(
          statesFigure(section.body, cite.value),
          `${id}[${index}] body should state ${cite.name} as "${cite.value}"`
        ).toBe(true);
      }
    }
  });

  it('matches figures on numeric boundaries, not as substrings', () => {
    // Guards the guard: if statesFigure ever loosens back to substring matching, citing 0.9
    // would silently be satisfied by 0.95 and a stale discount would ship.
    expect(statesFigure('the discount is 0.95 here', '0.9')).toBe(false);
    expect(statesFigure('the discount is 0.9 here', '0.9')).toBe(true);
    expect(statesFigure('after 1000 steps', '10')).toBe(false);
    expect(statesFigure('after 10 steps', '10')).toBe(true);
    expect(statesFigure('a return of -13 per episode', '-13')).toBe(true);
    expect(statesFigure('a return of -130 per episode', '-13')).toBe(false);
  });
});

/**
 * The converse of "cited figures actually appear in the prose": nothing above stops the next edit
 * from stating a number that is not backed by a citation at all, since the loop above only ever
 * walks `cites`, never the body's own digits. That has so far only been caught by a reviewer
 * reading the prose against the code by eye.
 *
 * `TD(0)` is the one digit in a body that this deliberately does not require a citation for: it
 * names an algorithm by its parameter the way "SARSA" or "Q-learning" names one by its acronym,
 * not a measured figure any lab owns, so it has no live constant to check it against. It is
 * stripped before scanning rather than folded into CITABLE, which exists only for figures the code
 * actually owns.
 */
describe('bare figures in the body', () => {
  /**
   * Keyed by chapter, not applied globally. A global strip would silently exempt any future
   * chapter that happened to write the same characters meaning something else, which is a hole
   * that widens quietly — an exemption should have to be claimed by the chapter that needs it.
   */
  const NOTATION_EXEMPT: Record<string, RegExp> = {
    traces: /TD\(0\)/g,
  };

  function digitRuns(id: string, body: string): string[] {
    const exempt = NOTATION_EXEMPT[id];
    const scanned = exempt ? body.replace(exempt, '') : body;
    return [...scanned.matchAll(/-?\d+(?:\.\d+)?/g)].map(m => m[0]);
  }

  it('finds digit runs to check', () => {
    // Guards the guard: if this regex stopped matching, every section below would compare an
    // empty list against an empty list and the rule would pass having checked nothing.
    const total = allSections.reduce(
      (sum, { id, section }) => sum + digitRuns(id, section.body).length,
      0
    );
    expect(total).toBeGreaterThan(5);
  });

  it('backs every digit run in the body with a citation for that section', () => {
    for (const { id, index, section } of allSections) {
      const cited = new Set((section.cites ?? []).map(cite => cite.value));
      for (const run of digitRuns(id, section.body)) {
        expect(cited.has(run), `${id}[${index}] body states "${run}" with no cites entry for it`).toBe(true);
      }
    }
  });

  it('keeps no exemption that its chapter has stopped needing', () => {
    // An exemption outlives the prose that justified it. Without this, a chapter could drop the
    // notation and leave behind a standing licence to write that figure uncited.
    for (const [id, pattern] of Object.entries(NOTATION_EXEMPT)) {
      const chapter = allSections.filter(s => s.id === id);
      expect(chapter.length, `exemption for unknown chapter "${id}"`).toBeGreaterThan(0);
      const used = chapter.some(({ section }) => new RegExp(pattern.source).test(section.body));
      expect(used, `chapter "${id}" no longer contains ${pattern.source}; drop the exemption`).toBe(true);
    }
  });
});

describe('typesetting', () => {
  /**
   * Typewriter marks, in prose set in a text serif.
   *
   * The audit found fifty-five straight apostrophes and eight straight double quotes across the
   * narratives — the most visible typesetting error a serif page can have, and the sort that
   * arrives one paragraph at a time and is never noticed as a whole. Checked here rather than left
   * to a proofread, because the next paragraph written will contain one.
   *
   * The prime and double-prime are not exempted. Nothing on this site measures feet or inches, and
   * every quantity that could is set as maths, where KaTeX owns the glyph.
   */
  const TYPEWRITER: [string, RegExp][] = [
    ['straight apostrophe', /'/],
    ['straight double quote', /"/],
    ['three dots for an ellipsis', /\.\.\./],
    ['a double space', /\S {2,}\S/],
  ];

  it('sets the narrative in typographic marks', () => {
    for (const { id, index, section } of allSections) {
      for (const [name, pattern] of TYPEWRITER) {
        const fields = [section.body, section.heading, section.note ?? ''];
        for (const field of fields) {
          expect(pattern.test(field), `${id}[${index}] has a ${name}`).toBe(false);
        }
      }
    }
  });

  it('sets the chapter furniture the same way', () => {
    // The prose fields only. A URL is not prose and an apostrophe in one is a character in an
    // address, which is why `resources[].url` is not in this list.
    for (const mod of modules) {
      const prose = [
        mod.title,
        mod.subtitle,
        mod.blurb,
        mod.keyInsight,
        mod.vizDescription,
        ...mod.concepts,
        ...mod.algorithms,
        ...mod.resources.map(r => r.title),
      ];
      for (const [name, pattern] of TYPEWRITER) {
        for (const field of prose) {
          expect(pattern.test(field), `${mod.id} "${field.slice(0, 40)}" has a ${name}`).toBe(false);
        }
      }
    }
  });

  it('finds marks to look for', () => {
    // Guards the guard: a pattern that had stopped matching would make both tests above vacuous.
    expect(TYPEWRITER.every(([, pattern]) => pattern.test(`he said "it's fine"...  now`))).toBe(true);
  });
});

describe('margin glosses and the lines they annotate', () => {
  const glossed = allSections.filter(({ section }) => section.note !== undefined);

  it('finds glosses to check', () => {
    // Guards the guard: an empty list would make every assertion below vacuous.
    expect(glossed.length).toBeGreaterThan(8);
  });

  it('anchors every gloss to a phrase that is actually in its body', () => {
    /**
     * The assertion the whole arrangement rests on. A gloss whose anchor is not in the body has no
     * line to sit beside, so it falls back to the head of the section — which is where they all sat
     * before, with nothing in the text saying where they belonged. That failure is invisible on the
     * page: the note still renders, in a place that looks deliberate.
     */
    for (const { id, index, section } of glossed) {
      const anchor = anchorFor(section);
      expect(anchor, `${id}[${index}] gloss has no anchor`).toBeDefined();

      const found = section.body
        .split(/\n\s*\n/)
        .some(paragraph => findAnchor(paragraph, anchor!) !== -1);
      expect(found, `${id}[${index}] anchor "${anchor}" is not in the body`).toBe(true);
    }
  });

  it('takes the term before the dash when no anchor is declared', () => {
    const traces = theory.traces.find(s => s.note?.startsWith('eligibility trace'))!;
    expect(traces.noteAnchor).toBeUndefined();
    expect(anchorFor(traces)).toBe('eligibility trace');
  });

  it('drops a leading article, because the prose will not repeat one', () => {
    const triad = theory.triad.find(s => s.note?.startsWith('the deadly triad'))!;
    expect(anchorFor(triad)).toBe('deadly triad');
  });

  it('requires a word boundary at the start and allows any ending', () => {
    // "trace" has to mark the "trace" in "traces"; it must not mark the one in "retrace".
    expect(findAnchor('the traces decay', 'trace')).toBe(4);
    expect(findAnchor('we retrace the walk', 'trace')).toBe(-1);
    expect(findAnchor('Bootstrapped, once', 'bootstrapped')).toBe(0);
    expect(findAnchor('nothing here', 'model')).toBe(-1);
  });
});

describe('the chapter equation summary, and the narrative it duplicates', () => {
  /**
   * Seventeen of the thirty-eight equations a chapter lists are the same equation its narrative
   * already builds to, printed twice on one tab. Neither copy is going: an argument needs its
   * equation where it arrives at it, and a chapter is entitled to list its equations together. What
   * these check is that the link between them is real and that it is not lying in either direction.
   */
  it('finds the section that motivates a duplicated equation', () => {
    let linked = 0;
    for (const mod of modules) {
      const sections = theoryFor(mod.id) ?? [];
      for (const formula of mod.formulas) {
        const at = sectionForFormula(mod.id, formula.latex);
        if (at === undefined) continue;
        linked++;
        expect(at, `${mod.id} "${formula.name}"`).toBeGreaterThanOrEqual(1);
        expect(at, `${mod.id} "${formula.name}" past the end`).toBeLessThanOrEqual(sections.length);
        // The section it names must actually carry that equation, not merely exist.
        expect(sections[at - 1].formula, `${mod.id} "${formula.name}" section has no formula`)
          .toBeDefined();
      }
    }
    // Guards the guard: a matcher that had quietly stopped matching would pass every assertion
    // above by never entering the loop body.
    expect(linked, 'equations linked to a section').toBeGreaterThan(10);
  });

  it('claims no section for an equation no narrative states', () => {
    // Notation the chapters use, rearranged into something none of them says. If this resolved,
    // the matcher is comparing something looser than the equation.
    expect(
      sectionForFormula('td', 'V(S_t) \\leftarrow V(S_t) + \\beta\\,[\\,R_{t+1}\\,]')
    ).toBeUndefined();
    expect(sectionForFormula('not-a-chapter', 'x = 1')).toBeUndefined();
  });

  it('matches through spacing, not through meaning', () => {
    /**
     * The normalising is only allowed to ignore what the typesetter put there. A different symbol,
     * or a comma that is part of the notation rather than part of the spacing, has to stay a
     * different equation — otherwise the summary would cross-reference a section saying something
     * else.
     */
    const sarsa = modules.find(m => m.id === 'td')!.formulas.find(f => f.name === 'SARSA')!;
    const at = sectionForFormula('td', sarsa.latex);
    expect(at).toBeDefined();

    // A different symbol.
    expect(sectionForFormula('td', sarsa.latex.replace('\\alpha', '\\beta'))).toBeUndefined();
    // A comma from the notation, not from the spacing: Q(S_t,A_t) is not Q(S_t A_t).
    expect(sectionForFormula('td', sarsa.latex.replace(/,/g, ' '))).toBeUndefined();

    // What it must see through: spacing macros and braces the typesetter put there.
    expect(sectionForFormula('td', sarsa.latex.replace('\\alpha', '\\alpha\\,'))).toBe(at);
    expect(sectionForFormula('td', sarsa.latex.replace('[R_{t+1}', '[\\,R_{t+1}'))).toBe(at);
  });
});

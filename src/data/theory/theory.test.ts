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

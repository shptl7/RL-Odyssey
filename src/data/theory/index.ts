import type { TheoryRegistry, TheorySection } from './types';
import { banditsTheory } from './bandits';
import { mdpsTheory } from './mdps';
import { dpTheory } from './dp';
import { mcTheory } from './mc';
import { tdTheory } from './td';
import { planningTheory } from './planning';
import { faTheory } from './fa';
import { pgTheory } from './pg';
import { tracesTheory } from './traces';
import { triadTheory } from './triad';

/**
 * Chapters keyed by module id. A module absent from this map renders its theory tab exactly
 * as it did before narratives existed, which is what lets chapters ship one at a time.
 */
export const theory: TheoryRegistry = {
  bandits: banditsTheory,
  mdps: mdpsTheory,
  dp: dpTheory,
  mc: mcTheory,
  td: tdTheory,
  planning: planningTheory,
  fa: faTheory,
  pg: pgTheory,
  traces: tracesTheory,
  triad: triadTheory,
};

export function theoryFor(moduleId: string): readonly TheorySection[] | undefined {
  return theory[moduleId];
}

/**
 * Two spellings of one equation, reduced to the same string.
 *
 * Spacing macros and braces are notation for the typesetter, not part of what the equation says, so
 * `\alpha\,[R_n - Q_n]` and `\alpha [ R_n - Q_n ]` have to compare equal. Nothing else is stripped:
 * a different symbol, a different subscript or a missing term all survive this and stay different
 * equations, which is the only reason a match here means anything.
 */
function canonical(latex: string): string {
  return latex
    .replace(/\\left|\\right|\\!|\\;|\\:|\\,/g, '')
    .replace(/[\s{}]/g, '')
    .toLowerCase();
}

/**
 * Which section of a chapter's narrative motivates a given equation, 1-based, or undefined.
 *
 * Seventeen of the thirty-eight equations in the chapter summaries are the same equation the
 * narrative above already builds to — the same characters, twice on one tab, with nothing saying
 * so. Neither copy should go: the narrative needs its equation where the argument arrives at it,
 * and a chapter is entitled to list its equations in one place. What was missing was the link
 * between them, and computing it here means it cannot come loose from either side.
 *
 * The twenty-one with no match are not an omission. They are the equations a chapter states that
 * this narrative does not build to, which is what an equation summary is for.
 */
export function sectionForFormula(moduleId: string, latex: string): number | undefined {
  const sections = theory[moduleId];
  if (!sections) return undefined;

  const wanted = canonical(latex);
  const index = sections.findIndex(
    section => section.formula !== undefined && canonical(section.formula.latex) === wanted
  );
  return index === -1 ? undefined : index + 1;
}

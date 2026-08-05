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

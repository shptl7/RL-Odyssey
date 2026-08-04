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

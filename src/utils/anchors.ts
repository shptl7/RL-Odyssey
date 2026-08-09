/**
 * The ids a chapter's own parts carry, so one part can cite another and be followed.
 *
 * Both are chapter-numbered. Every chapter has a §2 and most have a fig. 2, so an id that did not
 * say which chapter would be a collision waiting for the day two of them render at once.
 *
 * They live here rather than beside the components that render them because both sides of a
 * citation need them: the narrative writes the id, and the equation summary at the foot of the
 * chapter writes the link. A helper each component owned would be two spellings of one convention.
 */

/** A numbered section of a chapter's narrative. `section` is 1-based, matching the printed §n.m. */
export function sectionDomId(chapter: number, section: number): string {
  return `sec-${chapter}-${section}`;
}

/** A plate. `index` is 1-based: 1 is the primary simulation, 2 onwards are the extra labs. */
export function figureDomId(chapter: number, index: number): string {
  return `fig-${chapter}-${index}`;
}

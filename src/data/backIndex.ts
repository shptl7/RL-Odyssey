import { modules } from './curriculum';
import { theory } from './theory';
import { chapterNumber } from './grid';

/**
 * The index at the back of the volume.
 *
 * A printed book puts one here for the reader who knows what they are looking for and not where it
 * is. This site had no such reader: every route in is a chapter, so someone who half-remembers
 * something about importance sampling has to open chapters until they find it.
 *
 * Built from what the chapters already declare, so it cannot describe a site that is not there.
 * Three sources, in descending order of how precisely they can point:
 *
 *   the margin glosses  — a term and the exact section that defines it, so these get a §
 *   the concept lists   — what a chapter covers, so these get the chapter
 *   the algorithm lists — the same, and often the name a reader actually remembers
 */

export interface IndexReference {
  readonly moduleId: string;
  readonly chapter: number;
  /** 1-based section, when the site can point exactly. Undefined means the chapter as a whole. */
  readonly section?: number;
}

export interface IndexEntry {
  /** As it is set on the page. */
  readonly term: string;
  /** What it alphabetises under: no leading article, no case, no punctuation. */
  readonly sortKey: string;
  readonly references: readonly IndexReference[];
}

/**
 * Words that keep their capital when a term is lowered to index case.
 *
 * A book index sets its entries in lower case and lets proper nouns and acronyms keep theirs, which
 * is why this list exists rather than a blanket `toLowerCase`. Anything written in full capitals is
 * kept automatically — that covers SARSA, DQN, PPO and the rest without naming them — so this holds
 * only the mixed-case names an automatic rule cannot recognise.
 */
const KEEP_CAPITAL = new Set([
  'Q',
  'Bellman',
  'Monte',
  'Carlo',
  'Markov',
  'Dyna',
  'Dyna-Q',
  'Dyna-Q+',
  'Thompson',
  'Baird',
  'Bairds',
  'Q-Learning',
  'Q-learning',
  'Fourier',
  'CartPole',
  'MountainCar',
  'PyTorch',
  'NumPy',
]);

/**
 * Is this word an acronym — SARSA, UCB, GPI, TD(0), A2C, SARSA(λ)?
 *
 * Judged on the Latin letters alone, because the parameter hanging off several of these is Greek
 * and lowercase: `word === word.toUpperCase()` is false for `SARSA(λ)` and `TD(λ)`, which lowered
 * two of the site's most-used names to "sarsa(λ)" and "td(λ)". Two letters minimum, so `q_π` and
 * `v_π` stay the lowercase variables they are.
 */
function isAcronym(word: string): boolean {
  const latin = word.replace(/[^A-Za-z]/g, '');
  return latin.length >= 2 && latin === latin.toUpperCase();
}

/**
 * Is this word one of the names that keeps its capital?
 *
 * Compared with apostrophes stripped, so the set holds one spelling of a possessive rather than
 * two. It held `Baird's` with a typewriter apostrophe, and the day the prose was set in typographic
 * marks the site's own counterexample quietly became "baird’s counterexample" in the index — a
 * lookup failing open, which is the way this kind of table always breaks.
 */
function isName(word: string): boolean {
  return KEEP_CAPITAL.has(word.replace(/['’]/g, ''));
}

/** Lower a title-cased term to index case, leaving the names that have to keep their capitals. */
function toIndexCase(term: string): string {
  return term
    .split(' ')
    .map(word => {
      if (isAcronym(word)) return word;
      if (isName(word)) return word;
      // A hyphenated compound may carry a name on either side: Dyna-Q+, Q-Learning, Monte-Carlo.
      if (word.includes('-') && word.split('-').some(isName)) {
        return word
          .split('-')
          .map(part => (isName(part) || isAcronym(part) ? part : part.toLowerCase()))
          .join('-');
      }
      return word.toLowerCase();
    })
    .join(' ');
}

/**
 * Alphabetisation ignores the case and the punctuation, the way an index does, and a trailing
 * plural with it: the concept lists say "Eligibility Traces" and a margin gloss defines "eligibility
 * trace", and an index with both, adjacent, pointing at the same chapter is an index that has not
 * been made.
 */
function sortKeyFor(term: string): string {
  return term
    .toLowerCase()
    .replace(/[^a-z0-9λαγεπ ]/g, '')
    .trim()
    .replace(/(\w{4,})s$/, '$1');
}

/** The leading article is not part of the term and an index does not set one. */
function stripArticle(term: string): string {
  return term.replace(/^(the|a|an) /i, '');
}

/**
 * "A2C, A3C" is two entries, and so is "Exploration vs. Exploitation" — the syllabus lines were
 * written as a list of what a chapter contains, and an index wants the things themselves.
 *
 * Only the comma and "vs.", and only with spaces around them, so a hyphenated name stays whole and
 * "q(s,a)" is not cut in half by its own comma.
 *
 * The ampersand is deliberately not a separator, and a lopsided split is rejected outright, both for
 * the same reason. "Forward & Backward Views" and "Sample vs. Distribution Models" are ellipses —
 * the noun belongs to both halves — and splitting them leaves entries reading "forward" and
 * "sample", pointing at a chapter and meaning nothing. When one side is a single word and the other
 * is not, that is the shape an ellipsis has, so the term stays whole. A coarse index entry costs a
 * reader a line to scan; a wrong one costs them the search.
 */
function splitCompound(term: string): string[] {
  const parts = term
    .split(/ vs\.? |, /)
    .map(part => part.trim())
    .filter(part => part.length > 1);

  if (parts.length < 2) return [term];

  const single = parts.filter(part => !part.includes(' ')).length;
  const balanced = single === 0 || single === parts.length;
  return balanced ? parts : [term];
}

/**
 * A margin gloss is `term — definition`. The half before the dash is the term being defined, and
 * the section it sits in is where the definition is, which is the most precise reference the site
 * can make. Anything without the dash is not a gloss and is skipped rather than guessed at.
 */
function glossTerm(note: string): string | undefined {
  const at = note.indexOf('—');
  if (at === -1) return undefined;
  const term = note.slice(0, at).trim();
  return term.length > 0 && term.length < 60 ? term : undefined;
}

function referenceKey(reference: IndexReference): string {
  return `${reference.moduleId}:${reference.section ?? ''}`;
}

/**
 * Every entry, alphabetised, with its references merged.
 *
 * Computed once at module scope. It is a few hundred string operations over data that cannot change
 * at runtime, and the landing page renders it on first paint.
 */
export const backIndex: readonly IndexEntry[] = (() => {
  const collected = new Map<string, { term: string; references: Map<string, IndexReference> }>();

  const add = (rawTerm: string, reference: IndexReference) => {
    const term = stripArticle(toIndexCase(rawTerm.trim()));
    const key = sortKeyFor(term);
    if (key === '') return;

    let entry = collected.get(key);
    if (!entry) {
      entry = { term, references: new Map() };
      collected.set(key, entry);
    }
    // A glossed term wins the display spelling: it was written as a term, not as a syllabus line.
    if (reference.section !== undefined) entry.term = term;
    entry.references.set(referenceKey(reference), reference);
  };

  for (const mod of modules) {
    const chapter = chapterNumber(mod.id);

    // A gloss is already a term — split it and you would be indexing half a definition.
    (theory[mod.id] ?? []).forEach((section, i) => {
      if (!section.note) return;
      const term = glossTerm(section.note);
      if (term) add(term, { moduleId: mod.id, chapter, section: i + 1 });
    });

    for (const concept of mod.concepts) {
      for (const part of splitCompound(concept)) add(part, { moduleId: mod.id, chapter });
    }
    for (const algorithm of mod.algorithms) {
      for (const part of splitCompound(algorithm)) add(part, { moduleId: mod.id, chapter });
    }
  }

  return [...collected.entries()]
    .map(([sortKey, { term, references }]) => ({
      term,
      sortKey,
      references: [...references.values()].sort(
        (a, b) => a.chapter - b.chapter || (a.section ?? 0) - (b.section ?? 0)
      ),
    }))
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey));
})();

/** How a reference is set: `5.2` for a section, `5` for a chapter. */
export function referenceLabel(reference: IndexReference): string {
  return reference.section === undefined
    ? String(reference.chapter)
    : `${reference.chapter}.${reference.section}`;
}

import { describe, expect, it } from 'vitest';
import { backIndex, referenceLabel } from './backIndex';
import { modules } from './curriculum';
import { theory } from './theory';
import { chapterNumber } from './grid';

/**
 * The index is generated, which is the point — it cannot describe a site that is not there. What
 * generation cannot promise is that the entries read like index entries, so that is what these
 * check: the casing rules, the splitting rules, and that every reference points somewhere real.
 */

const moduleIds = new Set(modules.map(m => m.id));
const find = (term: string) => backIndex.find(entry => entry.term === term);

describe('the index as a whole', () => {
  it('has an entry for every chapter to point at', () => {
    expect(backIndex.length).toBeGreaterThan(80);
  });

  it('is alphabetised, and by the sort key rather than by the printed term', () => {
    const keys = backIndex.map(entry => entry.sortKey);
    expect(keys).toEqual([...keys].sort((a, b) => a.localeCompare(b)));
  });

  it('holds each term once', () => {
    expect(new Set(keys()).size).toBe(backIndex.length);
    function keys() {
      return backIndex.map(entry => entry.sortKey);
    }
  });

  it('points every reference at a chapter that exists', () => {
    for (const entry of backIndex) {
      expect(entry.references.length, entry.term).toBeGreaterThan(0);
      for (const reference of entry.references) {
        expect(moduleIds, `${entry.term} → ${reference.moduleId}`).toContain(reference.moduleId);
        expect(reference.chapter, entry.term).toBe(chapterNumber(reference.moduleId));
      }
    }
  });

  it('points every section reference at a section that exists', () => {
    /**
     * The reference that earns the index its keep, and the one that can silently rot: a §5.1 that
     * names a section the chapter does not have would scroll to nothing, and the reader would read
     * that as the site being broken rather than the index being wrong.
     */
    let sectioned = 0;
    for (const entry of backIndex) {
      for (const reference of entry.references) {
        if (reference.section === undefined) continue;
        sectioned++;
        const sections = theory[reference.moduleId] ?? [];
        expect(reference.section, `${entry.term} → ${reference.moduleId}`).toBeGreaterThanOrEqual(1);
        expect(reference.section, `${entry.term} → ${reference.moduleId}`).toBeLessThanOrEqual(
          sections.length
        );
      }
    }
    // Guards the guard: if the glosses stopped producing section references, every assertion above
    // would pass by never running.
    expect(sectioned, 'references naming a section').toBeGreaterThan(8);
  });
});

describe('index case', () => {
  it('lowers a title-cased syllabus line', () => {
    // "Action-Value Methods" in the curriculum; an index sets it down.
    expect(find('action-value methods')).toBeDefined();
    expect(find('optimistic initial values')).toBeDefined();
  });

  it('leaves acronyms alone, including the ones carrying a Greek parameter', () => {
    /**
     * `SARSA(λ)` and `TD(λ)` are not equal to their own `toUpperCase()`, because the parameter is
     * lowercase Greek — the first version of this lowered two of the field's best-known names to
     * "sarsa(λ)" and "td(λ)" and looked deliberate doing it.
     */
    for (const term of ['SARSA', 'SARSA(λ)', 'TD(λ)', 'TD(0)', 'REINFORCE', 'PPO', 'A2C']) {
      expect(find(term), term).toBeDefined();
    }
  });

  it('keeps the capital on a name, in a word and inside a compound', () => {
    for (const term of ['Bellman equations', 'Q-Learning', 'tabular Q-planning', 'Dyna-Q']) {
      expect(find(term), term).toBeDefined();
    }
  });

  it('keeps it on a possessive, whichever apostrophe the prose uses', () => {
    /**
     * The name table held `Baird's` with a typewriter apostrophe. The day the prose was set in
     * typographic marks the lookup stopped matching and the site's own counterexample became
     * "baird’s counterexample" in the index — a table failing open, silently, on a change made
     * three files away.
     */
    expect(find('Baird’s counterexample'), 'Baird’s counterexample').toBeDefined();
    expect(find('baird’s counterexample'), 'lowercased').toBeUndefined();
  });

  it('drops the leading article, and alphabetises without it', () => {
    const triad = find('deadly triad');
    expect(triad, 'the gloss says "the deadly triad"').toBeDefined();
    expect(triad!.sortKey).toBe('deadly triad');
  });
});

describe('splitting a compound term', () => {
  it('splits a balanced list into the things themselves', () => {
    // "Exploration vs. Exploitation" and "A2C, A3C" are lists, not names.
    expect(find('exploration')).toBeDefined();
    expect(find('exploitation')).toBeDefined();
    expect(find('A2C')).toBeDefined();
    expect(find('A3C')).toBeDefined();
  });

  it('leaves an ellipsis whole rather than indexing half of one', () => {
    /**
     * "Sample vs. Distribution Models" means sample models against distribution models — the noun
     * belongs to both halves. Split, it leaves an entry reading "sample", pointing at a chapter and
     * meaning nothing. Same shape as "Forward & Backward Views", which is why the ampersand is not
     * a separator at all.
     */
    expect(find('sample vs. distribution models')).toBeDefined();
    expect(find('sample')).toBeUndefined();
    expect(find('forward & backward views')).toBeDefined();
    expect(find('forward')).toBeUndefined();
  });
});

describe('merging', () => {
  it('folds a plural onto its singular and keeps both references', () => {
    // The concept list says "Eligibility Traces"; a margin gloss defines "eligibility trace".
    const entry = find('eligibility trace');
    expect(entry, 'eligibility trace').toBeDefined();
    expect(entry!.references.length).toBeGreaterThan(1);
    expect(entry!.references.some(r => r.section !== undefined)).toBe(true);
  });

  it('lets a glossed term win the spelling over a syllabus line', () => {
    // Glossed as "bootstrapping" in §5.1, which is where it is defined.
    const entry = find('bootstrapping');
    expect(entry).toBeDefined();
    expect(entry!.references[0].section).toBeDefined();
  });

  it('gathers a term that several chapters cover', () => {
    const triad = find('deadly triad')!;
    expect(triad.references.length).toBeGreaterThan(2);
    // In chapter order, sections after the bare chapter they belong to.
    const labels = triad.references.map(referenceLabel);
    expect(labels).toEqual([...labels].sort((a, b) => Number(a) - Number(b) || a.localeCompare(b)));
  });
});

describe('reference labels', () => {
  it('sets a chapter as a figure and a section as a pair', () => {
    expect(referenceLabel({ moduleId: 'td', chapter: 5 })).toBe('5');
    expect(referenceLabel({ moduleId: 'td', chapter: 5, section: 1 })).toBe('5.1');
  });
});

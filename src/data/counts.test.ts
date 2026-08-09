import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { modules } from './curriculum';

/**
 * The README states how many modules and labs the site has. Those numbers have gone stale four
 * times — once per module added — because nothing tied them to the source. Every figure that *is*
 * tied to the source, through the theory narratives' `cites` mechanism, has never drifted.
 *
 * This closes the class rather than the instance: the counts are derived here and compared against
 * the prose, so adding a module reddens the suite instead of quietly falsifying the README.
 */

const root = process.cwd();
const readme = readFileSync(join(root, 'README.md'), 'utf8');

/**
 * The README with its line wrapping flattened, for assertions about phrases.
 *
 * It is hard-wrapped at 100 characters, so any phrase long enough to be worth checking can have a
 * newline through the middle of it — which is where a wrap happens to fall, not a fact about the
 * content. Two of these assertions failed on exactly that and neither was about anything real.
 */
const prose = readme.replace(/\s+/g, ' ');
const registry = readFileSync(join(root, 'src/components/labRegistry.ts'), 'utf8');

/** Extract a brace-delimited block by its declaration, so the regexes below cannot stray. */
function block(source: string, declaration: string): string {
  const start = source.indexOf(declaration);
  if (start === -1) throw new Error(`could not find "${declaration}" in labRegistry.ts`);
  // Seek the assignment's brace, not the first one: these declarations carry a Record<...> type
  // annotation that itself contains braces, and latching onto those parses the type instead.
  const assign = source.indexOf('= {', start);
  if (assign === -1) throw new Error(`no assignment found after "${declaration}"`);
  const open = assign + 2;
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}' && --depth === 0) return source.slice(open, i + 1);
  }
  throw new Error(`unbalanced braces after "${declaration}"`);
}

/** `id: Component,` — one primary lab per module. */
const primaryEntries = [...block(registry, 'visualizationMap').matchAll(/^\s+(\w+):\s*(\w+),/gm)];
/** `{ title: '...', component: X },` — the extra labs, keyed by module. */
const extraEntries = [...block(registry, 'extraVisualizations').matchAll(/component:\s*(\w+)\s*}/g)];

const labSlots = primaryEntries.length + extraEntries.length;
const distinctComponents = new Set([
  ...primaryEntries.map(m => m[2]),
  ...extraEntries.map(m => m[1]),
]).size;

describe('the counts the README states', () => {
  it('finds the maps it is parsing', () => {
    // Guards the guard: if the registry is restructured, these regexes could silently match nothing
    // and every assertion below would compare zero against zero.
    expect(primaryEntries.length, 'no visualizationMap entries matched').toBeGreaterThan(5);
    expect(extraEntries.length, 'no extraVisualizations entries matched').toBeGreaterThan(5);
  });

  it('gives every module a primary lab', () => {
    expect(primaryEntries.length).toBe(modules.length);
  });

  it('matches the lab-slot and component figures in the architecture block', () => {
    // "components/   Page sections + 22 lab components (24 lab slots across modules — ..."
    const stated = readme.match(/(\d+) lab components \((\d+) lab slots/);
    expect(stated, 'architecture block no longer states both counts in the expected form').not.toBeNull();
    expect(Number(stated![1]), 'distinct lab components').toBe(distinctComponents);
    expect(Number(stated![2]), 'lab slots').toBe(labSlots);
  });

  it('states the module count in words that match the curriculum', () => {
    const words: Record<number, string> = {
      7: 'Seven', 8: 'Eight', 9: 'Nine', 10: 'Ten', 11: 'Eleven', 12: 'Twelve',
    };
    const expected = words[modules.length];
    expect(expected, `no word spelled for ${modules.length} modules`).toBeDefined();
    expect(prose).toContain(`${expected} curriculum modules`);
  });

  it('states the lab count in words in the opening paragraph', () => {
    /**
     * The one README number this file was not closing. The architecture block's figures were tied
     * to the registry and the first sentence's was not, so the two could disagree — and did, at
     * "twenty-eight simulation labs" for as long as it took to notice.
     */
    expect(prose).toContain(`${numberWord(labSlots)} simulation labs`);
  });

  it('states the lab count correctly in the page meta', () => {
    /**
     * Ruling 4 in the design spec: `index.html` claimed twenty live playgrounds when there were
     * twenty-four, and the description and the share card both repeat the figure. It is the same
     * class of drift the README had, so it gets the same treatment — derived here rather than
     * counted by hand the next time a lab lands.
     */
    const html = readFileSync(join(root, 'index.html'), 'utf8');
    const stated = [...html.matchAll(/(\d+) (?:live simulation playgrounds|interactive labs)/g)];

    expect(stated.length, 'the meta no longer states a lab count in the expected form').toBe(3);
    for (const [phrase, count] of stated) {
      expect(Number(count), `"${phrase}"`).toBe(labSlots);
    }
  });

  it('says how many other modules a visitor does not download', () => {
    // The deploy section's bundle argument counts the modules a reader does not open. Bounded by a
    // word break rather than a full stop: what follows the number is a wording choice, not a claim.
    expect(prose).toMatch(new RegExp(`other ${numberWord(modules.length - 1)}\\b`));
  });
});

/**
 * Numbers as the README spells them. It runs to the twenties because the lab count is in there, and
 * it throws rather than returning undefined so that outgrowing the table fails the suite with a
 * legible message instead of turning an assertion into a comparison against `undefined`.
 */
function numberWord(n: number): string {
  const units = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
    'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen',
    'eighteen', 'nineteen'];
  if (units[n]) return units[n];

  const tens: Record<number, string> = { 2: 'twenty', 3: 'thirty', 4: 'forty' };
  const ten = tens[Math.floor(n / 10)];
  if (!ten) throw new Error(`no word for ${n}`);
  return n % 10 === 0 ? ten : `${ten}-${units[n % 10]}`;
}

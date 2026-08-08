import { describe, expect, it } from 'vitest';
import { modules } from './curriculum';

/**
 * The chapter blurb is the one line of prose the landing page gives a chapter, and the design brief
 * is specific about it: one sentence, at most twenty words, saying something true about the
 * technique rather than restating the title.
 *
 * The length rule is checkable and is checked here, because the failure mode is a slow one — a blurb
 * gets a clause added, then another, and eventually the detail panel is a paragraph and the figure
 * below it has been pushed off the screen. The "true and specific" half is not checkable, but
 * restating the title is, so that much is caught too.
 */
describe('the chapter blurbs', () => {
  it('exists for every chapter', () => {
    for (const mod of modules) {
      expect(mod.blurb, `${mod.id} has no blurb`).toBeTruthy();
    }
  });

  it('stays inside twenty words', () => {
    for (const mod of modules) {
      const words = mod.blurb.trim().split(/\s+/).length;
      expect(words, `${mod.id}: ${words} words — "${mod.blurb}"`).toBeLessThanOrEqual(20);
    }
  });

  it('does not simply restate the title', () => {
    for (const mod of modules) {
      expect(
        mod.blurb.toLowerCase().includes(mod.title.toLowerCase()),
        `${mod.id} repeats its own title`
      ).toBe(false);
    }
  });

  it('reads as prose, not as a label', () => {
    for (const mod of modules) {
      // Sentence case and a full stop: these are sentences in the page's voice, not fragments, and
      // the brief bans exclamation marks outright.
      expect(mod.blurb, `${mod.id} does not end in a full stop`).toMatch(/\.$/);
      expect(mod.blurb, `${mod.id} uses an exclamation mark`).not.toContain('!');
    }
  });
});

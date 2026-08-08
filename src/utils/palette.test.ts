import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as palette from './palette';

/**
 * `palette.ts` exists because `ctx.fillStyle` cannot resolve a CSS custom property, so the canvas
 * components need the paper stock as literals. That duplication is the risk: two copies of a colour
 * drift, and a canvas quietly painting last month's palette is the kind of defect nobody notices
 * until a screenshot looks wrong.
 *
 * So this parses the `:root` block in `index.css` and requires every literal to still equal its
 * property. It also requires the mapping to be total in both directions — a new token with no
 * constant, or a constant naming a property that no longer exists, both fail here.
 */

const css = readFileSync(join(process.cwd(), 'src/index.css'), 'utf8');

/** The first `:root { ... }` block — the one declaring the palette, before the font-family block. */
function rootDeclarations(): Map<string, string> {
  const start = css.indexOf(':root {');
  expect(start, 'no :root block in index.css').toBeGreaterThan(-1);

  let depth = 0;
  let end = -1;
  for (let i = css.indexOf('{', start); i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) {
      end = i;
      break;
    }
  }
  expect(end, 'unbalanced braces in the :root block').toBeGreaterThan(start);

  const body = css.slice(start, end);
  const found = new Map<string, string>();
  for (const [, name, value] of body.matchAll(/(--[a-z0-9-]+):\s*(#[0-9a-fA-F]{3,8})\s*;/g)) {
    found.set(name, value.toLowerCase());
  }
  return found;
}

/** Every custom property that a constant in palette.ts is required to mirror. */
const EXPECTED: Record<string, string> = {
  '--paper': palette.PAPER,
  '--paper-sunk': palette.PAPER_SUNK,
  '--ink': palette.INK,
  '--ink-soft': palette.INK_SOFT,
  '--second-ink': palette.SECOND_INK,
  '--rule': palette.RULE,
  '--accent': palette.ACCENT,
  '--accent-deep': palette.ACCENT_DEEP,
  '--wall': palette.WALL,
  '--wall-glyph': palette.WALL_GLYPH,
  '--heat-0': palette.HEAT[0],
  '--heat-1': palette.HEAT[1],
  '--heat-2': palette.HEAT[2],
  '--heat-3': palette.HEAT[3],
  '--heat-4': palette.HEAT[4],
  '--heat-0-text': palette.HEAT_TEXT[0],
  '--heat-1-text': palette.HEAT_TEXT[1],
  '--heat-2-text': palette.HEAT_TEXT[2],
  '--heat-3-text': palette.HEAT_TEXT[3],
  '--heat-4-text': palette.HEAT_TEXT[4],
};

describe('the canvas palette mirrors the stylesheet', () => {
  const declared = rootDeclarations();

  it('finds the properties it is checking', () => {
    // Guards the guard: a restructured stylesheet could make every assertion below compare an empty
    // map against itself and pass while checking nothing.
    expect(declared.size, 'no colour properties parsed out of :root').toBeGreaterThanOrEqual(20);
  });

  for (const [property, constant] of Object.entries(EXPECTED)) {
    it(`${property} matches its constant`, () => {
      expect(declared.get(property), `${property} is not declared in index.css`).toBeDefined();
      expect(constant.toLowerCase()).toBe(declared.get(property));
    });
  }

  it('leaves no declared colour without a constant', () => {
    const unmapped = [...declared.keys()].filter(name => !(name in EXPECTED));
    expect(unmapped, 'colour properties in index.css with no constant in palette.ts').toEqual([]);
  });
});

/**
 * The rule the phases above were meant to establish: `palette.ts` and `index.css` are the only two
 * files in `src/` allowed to contain a colour.
 *
 * It was established by hand and it drifted by hand. The canvas conversion left four components
 * interpolating the previous palette in `rgb()` — a rose-to-cyan value ramp, a rose-to-emerald one,
 * and two fields that went on painting near-black on cream — and nothing failed, because the rule
 * lived in a document rather than in the suite. Every other invariant in this project that is
 * derived from source has held; this is the one that was not.
 *
 * The rule is also why a canvas font must go through the three role helpers: a computed number set
 * in the body face breaks the one typographic rule the design calls load-bearing.
 */
describe('nothing outside the palette holds a colour', () => {
  const root = join(process.cwd(), 'src');

  function sources(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return sources(path);
      if (!/\.tsx?$/.test(entry.name)) return [];
      // Tests quote literals in order to assert against them, and the palette is the one place a
      // colour is allowed to be spelled out.
      if (entry.name.endsWith('.test.ts') || entry.name.endsWith('.test.tsx')) return [];
      if (path === join(root, 'utils', 'palette.ts')) return [];
      return [path];
    });
  }

  /**
   * `★` and the glyphs `EligibilityTraces` draws are outside the Latin subset the self-hosted faces
   * ship, so those two sites fall back to a generic family on purpose rather than render a
   * missing-glyph box. Recorded here so the exception stays deliberate and countable.
   */
  const GENERIC_FONT_EXCEPTIONS = new Set([
    join('components', 'EligibilityTraces.tsx'),
    join('utils', 'mazeCanvas.ts'),
  ]);

  const files = sources(root);

  it('finds the files it is scanning', () => {
    // Guards the guard: a restructured tree could make every assertion below scan nothing.
    expect(files.length, 'no source files found under src/').toBeGreaterThan(25);
  });

  it('spells no hex or rgb() colour anywhere else', () => {
    const offences: string[] = [];

    for (const file of files) {
      const source = readFileSync(file, 'utf8');
      const found = [
        ...source.matchAll(/#[0-9a-fA-F]{3,8}\b/g),
        ...source.matchAll(/\brgba?\(/g),
      ];
      for (const match of found) {
        const line = source.slice(0, match.index).split('\n').length;
        offences.push(`${relative(process.cwd(), file)}:${line} ${match[0]}`);
      }
    }

    expect(offences, 'colour literals outside palette.ts and index.css').toEqual([]);
  });

  /**
   * The three places a glyph still stands in for a picture. Every one is a marker inside a
   * visualisation, where deleting it would leave an empty cell rather than a cleaner one — and the
   * design has no icon set to replace them with. Recorded so the exceptions stay deliberate and
   * countable, the same way the generic-font fallbacks are.
   *
   * Everything else went: ten module icons, twelve decorative bulbs, four emoji in resource headings
   * and the scattered ones in button labels. Dingbats and geometric shapes — ✓ ✗ ○ ▶ ↻ ★ ☠ — are
   * not emoji and stay; they are type doing a typographic job.
   */
  const GLYPH_EXCEPTIONS = new Map([
    [join('components', 'CliffWalking.tsx'), 'the agent and the goal, drawn into grid cells'],
    [join('components', 'EligibilityTraces.tsx'), 'the agent and the goal, drawn onto the canvas'],
  ]);

  it('leaves no emoji outside a visualisation', () => {
    // Alternation rather than one class: a variation selector inside a character class is a
    // combined character, and eslint is right to refuse to guess what was meant by it.
    const emoji = /[\u{1F300}-\u{1FAFF}]|[\u{2600}-\u{27BF}]|[\u{2B00}-\u{2BFF}]|\u{FE0F}/gu;
    // The typographic marks the design keeps: they are glyphs in a font, not pictures.
    const typographic = new Set(['✓', '✗', '✕', '○', '▶', '⏸', '↻', '★', '☠', '→', '←', '↗']);

    const offences: string[] = [];
    for (const file of files) {
      const relativePath = relative(root, file);
      if (GLYPH_EXCEPTIONS.has(relativePath)) continue;

      const source = readFileSync(file, 'utf8');
      for (const match of source.matchAll(emoji)) {
        if (typographic.has(match[0])) continue;
        const line = source.slice(0, match.index).split('\n').length;
        offences.push(`${relative(process.cwd(), file)}:${line} ${match[0]}`);
      }
    }

    expect(offences, 'emoji outside the recorded visualisation markers').toEqual([]);
  });

  it('sets every canvas font through a role helper', () => {
    const offences: string[] = [];

    for (const file of files) {
      const relativePath = relative(root, file);
      const source = readFileSync(file, 'utf8');

      for (const match of source.matchAll(/\.font\s*=\s*[`'"]([^`'"]*)[`'"]/g)) {
        const line = source.slice(0, match.index).split('\n').length;
        if (GENERIC_FONT_EXCEPTIONS.has(relativePath) && /sans-serif/.test(match[1])) continue;
        offences.push(`${relative(process.cwd(), file)}:${line} ${match[0]}`);
      }
    }

    expect(offences, 'canvas fonts not going through FONT_VOICE/FONT_BODY/FONT_DATA').toEqual([]);
  });
});

describe('the derived helpers', () => {
  it('buckets values into the spec thresholds', () => {
    expect(palette.heatStep(1)).toBe(4);
    expect(palette.heatStep(0.81)).toBe(4);
    expect(palette.heatStep(0.8)).toBe(3);
    expect(palette.heatStep(0.56)).toBe(3);
    expect(palette.heatStep(0.55)).toBe(2);
    expect(palette.heatStep(0.34)).toBe(2);
    expect(palette.heatStep(0.33)).toBe(1);
    expect(palette.heatStep(0.16)).toBe(1);
    expect(palette.heatStep(0.15)).toBe(0);
    expect(palette.heatStep(0)).toBe(0);
  });

  it('indexes a step for every bucket heatStep can return', () => {
    for (let i = 0; i <= 4; i++) {
      expect(palette.HEAT[i], `no heat colour for step ${i}`).toBeDefined();
      expect(palette.HEAT_TEXT[i], `no heat text colour for step ${i}`).toBeDefined();
    }
  });

  it('appends alpha as a hex byte', () => {
    expect(palette.withAlpha(palette.ACCENT, 1)).toBe('#d66535ff');
    expect(palette.withAlpha(palette.ACCENT, 0)).toBe('#d6653500');
    expect(palette.withAlpha(palette.INK, 0.5)).toBe('#1a1a1880');
    // Out-of-range alphas clamp rather than producing a malformed colour canvas silently ignores.
    expect(palette.withAlpha(palette.INK, 2)).toBe('#1a1a18ff');
    expect(palette.withAlpha(palette.INK, -1)).toBe('#1a1a1800');
  });

  it('replaces an existing alpha instead of appending to it', () => {
    // A ten-character colour is invalid, and canvas ignores an invalid assignment silently — the
    // context keeps whatever was set before, so the bug shows up as the wrong shape being tinted
    // rather than as an error. The old code spelled these alphas inline, so the input still occurs.
    expect(palette.withAlpha('#34d39960', 0.5)).toBe('#34d39980');
    expect(palette.withAlpha('#34d39960', 0.5)).toHaveLength(9);
  });

  it('separates series without reaching for a second hue', () => {
    const strokes = palette.SERIES.map(s => `${s.color}|${s.dash.join(',')}`);
    expect(new Set(strokes).size, 'two series share a stroke').toBe(palette.SERIES.length);

    // Hue must not be the only channel: every colour is reused with a different dash, so the set of
    // distinct colours is strictly smaller than the set of distinct strokes.
    const hues = new Set(palette.SERIES.map(s => s.color));
    expect(hues.size).toBeLessThan(palette.SERIES.length);

    // And every colour is one the palette actually declares.
    const allowed = new Set<string>([palette.ACCENT, palette.INK, palette.INK_SOFT, palette.HEAT[3]]);
    for (const { color } of palette.SERIES) {
      expect(allowed.has(color), `${color} is not a palette colour`).toBe(true);
    }
  });

  it('wraps rather than running out of series', () => {
    expect(palette.series(0)).toEqual(palette.SERIES[0]);
    expect(palette.series(palette.SERIES.length)).toEqual(palette.SERIES[0]);
    expect(palette.series(palette.SERIES.length + 2)).toEqual(palette.SERIES[2]);
  });

  it('never emits a weight the design does not have', () => {
    for (const font of [palette.FONT_VOICE, palette.FONT_BODY, palette.FONT_DATA]) {
      expect(font(11)).toMatch(/^400 11px /);
      expect(font(12, 500)).toMatch(/^500 12px /);
      expect(font(12, 500)).not.toMatch(/bold|[67]00/);
    }
  });
});

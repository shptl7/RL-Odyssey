import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

/**
 * The house rules that are checkable, checked at build time.
 *
 * These already exist as unit tests, and that is not the same thing: a test says the rule was true
 * when someone ran the suite, and a build check says the rule is true in the artefact being shipped.
 * The grid invariants are enforced this way for the same reason, and the palette drifted for a month
 * precisely because its rule lived in a document instead.
 *
 * Every exception below is listed with the reason it is one. That is the point of the list — an
 * allowlist with reasons stays deliberate, and a check with a wildcard in it stops being a check.
 */

const ROOT = 'src';

/**
 * The page shell, which is not under `src` and so was never checked. The favicon lives there as an
 * inline SVG — nine plates of the heat ramp — and had been carrying an earlier draft of that ramp
 * since before the values were settled. Every sweep missed it for the same reason: it was not in
 * the directory being swept.
 */
const SHELL = 'index.html';

/** Every colour the stylesheet declares, which is the only set the shell is allowed to use. */
function palette(): Set<string> {
  const declared = readFileSync('src/index.css', 'utf8').match(/#[0-9a-fA-F]{6}/g) ?? [];
  return new Set(declared.map(hex => hex.toLowerCase()));
}

/** Where a match sits, for the rules that care. */
interface Where {
  /** Inside an `@media print` block. */
  print: boolean;
  /** Inside an `@media (prefers-reduced-motion: reduce)` block. */
  reducedMotion: boolean;
}

interface Rule {
  name: string;
  /** Which files it applies to. */
  applies: (path: string) => boolean;
  pattern: RegExp;
  /** Sites that are allowed, and why. */
  allowed?: (path: string, line: string, where: Where) => boolean;
  why: string;
}

const PALETTE = palette();

const RULES: Rule[] = [
  {
    /**
     * The shell may hold colour — the favicon has to be a literal — but only the palette's. Checked
     * by membership rather than forbidden outright, which is the difference between this rule and
     * the one below it for components.
     */
    name: 'no colour in the shell outside the palette',
    applies: path => path.endsWith(SHELL),
    pattern: /(?:%23|#)[0-9a-fA-F]{6}/g,
    allowed: (_path, line) =>
      (line.match(/(?:%23|#)[0-9a-fA-F]{6}/g) ?? []).every(found =>
        PALETTE.has(found.replace('%23', '#').toLowerCase())
      ),
    why: 'index.html may only use colours src/index.css declares; regenerate with scripts/favicon.mjs',
  },
  {
    /**
     * The compatibility shim is gone, so these names now resolve to nothing at all — a
     * `text-slate-400` reintroduced by a copy-paste would render as inherited colour and look
     * almost right, which is the worst way for a palette to rot. They were swept out of 25 files in
     * one pass; this is what stops them coming back one file at a time.
     */
    name: 'no retired token names',
    applies: path => /\.(tsx?|css)$/.test(path),
    /**
     * `white` is guarded with a trailing `(?![\w-])` and the rest are not, because `white` is the
     * one that is also a word: `white-space: nowrap` is a CSS property and not a retired colour, and
     * a plain `\bwhite\b` matches it — a hyphen is a word boundary. The retired forms all end the
     * token, as `text-white` or `border-white/5` do.
     */
    pattern:
      /\b(?:slate-[0-9]{3}|dark-[0-9]{3}|accent-(?:cyan|teal|purple|pink|amber|orange|blue|rose|emerald|indigo)|glass-card|bg-grid-pattern|animate-float|animate-pulse-glow|gradient-text|glow-border)\b|\bwhite(?![\w-])/g,
    why: 'these resolved through a shim that no longer exists; use the palette tokens directly',
  },
  {
    /**
     * Type is set from the scale, not from Tailwind's.
     *
     * The labs carried 306 ad-hoc sizes and not one of the scale's roles, which is how a chapter
     * could be a set document until the reader crossed into a figure. They are all named roles now —
     * `t-h3`, `t-body`, `t-label`, `t-caption`, `t-figure-note`, `t-readout` — and every leading in
     * them is a whole multiple of four. One `text-sm` is all it takes to start over.
     */
    name: 'no type size outside the scale',
    applies: path => /\.tsx$/.test(path),
    pattern: /\btext-(?:xs|sm|base|lg|xl|[2-9]xl)\b|\btext-\[\d+(?:\.\d+)?px\]/g,
    allowed: (_path, line) =>
      // The wordmark, which is a piece of lettering rather than a size in the scale, and the two
      // 8px figures printed inside grid cells — smaller than the scale's floor because the cell is.
      /font-serif/.test(line) || /text-\[8px\]/.test(line),
    why: 'use a role from the type scale; every one of them lands on the 4px baseline',
  },
  {
    name: 'no colour outside the palette',
    applies: path => /\.tsx?$/.test(path) && !path.endsWith(`utils${sep}palette.ts`),
    pattern: /#[0-9a-fA-F]{3,8}\b|\brgba?\(/g,
    why: 'palette.ts and index.css are the only two files allowed to hold a colour',
  },
  {
    name: 'no font weight outside 400 and 500',
    applies: path => /\.(tsx?|css)$/.test(path),
    pattern: /\bfont-(?:bold|black|extrabold|semibold|thin|light)\b|font-weight:\s*(?:[1-3]00|[6-9]00)\b/g,
    why: '700 and 900 read as a different typeface at these sizes, not as emphasis',
  },
  {
    name: 'nothing transitions all',
    applies: path => /\.(tsx?|css)$/.test(path),
    pattern: /\btransition-all\b|transition:\s*all\b/g,
    why: 'a named property cannot animate something that triggers layout by accident',
  },
  {
    name: 'no !important',
    applies: path => /\.(tsx?|css)$/.test(path),
    pattern: /!important/g,
    allowed: (_path, line, where) =>
      /**
       * Three exemptions, and two of them are decided by where the line sits rather than by what it
       * says. A print rule exists to override a screen rule, which is the entire purpose of a print
       * stylesheet; the reduced-motion reset has to beat utility classes and inline styles, which is
       * the whole job. Neither can be borrowed by a screen rule that happens to use the same
       * declaration.
       *
       * The reduced-motion exemption used to be a list of the three properties that block happened
       * to use, which meant it stopped covering the block the moment the block needed a fourth —
       * `animation-delay`, without which a staggered arrival stays invisible for the length of its
       * own stagger and then snaps, delivered to the reader who asked for less motion. Naming the
       * block rather than the properties is what the print rule already does and is the version
       * that does not need editing every time the reset grows a line.
       */
      where.print || where.reducedMotion || /\.katex/.test(line),
    why: 'if the cascade needs forcing, the cascade is wrong',
  },
  {
    name: 'no suppressed focus ring',
    applies: path => /\.(tsx?|css)$/.test(path),
    pattern: /outline:\s*none|\boutline-none\b/g,
    allowed: (_path, line) =>
      // The two dialog wrappers are focused programmatically and are the size of the viewport; a
      // ring around the whole overlay marks nothing. Everything inside them keeps its own.
      /role="dialog"|fixed inset-0 z-50/.test(line),
    why: 'a focus ring is never removed, only moved',
  },
];

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    // Tests quote the very things they are asserting about.
    if (/\.test\.tsx?$/.test(entry.name)) return [];
    return /\.(tsx?|css)$/.test(entry.name) ? [path] : [];
  });
}

/**
 * Blanks out comments while keeping every newline, so line numbers still point where a reader
 * expects. This file is heavily commented and several of those comments name the exact thing they
 * forbid — including this one — so a checker that reads prose reports its own documentation as a
 * violation. The previous version stripped line comments and single-line block comments only, which
 * meant a JSDoc block explaining why a token was retired failed the rule against that token.
 */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, match =>
    match.replace(/[^\n]/g, ' ')
  );
}

/**
 * Which lines sit inside an `@media print` block.
 *
 * Counted by brace depth from the opening at-rule, because the alternative — allowing the
 * declarations print happens to use — would let a screen-side `display: none !important` through on
 * the strength of a rule written for paper.
 */
function atRuleBlockLines(source: string, opens: RegExp): Set<number> {
  const inside = new Set<number>();
  const lines = source.split('\n');
  let depth = 0;
  let open = false;

  for (const [i, line] of lines.entries()) {
    if (!open && opens.test(line)) {
      open = true;
      depth = 0;
    }
    if (!open) continue;

    inside.add(i);
    depth += (line.match(/\{/g) ?? []).length;
    depth -= (line.match(/\}/g) ?? []).length;
    if (depth <= 0 && line.includes('}')) open = false;
  }

  return inside;
}

const OPENS_PRINT = /@media[^{]*\bprint\b/;
const OPENS_REDUCED_MOTION = /@media[^{]*prefers-reduced-motion/;

export function assertHouseStyle(): void {
  const failures: string[] = [];

  for (const file of [...sources(ROOT), SHELL]) {
    const source = readFileSync(file, 'utf8');
    const lines = source.split('\n');
    const code = stripComments(source).split('\n');
    const printLines = atRuleBlockLines(source, OPENS_PRINT);
    const reducedMotionLines = atRuleBlockLines(source, OPENS_REDUCED_MOTION);

    for (const rule of RULES) {
      if (!rule.applies(file)) continue;

      code.forEach((line, i) => {
        for (const match of line.matchAll(rule.pattern)) {
          // The allowlists read the original line, because what makes a site legitimate is usually
          // the comment above or the selector beside it, not the stripped code.
          if (
            rule.allowed?.(file, lines[i], {
              print: printLines.has(i),
              reducedMotion: reducedMotionLines.has(i),
            })
          )
            continue;
          failures.push(
            `${relative(process.cwd(), file)}:${i + 1}  ${rule.name} — "${match[0]}"  (${rule.why})`
          );
        }
      });
    }
  }

  if (failures.length > 0) {
    throw new Error(`house style violations:\n  - ${failures.join('\n  - ')}`);
  }
}

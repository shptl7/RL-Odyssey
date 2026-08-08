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

interface Rule {
  name: string;
  /** Which files it applies to. */
  applies: (path: string) => boolean;
  pattern: RegExp;
  /** Sites that are allowed, and why. */
  allowed?: (path: string, line: string) => boolean;
  why: string;
}

const RULES: Rule[] = [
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
    allowed: (_path, line) =>
      // The reduced-motion reset has to beat utility classes and inline styles, which is the whole
      // job; and KaTeX ships its own stylesheet that nothing else can reach.
      /animation-duration|animation-iteration-count|transition-duration/.test(line) ||
      /\.katex/.test(line),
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

export function assertHouseStyle(): void {
  const failures: string[] = [];

  for (const file of sources(ROOT)) {
    const lines = readFileSync(file, 'utf8').split('\n');

    for (const rule of RULES) {
      if (!rule.applies(file)) continue;

      lines.forEach((line, i) => {
        // A rule's own name and reason are written in prose in this file and in comments elsewhere.
        const stripped = line.replace(/\/\/.*$|\/\*.*?\*\//g, '');
        for (const match of stripped.matchAll(rule.pattern)) {
          if (rule.allowed?.(file, line)) continue;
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

/**
 * Canvas colours.
 *
 * Twenty of the thirty-one components draw to a canvas, and `ctx.fillStyle` cannot resolve
 * `var(--paper)` — so the palette has to exist as literals somewhere. This is that somewhere, and
 * it is the only place in `src/` outside `index.css` allowed to contain a colour.
 *
 * The literals are kept honest by `palette.test.ts`, which parses the `:root` block in `index.css`
 * and fails if any value here has drifted from its custom property. That is the same arrangement the
 * README counts and the theory narratives' cited figures use: a rule enforced by a test rather than
 * by everyone remembering. Reading the properties at runtime instead would couple every lab to a
 * live DOM for no benefit, since a mismatch is a build-time mistake, not a runtime condition.
 */

export const PAPER = '#fbf7ef';
export const PAPER_SUNK = '#f4efe3';
export const INK = '#1a1a18';
export const INK_SOFT = '#6b675e';
/** See the note in index.css: #a39c8c measured 2.56:1 on paper, and this is set as text. */
export const INK_FAINT = '#716c5d';
export const RULE = '#ded7c8';
export const ACCENT = '#d85a30';
export const ACCENT_DEEP = '#4a1b0c';

export const WALL = '#ede6d8';
export const WALL_GLYPH = '#bdb4a0';

/**
 * The five-step value ramp, and the text colour that holds AA against each step. Only the gridworld
 * value function and the labs' own value heatmaps use these, and only as discrete steps — a
 * continuous interpolation between them turns a value field to mush.
 */
export const HEAT = [
  '#fbf7ef',
  '#faece7',
  '#f5c4b3',
  '#f0997b',
  '#d85a30',
] as const;

export const HEAT_TEXT = [
  '#6b675e',
  '#993c1d',
  '#712b13',
  '#4a1b0c',
  // Ink, not the warm brown step 3 uses: #4a1b0c on #d85a30 measures 3.73:1 against AA's 4.5:1 for
  // text this size, and ink on the same fill is exactly 4.50:1. See the note in index.css.
  INK,
] as const;

/** Bucket a 0..1 value into a heat step. Thresholds are the spec's, not interpolated. */
export function heatStep(normalised: number): number {
  if (normalised > 0.8) return 4;
  if (normalised > 0.55) return 3;
  if (normalised > 0.33) return 2;
  if (normalised > 0.15) return 1;
  return 0;
}

/**
 * Distinguishable strokes for charts plotting more than one series.
 *
 * A single accent cannot separate eight curves, and the palette deliberately has no second hue to
 * reach for — Baird's counterexample alone plots eight weights, and the whole point of that lab is
 * seeing w6 and w7 come apart. So series are separated the way print separates them: four ink
 * values, then the same four dashed. Hue is not carrying information here, which is what lets the
 * chart stay legible in one colour.
 */
export const SERIES = [
  { color: ACCENT, dash: [] as readonly number[] },
  { color: INK, dash: [] as readonly number[] },
  { color: '#f0997b', dash: [] as readonly number[] },
  { color: INK_SOFT, dash: [] as readonly number[] },
  { color: ACCENT, dash: [5, 3] as readonly number[] },
  { color: INK, dash: [5, 3] as readonly number[] },
  { color: '#f0997b', dash: [5, 3] as readonly number[] },
  { color: INK_SOFT, dash: [5, 3] as readonly number[] },
] as const;

/** The series stroke for index `i`, wrapping rather than running out. */
export function series(i: number) {
  return SERIES[i % SERIES.length];
}

/**
 * `#rrggbb` plus an alpha, as the 8-digit hex canvas accepts. The old code spelled these inline —
 * `'#34d39960'`, `'#fbbf2488'` — which is exactly how a palette grows a fifty-third colour nobody
 * chose.
 */
export function withAlpha(hex: string, alpha: number): string {
  // Replace any alpha already present rather than appending to it. Without this, one call on a
  // colour that had been spelled `'#34d39960'` produces a ten-character string, which canvas treats
  // as an invalid colour and silently ignores — leaving whatever was set previously on the context.
  const rgb = hex.length > 7 ? hex.slice(0, 7) : hex;
  const clamped = Math.max(0, Math.min(1, alpha));
  const byte = Math.round(clamped * 255).toString(16).padStart(2, '0');
  return `${rgb}${byte}`;
}

/**
 * Canvas font shorthands for the three roles. Two weights only, so nothing here says `bold`: at
 * these sizes 500 in the serif reads as emphasis and 700 reads as a different typeface.
 */
export const FONT_VOICE = (px: number, weight: 400 | 500 = 400) =>
  `${weight} ${px}px Newsreader, ui-serif, Georgia, serif`;

export const FONT_BODY = (px: number, weight: 400 | 500 = 400) =>
  `${weight} ${px}px Inter, ui-sans-serif, system-ui, sans-serif`;

export const FONT_DATA = (px: number, weight: 400 | 500 = 400) =>
  `${weight} ${px}px 'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace`;

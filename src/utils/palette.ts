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

export const PAPER = '#faf6ee';
export const PAPER_SUNK = '#f4efe3';
export const INK = '#1a1a18';
export const INK_SOFT = '#6b675e';

/**
 * The structure ink. Everything that frames or labels data rather than being data: axis labels,
 * ticks, captions, tile rings, cold-tile values. It replaced a third grey, which had to keep
 * darkening to hold AA and was converging on --ink-soft; a second hue separates the two roles
 * without needing a luminance gap that does not exist on this paper.
 */
export const SECOND_INK = '#2a3c5a';

export const RULE = '#ded7c8';
export const ACCENT = '#d66535';
export const ACCENT_DEEP = '#4a1b0c';

export const WALL = '#ede6d8';
export const WALL_GLYPH = '#bdb4a0';

/**
 * The five-step value ramp, perceptually even in OKLCH, and the ink that holds AA against each
 * step. Blue through step 2, ink from step 3 — measured, not chosen: blue lands on 4.24 at step 3
 * and 3.05 at step 4, which is exactly where the fill gets dense enough to matter.
 *
 * Only the gridworld value function and the labs own value heatmaps use these, and only as discrete
 * steps. A continuous interpolation between them turns a value field to mush.
 */
export const HEAT = [
  '#faf6ee',
  '#f6d3be',
  '#eeaf90',
  '#e38a64',
  '#d66535',
] as const;

export const HEAT_TEXT = [
  SECOND_INK,
  SECOND_INK,
  SECOND_INK,
  INK,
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
  { color: HEAT[3], dash: [] as readonly number[] },
  { color: INK_SOFT, dash: [] as readonly number[] },
  { color: ACCENT, dash: [5, 3] as readonly number[] },
  { color: INK, dash: [5, 3] as readonly number[] },
  { color: HEAT[3], dash: [5, 3] as readonly number[] },
  { color: INK_SOFT, dash: [5, 3] as readonly number[] },
] as const;

/** The series stroke for index `i`, wrapping rather than running out. */
export function series(i: number) {
  return SERIES[i % SERIES.length];
}

/**
 * The same colour, made safe to set type in.
 *
 * A stroke and a letterform are not held to the same standard, and they should not be: a 6px line
 * needs 3:1 as a graphical object, while 12px text needs 4.5:1. Coral measures 3.17:1 on paper, so
 * a chart line drawn in it is fine and a legend label written in it is not — and the labs had 145
 * of the latter, because a component that already had the series colour to hand naturally reached
 * for it twice.
 *
 * The light inks collapse onto `ACCENT_DEEP` here, which is deliberate and costs nothing: the
 * palette's own reasoning is that hue carries no information in a series — the dash pattern does —
 * so a label is identified by the word in it and by the swatch or curve beside it, never by being
 * tinted. What this function protects is that the word can be read at all.
 */
export function textInkFor(colour: string): string {
  const safe: Record<string, string> = {
    [INK]: INK,
    [INK_SOFT]: INK_SOFT,
    [SECOND_INK]: SECOND_INK,
    [ACCENT_DEEP]: ACCENT_DEEP,
  };
  return safe[colour.toLowerCase()] ?? ACCENT_DEEP;
}

/**
 * WCAG relative luminance and contrast, so the page can state its own measured numbers instead of
 * carrying numbers somebody typed once.
 *
 * The colophon prints the heat ramp's five ratios and `palette.test.ts` asserts them against the AA
 * floor, both from this. A ramp value edited without checking it therefore changes what the page
 * says about itself and reddens the suite in the same commit, which is the only arrangement where
 * a published contrast figure can be trusted.
 */
function channel(value: number): number {
  const v = value / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const h = hex.replace('#', '').slice(0, 6);
  const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Each heat plate against the text colour it is paired with. */
export function heatContrasts(): number[] {
  return HEAT.map((plate, i) => contrastRatio(plate, HEAT_TEXT[i]));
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

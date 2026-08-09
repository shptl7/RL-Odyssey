import { expect, test } from '@playwright/test';

/**
 * The contrast audit, run rather than performed once.
 *
 * It walks every visible text node, resolves the background it actually sits on by climbing until
 * something opaque, and requires WCAG AA — 4.5:1, or 3:1 where the type is genuinely large. When it
 * was first written it found three token pairs the design brief had specified and nobody had
 * measured: `--ink-faint` at 2.56:1, which is every eyebrow, caption and figure number on the site;
 * `--accent` set as link text at 3.62:1; and paper on the accent CTA, the same pair inverted.
 *
 * Scoped to the page chrome and the module dialog's own document. The labs inside the dialog are
 * still in the pre-redesign vocabulary — that is a known, separate piece of work, and pretending
 * otherwise by widening this until it passes would be the opposite of an audit.
 */

const PAGES = [
  { url: '/', name: 'landing page' },
  { url: '/#/module/dp', name: 'module dialog, theory tab' },
  { url: '/#/module/not-a-real-chapter', name: 'unknown chapter' },
];

/** Runs in the page: WCAG relative luminance and the contrast ratio built on it. */
const AUDIT = () => {
  const luminance = (rgb: number[]) => {
    const [r, g, b] = rgb.map(v => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };

  const parse = (value: string) => {
    const m = value.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/);
    if (!m) return null;
    return {
      rgb: [Number(m[1]), Number(m[2]), Number(m[3])],
      alpha: m[4] === undefined ? 1 : Number(m[4]),
    };
  };

  const ratio = (a: number[], b: number[]) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };

  /** The nearest ancestor that actually paints something. Translucent layers are skipped. */
  const backgroundOf = (element: Element) => {
    let node: Element | null = element;
    while (node) {
      const parsed = parse(getComputedStyle(node).backgroundColor);
      if (parsed && parsed.alpha > 0.9) return parsed.rgb;
      node = node.parentElement;
    }
    return [251, 247, 239];
  };

  const failures: string[] = [];
  const seen = new Set<string>();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node: Node | null;

  while ((node = walker.nextNode())) {
    const text = (node.textContent ?? '').trim();
    if (!text) continue;

    const element = node.parentElement;
    if (!element) continue;
    // Hidden from everyone, or hidden from assistive tech and therefore decorative.
    if (element.closest('[aria-hidden="true"]') || element.closest('.sr-only')) continue;
    /**
     * No exclusion for the labs any more. They used to be carved out as "the separate piece of
     * work", and behind that carve-out sat 172 failing text runs — almost all of them coral set at
     * 12px, which measures 3.17:1 on paper against a 4.5 floor. Coral is the data ink and stays the
     * data ink; what changed is that type is now set in `--accent-deep`, its dark partner, and the
     * bright value is left to the strokes and fills where 3:1 is the right bar.
     */

    const style = getComputedStyle(element);
    if (style.visibility === 'hidden' || style.display === 'none') continue;
    if (Number(style.opacity) < 0.95) continue;

    const box = element.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) continue;

    const colour = parse(style.color);
    if (!colour) continue;

    const size = parseFloat(style.fontSize);
    const weight = parseInt(style.fontWeight, 10) || 400;
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    const required = large ? 3 : 4.5;
    const measured = ratio(colour.rgb, backgroundOf(element));

    // A hair of tolerance: a pair engineered to land exactly on 4.5 should not fail on rounding.
    if (measured + 0.005 >= required) continue;

    const key = `${style.color}|${measured.toFixed(2)}`;
    if (seen.has(key)) continue;
    seen.add(key);

    failures.push(
      `${measured.toFixed(2)}:1 (needs ${required}) — ${size}px ${style.color} — "${text.slice(0, 40)}"`
    );
  }

  return failures;
};

for (const { url, name } of PAGES) {
  test(`every text pair on the ${name} holds AA`, async ({ page }) => {
    await page.goto(url);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);

    expect(await page.evaluate(AUDIT), `contrast failures on the ${name}`).toEqual([]);
  });
}

test('the heat ramp holds AA on all five plates', async ({ page }) => {
  // The one the design brief flagged as risky, checked directly rather than incidentally: the map
  // only paints a plate when some tile happens to land on it, and step 0 never does.
  await page.goto('/');

  const failures = await page.evaluate(() => {
    const luminance = (rgb: number[]) => {
      const [r, g, b] = rgb.map(v => {
        const s = v / 255;
        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const resolve = (property: string) => {
      const probe = document.createElement('span');
      probe.style.color = `var(${property})`;
      document.body.appendChild(probe);
      const value = getComputedStyle(probe).color;
      probe.remove();
      return value.match(/[\d.]+/g)!.slice(0, 3).map(Number);
    };

    const bad: string[] = [];
    for (let step = 0; step <= 4; step++) {
      const [hi, lo] = [luminance(resolve(`--heat-${step}`)), luminance(resolve(`--heat-${step}-text`))]
        .sort((a, b) => b - a);
      const ratio = (hi + 0.05) / (lo + 0.05);
      if (ratio + 0.005 < 4.5) bad.push(`heat step ${step}: ${ratio.toFixed(2)}:1`);
    }
    return bad;
  });

  expect(failures).toEqual([]);
});

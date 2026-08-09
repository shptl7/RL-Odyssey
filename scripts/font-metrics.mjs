import { chromium } from '@playwright/test';

/**
 * Measures each self-hosted face against its local fallback and prints the `@font-face` overrides
 * that make the two occupy identical space.
 *
 *   npm run dev
 *   node scripts/font-metrics.mjs        # then paste the output into index.css
 *
 * This is the difference between CLS 0.00 and CLS 0.04. With `font-display: swap` the fallback
 * paints first and the real face replaces it a moment later; if the two have different advance
 * widths or different ascent and descent, every line reflows at the swap and the whole page moves.
 * `size-adjust` matches the widths, the ascent and descent overrides match the box.
 *
 * Measured rather than copied from a table, because the numbers depend on the subset actually
 * shipped and on which local face the fallback resolves to.
 */

const FACES = [
  { name: 'Inter', fallback: 'Arial' },
  { name: 'Newsreader', fallback: 'Times New Roman' },
  { name: 'JetBrains Mono', fallback: 'Courier New' },
];

const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);

const measured = await page.evaluate(async faces => {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  // A pangram plus the digits, so the average advance reflects text this site actually sets.
  const SAMPLE = 'Handgloves quickly jumped over the lazy fox 0123456789';

  const metrics = family => {
    ctx.font = `400 100px ${family}`;
    const m = ctx.measureText(SAMPLE);
    return {
      width: m.width,
      ascent: m.fontBoundingBoxAscent,
      descent: m.fontBoundingBoxDescent,
    };
  };

  return faces.map(face => {
    const real = metrics(`"${face.name}"`);
    const fallback = metrics(`"${face.fallback}"`);
    const sizeAdjust = real.width / fallback.width;

    return {
      ...face,
      // The overrides are fractions of the *adjusted* em, so the ascent and descent have to be
      // divided by the same factor the size-adjust applies.
      sizeAdjust: (sizeAdjust * 100).toFixed(2),
      ascent: ((real.ascent / 100 / sizeAdjust) * 100).toFixed(2),
      descent: ((real.descent / 100 / sizeAdjust) * 100).toFixed(2),
    };
  });
}, FACES);

for (const face of measured) {
  console.log(`@font-face {
  font-family: '${face.name} fallback';
  src: local('${face.fallback}');
  size-adjust: ${face.sizeAdjust}%;
  ascent-override: ${face.ascent}%;
  descent-override: ${face.descent}%;
  line-gap-override: 0%;
}
`);
}

await browser.close();

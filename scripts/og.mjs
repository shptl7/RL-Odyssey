import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

/**
 * Regenerates `public/og.png` from the running site.
 *
 * The share card is a screenshot of the real page rather than a separately-maintained composition,
 * for the same reason the README counts are derived rather than transcribed: a second copy of a
 * design is a copy that goes stale. Run it against a dev server after anything that changes the
 * header or Figure 1:
 *
 *   npm run dev
 *   node scripts/og.mjs
 *
 * Not wired into `npm run build`. The build must stay able to run without a browser, and the card
 * changes about once a redesign.
 */

const URL = process.env.OG_URL ?? 'http://localhost:5173/';
const SIZE = { width: 1200, height: 630 };

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: SIZE, deviceScaleFactor: 1 });

await page.goto(URL, { waitUntil: 'networkidle' });
// The fonts are self-hosted and swap in; a card screenshotted mid-swap ships in the fallback face.
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(500);

/**
 * Anchored on the headline, which puts the whole of Figure 1 under it inside 630px. A share card of
 * a headline alone is a share card of any site; the grid is the part that is this one.
 */
const headline = await page.locator('h1').boundingBox();
const grid = await page.locator('div[role="grid"]').boundingBox();
if (!headline || !grid) throw new Error('the page did not render — is the dev server up?');

await page.evaluate(y => window.scrollTo(0, y), Math.max(0, headline.y - 64));
await page.waitForTimeout(250);

mkdirSync('public', { recursive: true });
await page.screenshot({ path: 'public/og.png' });

console.log(`wrote public/og.png (${SIZE.width}x${SIZE.height}) from ${URL}`);
await browser.close();

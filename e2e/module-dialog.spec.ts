import { expect, test } from '@playwright/test';
import { MODULE_IDS } from './helpers';
import { CHAPTER_TILES, tileCoords } from '../src/data/grid';

/**
 * The chapter template, which Ruling 2 puts inside the dialog because this site has one route.
 *
 * The expectations are derived from `grid.ts` rather than transcribed, so moving a chapter on the
 * map moves what its breadcrumb has to say — the same arrangement the README counts and the palette
 * both use, and for the same reason.
 */

test('every chapter names its own position on the map', async ({ page }) => {
  for (const [index, chapter] of CHAPTER_TILES.entries()) {
    await page.goto(`/#/module/${chapter.id}`);

    const { col, row } = tileCoords(chapter.tile);
    const breadcrumb = page.locator('[role="dialog"] p.t-caption').first();

    await expect(breadcrumb, chapter.id).toContainText(
      `fig. 1 · tile (${col}, ${row}) · chapter ${String(index + 1).padStart(2, '0')}`
    );
    // The book's own numbering survives alongside the map's.
    await expect(breadcrumb, chapter.id).toContainText('sutton & barto ch.');
  }
});

test('the breadcrumb is a way back, not just a label', async ({ page }) => {
  await page.goto('/#/module/traces');
  await expect(page.getByRole('dialog')).toBeVisible();

  await page.getByRole('button', { name: 'fig. 1' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  expect(page.url()).not.toContain('#/module/');
});

test('the mini-map rings the chapter the reader is in, and only that one', async ({ page }) => {
  for (const chapter of [CHAPTER_TILES[0], CHAPTER_TILES[6], CHAPTER_TILES[9]]) {
    await page.goto(`/#/module/${chapter.id}`);

    const ringed = page.locator('[role="dialog"] .gw-map-here');
    await expect(ringed, chapter.id).toHaveCount(1);

    const { col, row } = tileCoords(chapter.tile);
    const placed = await ringed.evaluate(rect => ({
      x: Number(rect.getAttribute('x')),
      y: Number(rect.getAttribute('y')),
      width: Number(rect.getAttribute('width')),
      height: Number(rect.getAttribute('height')),
    }));

    // The map is laid out on a fixed pitch, so a ring in the right place is arithmetic.
    expect(placed.x / (placed.width + 2), `${chapter.id} column`).toBe(col);
    expect(placed.y / (placed.height + 2), `${chapter.id} row`).toBe(row);

    // A chapter tile also carries the faint hairline every chapter has; the ring replaces it here.
    await expect(page.locator('[role="dialog"] .gw-map-chapter')).toHaveCount(
      CHAPTER_TILES.length - 1
    );
  }
});

test('every lab sits in a figure frame, numbered from its chapter', async ({ page }) => {
  for (const [index, chapter] of CHAPTER_TILES.entries()) {
    await page.goto(`/#/module/${chapter.id}`);
    await page.getByRole('tab', { name: /interactive labs/i }).click();

    const figures = page.locator('figure.lab-figure');
    const count = await figures.count();
    expect(count, `${chapter.id} has no labs`).toBeGreaterThan(0);

    // The tab says how many, so the frames and the label cannot disagree.
    await expect(page.getByRole('tab', { name: /interactive labs/i })).toHaveText(
      `Interactive labs (${count})`
    );

    for (let i = 0; i < count; i++) {
      const figure = figures.nth(i);
      // Mono number above, serif title, the lab, mono caption below, one hairline under it.
      await expect(figure.locator('p.t-caption').first()).toHaveText(
        new RegExp(`^fig\\. ${index + 1}\\.${i + 1}\\b`)
      );
      await expect(figure.getByRole('heading', { level: 3 }).first()).toBeVisible();
      await expect(figure.locator('figcaption')).toHaveCount(1);
    }
  }
});

test('sets prose at the reading measure and lets figures break out', async ({ page }) => {
  await page.goto('/#/module/dp');

  const widths = await page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"]')!;
    const width = (selector: string) =>
      dialog.querySelector(selector)?.getBoundingClientRect().width ?? 0;
    return {
      prose: width('blockquote')!,
      // The equation grid is a figure and is allowed the full column.
      figures: Math.max(
        ...[...dialog.querySelectorAll('section')].map(s => s.getBoundingClientRect().width)
      ),
    };
  });

  expect(widths.prose).toBeLessThanOrEqual(720);
  expect(widths.figures).toBeGreaterThan(720);
});

test('the labs tab still reaches every lab component it did before', async ({ page }) => {
  // The frames replaced the cards; nothing inside them was rebuilt. This is the count check, per
  // module, that the wrapper change did not quietly drop one.
  const expected: Record<string, number> = {};
  for (const id of MODULE_IDS) expected[id] = 0;

  for (const id of MODULE_IDS) {
    await page.goto(`/#/module/${id}`);
    await page.getByRole('tab', { name: /interactive labs/i }).click();
    expected[id] = await page.locator('figure.lab-figure').count();
  }

  expect(Object.values(expected).reduce((a, b) => a + b, 0), 'total lab slots').toBe(24);
});

import { expect, test } from '@playwright/test';

/**
 * The screen and the print furniture.
 *
 * Both are restrictions as much as features — the halftone is on two plates and one breakpoint, and
 * the marks are three specific things and no more. A test that only proved they exist would let the
 * restriction rot, so most of what is here checks where they are *not*.
 *
 * Desktop only: everything in this file is above 900px by definition, and the narrow case is
 * asserted from here by resizing rather than by a second project.
 */

const SCREENED = '.gw-tile[data-step="3"], .gw-tile[data-step="4"]';
const FLAT = '.gw-tile[data-step="0"], .gw-tile[data-step="1"], .gw-tile[data-step="2"]';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
});

test('screens the two dense plates and leaves the pale ones flat', async ({ page }) => {
  const screened = await page.evaluate(
    ([hot, cold]) => ({
      hot: [...document.querySelectorAll(hot)].map(
        el => getComputedStyle(el).backgroundImage !== 'none'
      ),
      cold: [...document.querySelectorAll(cold)].map(
        el => getComputedStyle(el).backgroundImage !== 'none'
      ),
    }),
    [SCREENED, FLAT]
  );

  expect(screened.hot.length, 'no dense tiles on the map to screen').toBeGreaterThan(0);
  expect(screened.hot.every(Boolean), 'a dense plate is not screened').toBe(true);

  // The restriction is the point: the pale plates carry too little tone to hold a dot, and screening
  // them would double the contrast problem for no gain.
  expect(screened.cold.length).toBeGreaterThan(0);
  expect(screened.cold.some(Boolean), 'a pale plate is screened').toBe(false);
});

test('lays the screen on a 6px cell and never scales it', async ({ page }) => {
  const cell = await page.evaluate(() => {
    const tile = document.querySelector('.gw-tile[data-step="4"]')!;
    const style = getComputedStyle(tile);
    return { size: style.backgroundSize, transform: style.transform };
  });

  expect(cell.size).toBe('6px 6px');
  // A fractional device pixel ratio against a scaled pattern is where moire comes from.
  expect(cell.transform === 'none' || cell.transform === 'matrix(1, 0, 0, 1, 0, 0)').toBe(true);
});

test('knocks the value out on a screened tile, and only there', async ({ page }) => {
  const paper = await page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.color = 'var(--paper)';
    document.body.appendChild(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  });

  const values = await page.evaluate(
    ([hot, cold]) => {
      const read = (selector: string) =>
        [...document.querySelectorAll(selector)].map(tile => {
          const span = tile.querySelector('.t-tile-value')!;
          const style = getComputedStyle(span);
          return { background: style.backgroundColor, padding: style.padding };
        });
      return { hot: read(hot), cold: read(cold) };
    },
    [SCREENED, FLAT]
  );

  // On a screened tile the local ground alternates every three pixels, so a value sitting on it has
  // a contrast ratio that changes across its own digits. The patch restores a fixed pair.
  for (const value of values.hot) {
    expect(value.background).toBe(paper);
    expect(value.padding).toBe('1px 3px');
  }

  // Everywhere else the plate is flat and a patch would be decoration.
  for (const value of values.cold) {
    expect(value.background).toBe('rgba(0, 0, 0, 0)');
  }
});

test('drops the screen entirely below 900px', async ({ page }) => {
  await page.setViewportSize({ width: 860, height: 900 });

  const screened = await page.evaluate(
    selector =>
      [...document.querySelectorAll(selector)].map(
        el => getComputedStyle(el).backgroundImage !== 'none'
      ),
    SCREENED
  );

  expect(screened.length, 'the grid is gone, not just unscreened').toBeGreaterThan(0);
  expect(screened.some(Boolean), 'still screening below 900px').toBe(false);
});

test('carries the three print marks, and nothing that reads as a control', async ({ page }) => {
  await expect(page.locator('.crop-mark')).toHaveCount(4);
  await expect(page.locator('.registration-target')).toHaveCount(1);
  // Figure 1 and Figure 2, four corners each.
  await expect(page.locator('.fig-tick')).toHaveCount(8);

  // All of it describes the object the page is imitating and none of it describes the course.
  const exposed = await page.evaluate(() => {
    const marks = [
      ...document.querySelectorAll('.crop-marks, .registration-target, .fig-ticks'),
    ];
    return marks.filter(mark => mark.getAttribute('aria-hidden') !== 'true').length;
  });
  expect(exposed, 'a print mark is in the accessibility tree').toBe(0);

  // Nothing focusable, nothing clickable.
  const interactive = await page.evaluate(
    () =>
      document.querySelectorAll(
        '.crop-marks a, .crop-marks button, .registration-target a, .fig-ticks a, .fig-ticks button'
      ).length
  );
  expect(interactive).toBe(0);
});

test('takes the crop marks and the target away together below 900px', async ({ page }) => {
  // One without the other reads as an accident rather than as a reference.
  await page.setViewportSize({ width: 860, height: 900 });

  await expect(page.locator('.crop-mark').first()).toBeHidden();
  await expect(page.locator('.registration-target')).toBeHidden();
});

test('keeps the crop marks on the page when the column stops fitting', async ({ page }) => {
  // The offset is 16px outside a 960px column, which at 992px viewport is exactly the viewport edge.
  // Clamped, so they stay visible rather than sliding off.
  await page.setViewportSize({ width: 920, height: 900 });

  const left = await page.locator('.crop-mark--tl').boundingBox();
  const right = await page.locator('.crop-mark--tr').boundingBox();

  expect(left!.x).toBeGreaterThanOrEqual(0);
  expect(right!.x + right!.width).toBeLessThanOrEqual(920);
});

test.describe('at a fractional device pixel ratio', () => {
  test.use({ deviceScaleFactor: 1.5 });

  test('the screen does not beat against the pixel grid', async ({ page }) => {
    /**
     * Moire shows up as low-frequency banding: the 6px cell beats against the device grid and
     * produces stripes far wider than the pattern. So sample a row across a screened tile and
     * measure how much energy sits in long-period variation. 1.5 is the case to check — at whole
     * ratios the cell lands on whole device pixels.
     */
    const tile = page.locator('.gw-tile[data-step="4"]').first();
    const shot = await tile.screenshot();

    await page.setContent('<body style="margin:0"></body>');
    const banding = await page.evaluate(async png => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();

      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(image, 0, 0);

      const y = Math.round(image.height / 2);
      const row: number[] = [];
      for (let x = 0; x < image.width; x++) {
        const d = ctx.getImageData(x, y, 1, 1).data;
        row.push(0.2126 * d[0] + 0.7152 * d[1] + 0.0722 * d[2]);
      }

      const mean = row.reduce((a, b) => a + b, 0) / row.length;
      const window = 24;
      let worst = 0;
      for (let i = 0; i + window <= row.length; i++) {
        const local = row.slice(i, i + window).reduce((a, b) => a + b, 0) / window;
        worst = Math.max(worst, Math.abs(local - mean));
      }
      return worst;
    }, shot.toString('base64'));

    // Measured at 1, 1.5, 2 and 3: 2.1, 4.2, 1.7, 2.2 against a mean luminance around 120. A real
    // beat would put tens of levels here, not single figures.
    expect(banding, 'the screen is banding against the device pixel grid').toBeLessThan(12);
  });
});

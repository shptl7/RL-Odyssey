import { expect, test } from '@playwright/test';
import { resolveToken } from './helpers';

/**
 * WCAG contrast from two colour strings, so the colophon can be checked against real paint.
 *
 * Both spellings, on purpose: `resolveToken` hands back whatever the custom property holds, which is
 * `#rrggbb` for the ramp, while anything read off `getComputedStyle` arrives as `rgb()`.
 */
function contrast(a: string, b: string): number {
  const parse = (c: string) => {
    const hex = c.trim().match(/^#([0-9a-fA-F]{6})/);
    if (hex) return [0, 2, 4].map(i => parseInt(hex[1].slice(i, i + 2), 16));
    return (c.match(/\d+/g) ?? []).slice(0, 3).map(Number);
  };
  const lum = (rgb: number[]) =>
    0.2126 * chan(rgb[0]) + 0.7152 * chan(rgb[1]) + 0.0722 * chan(rgb[2]);
  const [hi, lo] = [lum(parse(a)), lum(parse(b))].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function chan(value: number): number {
  const v = value / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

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

test('recesses the panel with an inset ring rather than a border', async ({ page }) => {
  // A border on a radiused box picks up subpixel artifacts at the corners, and it changes the box
  // size, which would take the panel off the 4px rhythm. The stock difference alone is too weak to
  // read at the top edge, where there is nothing above it to compare against.
  const panel = await page.evaluate(() => {
    const style = getComputedStyle(document.querySelector('.panel-sunk')!);
    return { shadow: style.boxShadow, border: style.borderTopWidth, radius: style.borderRadius };
  });

  expect(panel.shadow).toContain('inset');
  expect(panel.shadow).toContain('0px 0px 0px 1px');
  expect(panel.border).toBe('0px');
  expect(panel.radius).toBe('8px');
});

test('screens the legend swatches that stand for screened plates', async ({ page }) => {
  // A legend showing a flat plate where the map shows a screened one is not describing the map.
  const swatches = await page.evaluate(() =>
    [...document.querySelectorAll('.gw-swatch')].map(
      el => getComputedStyle(el).backgroundImage !== 'none'
    )
  );

  expect(swatches).toEqual([false, false, false, true, true]);
});

test('finishes the curve the way it finishes the agent', async ({ page }) => {
  // Four walks, not one: the raw series needs two points before it is a line at all, and the mean
  // waits until each bucket holds two samples. One episode draws only the head.
  for (const id of ['bandits', 'mdps', 'dp', 'mc']) {
    await page.locator(`a.gw-tile[href="#/module/${id}"]`).click();
    await page.waitForTimeout(1800);
  }

  await expect(page.locator('.gw-curve-head')).toHaveCount(1);
  await expect(page.locator('.gw-curve-raw')).toHaveCount(1);

  const curve = await page.evaluate(() => {
    const head = getComputedStyle(document.querySelector('.gw-curve-head')!);
    const raw = getComputedStyle(document.querySelector('.gw-curve-raw')!);
    const axis = getComputedStyle(document.querySelector('.gw-curve-axis')!);
    return {
      headFill: head.fill,
      headRing: `${head.stroke} ${head.strokeWidth}`,
      // Thirty jagged points with mitred joins spike past the values they pass through.
      rawJoin: raw.strokeLinejoin,
      // --rule, not the structure ink: a darker axis competes with the data.
      axisStroke: axis.stroke,
    };
  });

  expect(curve.headFill).toBe('rgb(214, 101, 53)');
  expect(curve.headRing).toBe('rgb(250, 246, 238) 2px');
  expect(curve.rawJoin).toBe('round');
  expect(curve.axisStroke).toBe('rgb(222, 215, 200)');
});

test('aligns the axis labels to the axis, not to the figure', async ({ page }) => {
  // The plot is inset inside its own viewBox, so labels flush to the figure sit outside the line
  // they are labelling. The inset is a percentage because the SVG scales.
  const aligned = await page.evaluate(() => {
    const svg = document.querySelector('.gw-curve')!;
    const box = svg.getBoundingClientRect();
    const labels = svg.parentElement!.querySelector('.mt-2')!;
    const style = getComputedStyle(labels);

    // 8 and 10 user units of a 624-unit viewBox.
    return {
      expectedLeft: (8 / 624) * box.width,
      actualLeft: parseFloat(style.paddingLeft),
      expectedRight: (10 / 624) * box.width,
      actualRight: parseFloat(style.paddingRight),
    };
  });

  expect(aligned.actualLeft).toBeCloseTo(aligned.expectedLeft, 0);
  expect(aligned.actualRight).toBeCloseTo(aligned.expectedRight, 0);
});

test('frames the figures without printing on them', async ({ page }) => {
  /**
   * The brief insets the ticks 4px, which assumes a figure box larger than its own content. These
   * figures are flush — the caption starts at the top-left corner and the axis labels end at the
   * bottom ones — so an inset tick lands on the text it is meant to frame. Outside the box they
   * read as marks around the figure, which is what they are for.
   */
  const collisions = await page.evaluate(() => {
    const overlaps = (a: DOMRect, b: DOMRect) =>
      a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

    const ticks = [...document.querySelectorAll('.fig-tick')].map(t => t.getBoundingClientRect());
    const text = [...document.querySelectorAll('#curriculum figcaption span, #curriculum .t-caption')]
      .map(t => t.getBoundingClientRect())
      .filter(rect => rect.width > 0);

    return ticks.filter(tick => text.some(rect => overlaps(tick, rect))).length;
  });

  expect(collisions, 'a corner tick is printing on figure text').toBe(0);
});

test('the colophon states numbers it computed, not numbers someone typed', async ({ page }) => {
  /**
   * The five ratios printed here come from `heatContrasts()`, which measures the ramp against the
   * text colour each plate is paired with. That is the whole point of putting them on the page: a
   * heat value edited without checking it changes what the site says about itself, in the same
   * commit that reddens palette.test.ts. A colophon nobody can trust is worse than none.
   */
  await page.goto('/');

  const printed = await page
    .locator('.colophon-row', { hasText: 'ramp' })
    .locator('dd')
    .textContent();

  const ratios = (printed ?? '').match(/\d+\.\d{2}/g) ?? [];
  expect(ratios, 'five steps, five measurements').toHaveLength(5);

  // Recomputed here from the tokens the page is actually painted with, rather than transcribed.
  for (const [i, ratio] of ratios.entries()) {
    const plate = await resolveToken(page, `--heat-${i}`);
    const text = await resolveToken(page, `--heat-${i}-text`);
    const measured = contrast(plate, text);
    expect(Number(ratio), `step ${i}`).toBeCloseTo(measured, 1);
    // And every one of them clears AA for body text, which is the reason to print them.
    expect(measured, `step ${i} contrast`).toBeGreaterThanOrEqual(4.5);
  }
});

test('closes the argument with one end-mark, and the chapter with a folio', async ({ page }) => {
  await page.goto('/#/module/td');

  // One per chapter: it marks the end of the argument, not the end of every paragraph.
  await expect(page.locator('.end-mark')).toHaveCount(1);

  // The end-mark is decoration and must not be read out; the folio is not and must be.
  await expect(page.locator('.end-mark')).toHaveAttribute('aria-hidden', 'true');
  await expect(page.getByText('— 5 of 10 —')).toBeVisible();
});

test('lists every figure the chapter actually renders', async ({ page }) => {
  await page.goto('/#/module/td');
  await page.getByRole('tab', { name: /interactive labs/i }).click();

  /**
   * Scoped to the dialog. The index at the back of the issue sets its entries with the same ruled
   * row — term, leader, reference is the same shape as figure, leader, title — so an unscoped
   * `.fig-list-row` now finds a hundred and twenty index entries on the page underneath.
   */
  const dialog = page.getByRole('dialog');
  const listed = await dialog.locator('.fig-list-row .t-caption').first().textContent();
  expect(listed).toMatch(/^fig\. 5\.\d$/);

  // The list and the frames are built from the same source, so their counts cannot disagree —
  // every lab figure, plus the map that closes the chapter.
  const frames = await page.locator('figure.lab-figure').count();
  await expect(dialog.locator('.fig-list-row')).toHaveCount(frames + 1);
});

test.describe('on paper', () => {
  test.use({ colorScheme: 'light' });

  test('a chapter prints as the whole chapter, not the top of one', async ({ page }) => {
    /**
     * The dialog is `position: fixed`, and a fixed element is laid out against the viewport — which
     * in print is one page. Before the print stylesheet existed, asking for a chapter got you its
     * first screenful and none of the rest, silently.
     */
    await page.goto('/#/module/planning');
    await expect(page.getByRole('dialog')).toBeVisible();

    await page.emulateMedia({ media: 'print' });

    const dialog = page.getByRole('dialog');
    await expect(dialog).toHaveCSS('position', 'static');

    const height = await dialog.evaluate(el => el.getBoundingClientRect().height);
    expect(height, 'the chapter is still one screen tall').toBeGreaterThan(3000);
  });

  test('prints the document and not the controls', async ({ page }) => {
    await page.goto('/#/module/planning');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.emulateMedia({ media: 'print' });

    const visible = (selector: string) =>
      page.evaluate(
        s => [...document.querySelectorAll(s)].filter(e => getComputedStyle(e).display !== 'none').length,
        selector
      );

    // Tabs mean nothing on paper: a row of words with no way to say which one you are looking at.
    expect(await visible('[role="tablist"]'), 'tab strip printed').toBe(0);
    expect(await visible('[role="dialog"] input[type="range"]'), 'sliders printed').toBe(0);

    // The wordmark is a control on screen and the publication's title on paper. The first version
    // of this stylesheet hid every button and printed a folio with no masthead above it.
    expect(await visible('[role="dialog"] .wordmark'), 'the masthead lost its wordmark').toBe(1);

    // The prose is the point, and it is all there.
    expect(await page.locator('.t-prose p').count()).toBeGreaterThan(8);
  });

  test('sets the screen texture aside and keeps the trim marks', async ({ page }) => {
    await page.goto('/');
    await page.emulateMedia({ media: 'print' });

    // Grain is a screen texture; on paper it is either invisible or it is dirt.
    const grain = await page.evaluate(() => getComputedStyle(document.body, '::after').display);
    expect(grain).toBe('none');

    // Crop marks are hidden below 900px on screen. Paper has no narrow viewport.
    await page.setViewportSize({ width: 700, height: 900 });
    await expect(page.locator('.crop-marks')).toHaveCSS('display', 'block');
  });

  test('prints a chapter without the issue in front of it', async ({ page }) => {
    await page.goto('/');
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('#issue')).toHaveCSS('display', 'block');

    // Unfixing the dialog puts it after the landing page in the flow rather than over it.
    await page.goto('/#/module/dp');
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.locator('#issue')).toHaveCSS('display', 'none');
  });
});

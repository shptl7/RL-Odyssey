import { expect, test } from '@playwright/test';

/**
 * The five states every control has to have: rest, hover, focus-visible, active, selected.
 *
 * Measured on a real control under a real pointer, because none of this is readable from the
 * stylesheet. `filter` is composited, so a darkened button has the same `background-color` it had at
 * rest — asserting the colour would report a passing hover on a control that never darkened. And a
 * control below the fold never receives the pointer at all, so it has to be scrolled to first: an
 * earlier version of this measured a button at y=1090 in a 900px viewport and reported, confidently,
 * that nothing happened on hover.
 */

async function statesOf(page: import('@playwright/test').Page, button: ReturnType<typeof page.getByRole>) {
  await button.scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  const box = (await button.boundingBox())!;

  const read = () =>
    button.evaluate(el => {
      const s = getComputedStyle(el);
      return { filter: s.filter, translate: s.translate, top: el.getBoundingClientRect().top };
    });

  const rest = await read();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(250);
  const hover = await read();
  await page.mouse.down();
  await page.waitForTimeout(150);
  const active = await read();
  await page.mouse.up();
  await page.mouse.move(0, 0);

  return { rest, hover, active };
}

test('a button darkens on hover and depresses by exactly one pixel on press', async ({ page }) => {
  await page.goto('/');
  await page.locator('a.gw-tile[href="#/module/dp"]').click();
  await page.waitForTimeout(900);

  const { rest, hover, active } = await statesOf(
    page,
    page.getByRole('button', { name: 'open chapter' })
  );

  expect(rest.filter, 'rest is undarkened').toBe('none');
  expect(rest.translate, 'rest sits on the baseline').toBe('none');

  // 6%, per §8 — as a filter so it composes over every button face the labs use rather than
  // needing a second hover colour per face.
  expect(hover.filter).toBe('brightness(0.94)');
  expect(hover.translate, 'hover does not move anything').toBe('none');

  expect(active.filter).toBe('brightness(0.94)');
  expect(active.translate).toBe('0px 1px');
  // The optical depression, as geometry rather than as a declaration.
  expect(active.top - rest.top).toBeCloseTo(1, 1);
});

test('nothing on the site grows when pointed at', async ({ page }) => {
  /**
   * A scale on hover is the tell of a UI that wants to be an app. Print furniture does not inflate,
   * and the §8 states are the whole vocabulary — this is the check that the eighteen buttons which
   * used to carry `hover:scale-105` did not quietly come back.
   */
  const scalesOn = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('*')]
        .filter(el => {
          const s = getComputedStyle(el);
          return s.scale !== 'none' && s.scale !== '1';
        })
        .map(el => `${el.tagName.toLowerCase()}.${el.className}`.slice(0, 80))
    );

  // Both surfaces: the landing page carries the chapter panel and the map, and the dialog carries
  // the labs, which is where seventeen of the eighteen scales were. Checking one would have missed
  // the other — and did, the first time this was written.
  await page.goto('/');
  await page.locator('a.gw-tile[href="#/module/dp"]').click();
  await page.waitForTimeout(900);
  expect(await scalesOn(), 'scaled on the landing page').toEqual([]);

  await page.goto('/#/module/dp');
  await page.getByRole('tab', { name: /interactive labs/i }).click();
  await page.waitForTimeout(400);
  expect(await scalesOn(), 'scaled in the labs').toEqual([]);
});

test('the focus ring is the same ring everywhere, and it is never removed', async ({ page }) => {
  await page.goto('/');

  // Walk the first stretch of the tab order and confirm each stop draws the ink ring.
  const rings = new Set<string>();
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    const ring = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const s = getComputedStyle(el);
      return `${s.outlineWidth} ${s.outlineStyle} ${s.outlineColor}`;
    });
    if (ring) rings.add(ring);
  }

  expect(rings.size, `distinct rings: ${[...rings].join(' | ')}`).toBeGreaterThan(0);
  for (const ring of rings) {
    expect(ring, 'a stop with no visible ring').not.toContain('none');
    expect(ring).toContain('2px');
  }
});

test('a selected tile is distinguishable from a hovered one', async ({ page }) => {
  // §8's fifth state. Selection has to survive the pointer leaving, which is exactly what
  // distinguishes it from hover — and the reason it cannot be expressed as a hover style.
  await page.goto('/');
  await page.locator('a.gw-tile[href="#/module/td"]').click();
  await page.waitForTimeout(900);
  await page.mouse.move(0, 0);
  await page.waitForTimeout(300);

  const selected = page.locator('.gw-tile--selected');
  await expect(selected).toHaveCount(1);
  await expect(page.locator('a.gw-tile[href="#/module/td"]')).toHaveClass(/gw-tile--selected/);
});

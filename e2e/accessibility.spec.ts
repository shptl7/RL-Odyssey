import { expect, test } from '@playwright/test';
import { MODULE_IDS, openLabs, resolveToken } from './helpers';

/**
 * These assertions exist because labelling is exactly the kind of thing that rots: a new
 * slider or canvas is easy to add and easy to forget. Failing here is the point.
 */

for (const moduleId of MODULE_IDS) {
  test(`every slider in ${moduleId} has an accessible name`, async ({ page }) => {
    await openLabs(page, moduleId);

    const unlabelled = await page.evaluate(() =>
      [...document.querySelectorAll('input[type=range]')]
        .filter(el => {
          if (el.getAttribute('aria-label')) return false;
          const id = el.getAttribute('id');
          if (id && document.querySelector(`label[for="${CSS.escape(id)}"]`)) return false;
          return !el.closest('label');
        })
        .map(el => el.id || el.outerHTML.slice(0, 80))
    );

    expect(unlabelled, 'sliders with no label').toEqual([]);
  });

  test(`every canvas in ${moduleId} is described or explicitly decorative`, async ({ page }) => {
    await openLabs(page, moduleId);

    const undescribed = await page.evaluate(() =>
      [...document.querySelectorAll('canvas')]
        .filter(c => c.getAttribute('aria-hidden') !== 'true' && !c.getAttribute('aria-label'))
        .map(c => c.className.slice(0, 80))
    );

    expect(undescribed, 'canvases with neither aria-label nor aria-hidden').toEqual([]);
  });

  test(`grouped toggles in ${moduleId} expose their state`, async ({ page }) => {
    await openLabs(page, moduleId);

    const missing = await page.evaluate(() =>
      [...document.querySelectorAll('[role="group"] button')]
        .filter(b => !b.hasAttribute('aria-pressed'))
        .map(b => (b.textContent || '').trim().slice(0, 40))
    );

    expect(missing, 'buttons in a role=group without aria-pressed').toEqual([]);
  });
}

test('the page has a skip link that reaches the curriculum', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: /skip to curriculum/i });
  await expect(skip).toBeFocused();
});

test('the landing page draws nothing decorative', async ({ page }) => {
  /**
   * This used to assert that the hero's particle canvas was `aria-hidden`. That canvas is gone: it
   * animated 35 random coloured dots and computed nothing, on a site whose claim is that every lab
   * runs a real algorithm.
   *
   * The invariant worth keeping is the stronger one it implied — the landing page has no decorative
   * drawing at all. Every canvas on the site now belongs to a lab and is covered by the per-module
   * loop above, which requires a real description. Figure 1 arrives as SVG and DOM, so this should
   * still hold once the gridworld lands.
   */
  await page.goto('/');
  await expect(page.locator('canvas')).toHaveCount(0);
});

test('keyboard focus is visible against the page background', async ({ page }) => {
  /**
   * Chrome's default `outline: auto` takes its colour from the element's text colour, so before the
   * explicit rule in index.css the ring on dark-text controls resolved to rgb(16, 16, 16) against
   * the then-#0a0a0f body — present, and invisible. The palette is paper now, but the hazard is the
   * same in reverse, so the rule still pins one colour and this walks real Tab stops to require it.
   *
   * The waits matter: Tailwind v4's `transition-colors` includes outline-color, so an immediate read
   * catches the interpolation from currentColor rather than the settled value.
   */
  await page.goto('/');

  const expected = await resolveToken(page, '--ink');

  for (let i = 0; i < 5; i++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(250);

    const ring = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const style = getComputedStyle(el);
      return {
        label: (el.textContent ?? '').trim().slice(0, 40),
        color: style.outlineColor,
        width: parseFloat(style.outlineWidth),
      };
    });

    expect(ring, `tab stop ${i + 1} focused nothing`).not.toBeNull();
    expect(ring!.width, `${ring!.label}: ring too thin`).toBeGreaterThanOrEqual(2);
    expect(ring!.color, `${ring!.label}: ring is not the pinned ink colour`).toBe(expected);
  }
});

test('every chapter is reachable by a real anchor', async ({ page }) => {
  /**
   * This replaces the old assertion about the roadmap card's stretched ::after overlay. The cards
   * are gone; chapters are tiles on Figure 1 now, and Ruling 1 in the design spec turns on their
   * being genuine anchors written into the markup rather than divs with click handlers — that is
   * what makes them keyboard-reachable, right-clickable and deep-linkable on a site with one route.
   *
   * Scoped to the curriculum section but not to the grid: below 640px Figure 1 becomes a list and
   * those anchors are not tiles, and every chapter still has to be one href away either way. The
   * section is also what keeps this about the map now that the index at the back of the issue links
   * to every chapter too.
   */
  await page.goto('/');

  for (const id of MODULE_IDS) {
    const anchor = page.locator(`#curriculum a[href="#/module/${id}"]`).first();
    await expect(anchor, `no anchor for ${id}`).toHaveCount(1);
  }
});

test('a chapter anchor takes the pinned focus ring', async ({ page }) => {
  await page.goto('/');

  const ring = await page.evaluate(() => {
    // The curriculum section, so this holds at the width where the map is a list rather than tiles.
    const anchor = document.querySelector<HTMLElement>('#curriculum a[href="#/module/bandits"]');
    if (!anchor) return null;
    anchor.focus();
    const style = getComputedStyle(anchor);
    return { width: parseFloat(style.outlineWidth), color: style.outlineColor };
  });

  expect(ring, 'chapter anchor not found').not.toBeNull();
  expect(ring!.width).toBeGreaterThanOrEqual(2);
  expect(ring!.color).toBe(await resolveToken(page, '--ink'));
});

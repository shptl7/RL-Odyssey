import { expect, test } from '@playwright/test';
import { MODULE_IDS, openLabs } from './helpers';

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

/**
 * Resolves a CSS custom property to the `rgb(...)` string `getComputedStyle` reports for a colour,
 * so the focus-ring tests below compare against the live token instead of a transcribed literal.
 *
 * They used to hard-code rgb(0, 212, 255). That passed for exactly as long as the palette held
 * still, and broke the moment it changed — the same drift that stale README counts and uncited
 * figures in prose used to have, both of which are now derived from source for the same reason.
 * A hard-coded value here tests the palette; the token tests the rule.
 */
async function resolveToken(page: import('@playwright/test').Page, token: string): Promise<string> {
  return page.evaluate(name => {
    const probe = document.createElement('span');
    probe.style.color = `var(${name})`;
    document.body.appendChild(probe);
    const resolved = getComputedStyle(probe).color;
    probe.remove();
    return resolved;
  }, token);
}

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

test('the stretched roadmap card outlines the card, not just its title', async ({ page }) => {
  // The card's only interactive element is the title button, with a stretched ::after covering the
  // whole card. A ring on the title alone would not show which card is selected, so the button
  // suppresses its own outline and the overlay carries it.
  await page.goto('/');

  const ring = await page.evaluate(() => {
    const button = [...document.querySelectorAll('h3 button')].find(b =>
      b.textContent?.includes('Multi-Armed')
    ) as HTMLElement | undefined;
    if (!button) return null;
    button.focus();
    return {
      self: getComputedStyle(button).outlineStyle,
      overlayWidth: parseFloat(getComputedStyle(button, '::after').outlineWidth),
      overlayColor: getComputedStyle(button, '::after').outlineColor,
    };
  });

  expect(ring, 'roadmap card button not found').not.toBeNull();
  expect(ring!.self).toBe('none');
  expect(ring!.overlayWidth).toBeGreaterThanOrEqual(2);
  expect(ring!.overlayColor).toBe(await resolveToken(page, '--ink'));
});

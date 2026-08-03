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

test('decorative hero canvas is hidden from assistive tech', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('section canvas').first()).toHaveAttribute('aria-hidden', 'true');
});

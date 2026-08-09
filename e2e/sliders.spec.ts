import { expect, test } from '@playwright/test';
import { MODULE_IDS, resolveToken } from './helpers';

/**
 * The sliders, which were the last operating-system widget on the site.
 *
 * Thirty across sixteen labs, each carrying `accent-accent` and nothing else — the platform control
 * with a coral tint. They are a marker on a ruled scale now.
 *
 * What is checked here is not the marker's colour: Chrome does not expose `::-webkit-slider-thumb`
 * to `getComputedStyle` — asking for it returns the input's own box, 96x20, which is why there is no
 * assertion about a 9x15 coral rectangle below. What is checked is everything `appearance: none`
 * actually puts at risk, which is the control still being a control.
 */

test('every slider on the site is styled rather than the platform’s', async ({ page }) => {
  let seen = 0;

  for (const id of MODULE_IDS) {
    await page.goto(`/#/module/${id}`, { waitUntil: 'networkidle' });
    await page.getByRole('tab', { name: /interactive labs/i }).click();
    await page.getByText('Loading lab').first().waitFor({ state: 'hidden' }).catch(() => {});

    const sliders = page.locator('input[type="range"]');
    const count = await sliders.count();
    if (count === 0) continue;
    seen += count;

    const styles = await sliders.evaluateAll(nodes =>
      nodes.map(n => {
        const s = getComputedStyle(n);
        return { appearance: s.appearance, cursor: s.cursor, className: n.className };
      })
    );

    for (const style of styles) {
      expect(style.appearance, `${id}: a slider is still the platform control`).toBe('none');
      expect(style.cursor, `${id}: a slider does not say it is one`).toBe('pointer');
      /* `accent-color` does nothing once `appearance` is none, so a slider carrying the utility is
         either a dead class or a sign someone reached for it instead of the rule. */
      expect(style.className, `${id}: a slider carries the inert accent utility`).not.toContain(
        'accent-accent'
      );
    }
  }

  /**
   * Guards the guard. Every assertion above sits inside two loops that a `continue` can skip, and a
   * change that stopped the labs tab from rendering — or this locator from matching — would leave
   * this test green having examined nothing. Twenty, against the thirty in the source, because a
   * chapter's later labs are lazy and not all of them have mounted when the tab first paints.
   */
  expect(seen, 'no sliders were examined').toBeGreaterThan(20);
});

test('keeps its focus ring, which is what a restyle usually costs', async ({ page }) => {
  await page.goto('/#/module/planning', { waitUntil: 'networkidle' });
  await page.getByRole('tab', { name: /interactive labs/i }).click();
  await page.getByText('Loading lab').first().waitFor({ state: 'hidden' }).catch(() => {});

  const slider = page.locator('input[type="range"]').first();
  await slider.focus();

  const ring = await slider.evaluate(el => {
    const s = getComputedStyle(el);
    return { width: parseFloat(s.outlineWidth), color: s.outlineColor };
  });

  expect(ring.width).toBeGreaterThanOrEqual(2);
  expect(ring.color).toBe(await resolveToken(page, '--ink'));
});

test('still moves by keyboard, which is the other thing a restyle costs', async ({ page }) => {
  await page.goto('/#/module/planning', { waitUntil: 'networkidle' });
  await page.getByRole('tab', { name: /interactive labs/i }).click();
  await page.getByText('Loading lab').first().waitFor({ state: 'hidden' }).catch(() => {});

  const slider = page.locator('input[type="range"]').first();
  await slider.focus();

  const before = await slider.inputValue();
  await page.keyboard.press('ArrowRight');
  const after = await slider.inputValue();
  expect(Number(after), 'arrow key did not move the slider').toBeGreaterThan(Number(before));

  await page.keyboard.press('ArrowLeft');
  expect(await slider.inputValue()).toBe(before);
});

test('does not print, because a control is not a document', async ({ page }) => {
  await page.goto('/#/module/planning', { waitUntil: 'networkidle' });
  await page.getByRole('tab', { name: /interactive labs/i }).click();
  await page.getByText('Loading lab').first().waitFor({ state: 'hidden' }).catch(() => {});

  await expect(page.locator('input[type="range"]').first()).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('input[type="range"]').first()).toBeHidden();
});

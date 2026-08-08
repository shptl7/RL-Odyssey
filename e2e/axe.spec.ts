import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/**
 * The accessibility audit, run rather than asserted.
 *
 * The other specs check the things this project has decided matter — roles, names, focus order,
 * contrast at every heat step, values kept out of the accessible name. Those are the invariants
 * somebody thought about. This is the sweep for the ones nobody thought about, which is the only
 * kind that ships.
 *
 * Scoped to the page's own chrome and the module dialog's document. The labs inside the dialog are
 * still in the pre-redesign vocabulary and carry known contrast failures; including them would mean
 * either a red suite or a suppression list long enough to hide a real regression, and neither is an
 * audit. That work is tracked separately.
 */

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

/** Reports the rule and the element, so a failure is actionable without opening a report file. */
function summarise(violations: Awaited<ReturnType<AxeBuilder['analyze']>>['violations']) {
  return violations.map(
    v => `${v.id} (${v.impact}) — ${v.help} — ${v.nodes.length} node(s): ${v.nodes[0]?.target.join(' ')}`
  );
}

test('the landing page has no violations', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);

  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(summarise(violations)).toEqual([]);
});

test('the landing page has none after the agent has walked', async ({ page }) => {
  // Selection, the live region and the trail all only exist once something has happened, and a
  // scan of the resting page never sees them.
  await page.goto('/');
  await page.locator('a[href="#/module/td"]').click();
  await page.waitForTimeout(2200);

  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(summarise(violations)).toEqual([]);
});

test('the module dialog has no violations', async ({ page }) => {
  await page.goto('/#/module/dp');
  await page.evaluate(() => document.fonts.ready);

  const { violations } = await new AxeBuilder({ page })
    .withTags(TAGS)
    // The labs are the separate piece of work; the frame around them is not.
    .exclude('figure.lab-figure')
    .analyze();

  expect(summarise(violations)).toEqual([]);
});

test('the unknown-chapter state has no violations', async ({ page }) => {
  await page.goto('/#/module/not-a-real-chapter');
  await page.evaluate(() => document.fonts.ready);

  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(summarise(violations)).toEqual([]);
});

test('the sub-640px list has no violations', async ({ page }) => {
  // A different component tree, not the same one restyled — so it needs its own sweep.
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);

  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(summarise(violations)).toEqual([]);
});

import { expect, test } from '@playwright/test';

/**
 * The index at the back of the volume — and the only way into this site that is not a chapter.
 *
 * The unit suite checks the entries. These check the thing only a browser can: that a reference
 * actually lands the reader on what it names.
 */

test('sits at the back of the issue and says how to read a reference', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });

  const index = page.locator('#index');
  await index.scrollIntoViewIfNeeded();
  await expect(index.getByRole('heading', { name: 'index' })).toBeVisible();
  await expect(index).toContainText('a figure is a chapter, a pair is a chapter and a section');

  // Every entry has at least one reference, or it is not an index entry.
  const entries = index.locator('li');
  expect(await entries.count()).toBeGreaterThan(80);
  expect(await index.locator('li a').count()).toBeGreaterThanOrEqual(await entries.count());
});

test('a chapter reference opens that chapter', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.getByLabel(/run a finger/).fill('Baird');

  const entry = page.locator('#index li').first();
  // Typographic apostrophe: the prose is set in them, and the index keeps the capital through one.
  await expect(entry).toContainText('Baird’s counterexample');
  await entry.locator('a').first().click();

  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'The Deadly Triad' })).toBeVisible();
});

test('a section reference opens the chapter at that section', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.getByLabel(/run a finger/).fill('bootstrapping');

  const reference = page.locator('#index li a').first();
  // The reference that earns the index its keep: the section where the term is defined.
  await expect(reference).toHaveAttribute('href', '#/module/td/sec/1');
  await reference.click();

  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.locator('#sec-5-1')).toBeInViewport();
});

test('a section route is deep-linkable', async ({ page }) => {
  await page.goto('/#/module/traces/sec/3', { waitUntil: 'networkidle' });

  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.locator('#sec-9-3')).toBeInViewport();
  // Sections live on the tab a chapter opens with, so nothing should have switched.
  await expect(page.getByRole('tab', { name: /theory/i })).toHaveAttribute('aria-selected', 'true');
});

test('narrows in place rather than replacing the page with results', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  const all = await page.locator('#index li').count();

  await page.getByLabel(/run a finger/).fill('policy');
  const some = await page.locator('#index li').count();
  expect(some).toBeGreaterThan(0);
  expect(some).toBeLessThan(all);
  await expect(page.locator('#index')).toContainText(`of ${all} entries`);

  // And says so plainly rather than showing an empty column.
  await page.getByLabel(/run a finger/).fill('zzzz');
  await expect(page.locator('#index li')).toHaveCount(0);
  await expect(page.locator('#index')).toContainText('Nothing under that');

  await page.getByLabel(/run a finger/).fill('');
  await expect(page.locator('#index li')).toHaveCount(all);
});

test('sets in two columns on a wide measure and one on a phone', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  const columnCount = () =>
    page.locator('#index ul').evaluate(el => getComputedStyle(el).columnCount);

  // `.fig-list` was borrowed for this first, and it is `display: grid` — which ignores CSS columns
  // outright, so the index set in one column at every width and looked deliberate doing it.
  expect(await columnCount()).toBe('2');

  await page.setViewportSize({ width: 375, height: 700 });
  expect(await columnCount()).toBe('auto');
});

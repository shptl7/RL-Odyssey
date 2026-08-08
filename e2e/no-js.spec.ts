import { expect, test } from '@playwright/test';
import { MODULE_IDS } from './helpers';

/**
 * The site with JavaScript turned off.
 *
 * Only meaningful against the built output: the prerender is a build plugin, so the dev server
 * serves the same empty root div it always did. That is the same reason the Playwright config
 * switches to `npm run preview` under CI — a thing that only exists after a build has to be tested
 * after a build, or the test is theatre.
 *
 * Run locally with:  CI=1 npx playwright test e2e/no-js.spec.ts --project=desktop
 */
test.describe('with JavaScript disabled', () => {
  test.skip(!process.env.CI, 'needs the built output; the dev server does not prerender');
  test.use({ javaScriptEnabled: false });

  test('every chapter is one link away from the landing page', async ({ page }) => {
    await page.goto('/');

    for (const id of MODULE_IDS) {
      await expect(
        page.locator(`a[href="module/${id}/index.html"]`),
        `${id} is not reachable without JavaScript`
      ).toHaveCount(1);
    }

    // Direction rather than a blank page: the reader is told what needs JavaScript and what does not.
    // Asserted on the paragraph rather than on <noscript> itself — Chrome parses the contents into
    // real child nodes when scripting is off, which is why the anchors above resolve, but reading
    // text off the noscript element returns empty.
    await expect(page.locator('noscript p').first()).toContainText('The ten chapters themselves');
    await expect(page.locator('noscript ol li')).toHaveCount(MODULE_IDS.length);
  });

  test('a chapter page carries its own prose and its own mathematics', async ({ page }) => {
    await page.goto('/module/td/index.html');

    await expect(page).toHaveTitle(/Temporal-Difference Learning/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Temporal-Difference Learning');

    // The narrative, not a summary of it.
    const paragraphs = await page.locator('.t-prose p').count();
    expect(paragraphs, 'the chapter narrative did not render').toBeGreaterThan(8);

    // KaTeX runs in Node, so the fallback gets real mathematics rather than quoted source.
    expect(await page.locator('.katex').count(), 'no rendered maths').toBeGreaterThan(3);

    // And it is the same content the app renders, not a second copy that can drift.
    await expect(page.locator('.t-prose')).toContainText('Temporal-difference learning takes both');
  });

  test('every chapter page renders, and gets back to the map', async ({ page }) => {
    for (const id of MODULE_IDS) {
      await page.goto(`/module/${id}/index.html`);
      await expect(page.getByRole('heading', { level: 1 }), id).toBeVisible();
      await expect(page.locator('a[href="../../index.html"]').first(), id).toHaveCount(1);
    }
  });

  test('the fallback is styled, not raw markup', async ({ page }) => {
    // It ships the built stylesheet, so a reader without JavaScript gets the paper rather than
    // Times New Roman on white.
    await page.goto('/module/dp/index.html');

    const background = await page.evaluate(
      () => getComputedStyle(document.body).backgroundColor
    );
    expect(background).toBe('rgb(250, 246, 238)');
  });
});

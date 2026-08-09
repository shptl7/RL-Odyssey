import { expect, test } from '@playwright/test';
import { MODULE_IDS } from './helpers';
// Playwright gives each test a fresh browser context, so localStorage starts empty.

// Completing one module of N. Derived, not hard-coded: this assertion silently broke when the
// eighth module was added, and the same trap is waiting for the ninth. Mirrors the app's own
// rounding in src/hooks/ProgressProvider.tsx's completionPercentage.
const ONE_MODULE_PERCENT = `${Math.round(100 / MODULE_IDS.length)}%`;

test('landing page renders', async ({ page }) => {
  await page.goto('/');
  // The h1 is the page's subject, not the wordmark — "RL Odyssey" is the header's, and a site name
  // as the only h1 tells a screen-reader user nothing about what the page is.
  await expect(
    page.getByRole('heading', { name: /Reinforcement learning, one chapter at a time/, level: 1 })
  ).toBeVisible();
});

/**
 * Opened from the progress list rather than from Figure 1. A click on a tile selects the chapter and
 * sends the agent walking to it — the grid is the map, not the door — so these two assertions, which
 * are about routing and history rather than about the map, use the other way in.
 */
const openBandits = (page: import('@playwright/test').Page) =>
  page.locator('#progress').getByRole('button', { name: /Multi-Armed Bandits/ }).click();

test('opening a module puts it in the URL and Back closes it', async ({ page }) => {
  await page.goto('/');
  await openBandits(page);

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  expect(page.url()).toContain('#/module/bandits');

  await page.goBack();
  await expect(dialog).toBeHidden();
});

test('Escape unwinds the entry that opened the module rather than adding another', async ({ page }) => {
  // The hook infers the push from the hashchange itself rather than from openModule having been
  // called, so any route in behaves the same. Without that, closing appends '#/' and Back reopens
  // the module the reader just dismissed.
  await page.goto('/');
  await openBandits(page);
  await expect(page.getByRole('dialog')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();

  await page.goBack();
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('a module is deep-linkable', async ({ page }) => {
  await page.goto('/#/module/td');
  await expect(
    page.getByRole('dialog').getByRole('heading', { name: 'Temporal-Difference Learning' })
  ).toBeVisible();
});

test('an unknown module id does not open a dialog', async ({ page }) => {
  await page.goto('/#/module/not-a-real-module');
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('Escape closes the module and clears the hash', async ({ page }) => {
  await page.goto('/#/module/bandits');
  await expect(page.getByRole('dialog')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  expect(page.url()).not.toContain('#/module/');
});

test('the dialog traps focus and locks background scroll', async ({ page }) => {
  await page.goto('/#/module/bandits');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();

  // Focus starts inside the dialog.
  const focusInside = await page.evaluate(
    () => document.querySelector('[role="dialog"]')?.contains(document.activeElement) ?? false
  );
  expect(focusInside).toBe(true);

  await expect(page.locator('body')).toHaveCSS('overflow', 'hidden');

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  // Scroll lock released — inline style cleared.
  const overflow = await page.evaluate(() => document.body.style.overflow);
  expect(overflow).toBe('');
});

test('every header link reaches its section', async ({ page }) => {
  await page.goto('/');

  // The header carries three links and is no longer sticky, so there is no active-item highlight to
  // assert — an aria-current mark on a header that has scrolled out of sight marks nothing. What
  // matters is that each link lands on its section.
  for (const [label, id] of [
    ['chapters', 'curriculum'],
    ['figures', 'equations'],
    ['about', 'resources'],
  ] as const) {
    await page.getByRole('button', { name: label, exact: true }).click();
    await expect(page.locator(`#${id}`)).toBeInViewport({ timeout: 5000 });
  }
});

test('progress is shared across the page and persists across a reload', async ({ page }) => {
  await page.goto('/');

  const firstCheckbox = page.locator('#progress [role="checkbox"]').first();
  await firstCheckbox.scrollIntoViewIfNeeded();
  await expect(page.locator('#progress')).toContainText('0%');

  await firstCheckbox.click();
  await expect(firstCheckbox).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#progress')).toContainText(ONE_MODULE_PERCENT);

  // The same state must be visible inside the module dialog — one source of truth.
  await page.goto('/#/module/bandits');
  await expect(page.getByRole('button', { name: /Completed/ })).toBeVisible();

  await page.goto('/');
  await page.locator('#progress').scrollIntoViewIfNeeded();
  await expect(page.locator('#progress')).toContainText(ONE_MODULE_PERCENT);
});

test('resetting progress requires confirmation', async ({ page }) => {
  await page.goto('/');
  await page.locator('#progress [role="checkbox"]').first().click();
  await expect(page.locator('#progress')).toContainText(ONE_MODULE_PERCENT);

  await page.getByRole('button', { name: /reset all progress/i }).click();
  await page.getByRole('button', { name: /Yes, reset/ }).click();
  await expect(page.locator('#progress')).toContainText('0%');
});

test('the cheat sheet opens and closes on Escape', async ({ page }) => {
  await page.goto('/');
  // It lives in the resources section now: Figure 1 replaced the roadmap toolbar it used to sit in,
  // and a reference document belongs with the references. The sheet itself is untouched.
  await page.getByRole('button', { name: /cheat sheet/i }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('RL Master Cheat Sheet');

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('no raw LaTeX source leaks into rendered prose', async ({ page }) => {
  await page.goto('/#/module/pg');

  for (const tab of ['theory & math', 'interactive labs']) {
    await page.getByRole('tab', { name: new RegExp(tab, 'i') }).click();
    await page.waitForTimeout(400);

    const leaks = await page.evaluate(() => {
      const bad: string[] = [];
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let node: Node | null;
      while ((node = walk.nextNode())) {
        const parent = (node as Text).parentElement;
        // KaTeX output legitimately contains these; code blocks are meant to be literal.
        if (parent?.closest('.katex') || parent?.closest('pre')) continue;
        const text = node.textContent ?? '';
        if (/\$[^$]{1,40}\$/.test(text) || /\\[a-zA-Z]{2,}/.test(text) || /_\{[^}]+\}/.test(text)) {
          bad.push(text.trim().slice(0, 80));
        }
      }
      return bad;
    });

    expect(leaks, `unrendered LaTeX on the ${tab} tab`).toEqual([]);
  }
});

test('every registered theory narrative renders as prose and math', async ({ page }) => {
  // Covers every chapter that has a narrative registered, where the pg-only test above covers one
  // module's whole page. What this checks is that the math rendered at all and that no visible
  // source survived into the prose.
  //
  // It deliberately does NOT carry the weight of "no raw TeX in a body". It cannot: bodies are
  // template literals, so `\alpha` loses its backslash before it ever reaches the DOM and `\frac`
  // becomes a form feed. Both are invisible here. That check lives in
  // src/data/theory/theory.test.ts, which reads the source instead.
  for (const id of MODULE_IDS) {
    await page.goto(`/#/module/${id}`);

    // Detect the narrative by its own card heading. Three lab components also use <h4>, so a
    // heading-level probe would be ambiguous; this name is unique to TheoryNarrative.
    const dialog = page.getByRole('dialog');
    if ((await dialog.getByRole('heading', { level: 3, name: 'Theory' }).count()) === 0) {
      continue; // no narrative registered for this chapter yet
    }

    /**
     * Math rendered rather than dropped: KaTeX leaves its own markup behind.
     *
     * Scrolled to first, because KaTeX is a 254 kB chunk that is now fetched when a formula is
     * approached rather than on mount — a narrative's first equation usually sits below the fold of
     * the dialog it opens in, and nothing should be paying for it until the reader gets there. A
     * reader never sees the gap: the 400px margin renders it before it is on screen.
     */
    const math = dialog.locator('.math-block').first();
    await math.scrollIntoViewIfNeeded();
    await expect(dialog.locator('.katex').first()).toBeVisible();

    // Same tree walk as the test above, and for the same reason: KaTeX embeds the TeX source in an
    // annotation node, so anything inside .katex must be skipped or every rendered formula reads
    // as a leak.
    const leaks = await page.evaluate(() => {
      const bad: string[] = [];
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let node: Node | null;
      while ((node = walk.nextNode())) {
        const parent = (node as Text).parentElement;
        if (parent?.closest('.katex') || parent?.closest('pre')) continue;
        const text = node.textContent ?? '';
        if (/\$[^$]{1,40}\$/.test(text) || /\[a-zA-Z]{2,}/.test(text) || /_\{[^}]+\}/.test(text)) {
          bad.push(text.trim().slice(0, 80));
        }
      }
      return bad;
    });

    expect(leaks, `unrendered LaTeX in the ${id} narrative`).toEqual([]);
  }
});

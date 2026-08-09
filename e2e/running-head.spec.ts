import { expect, test } from '@playwright/test';

/**
 * The running head: where you are, on every screen of a chapter that has no pages.
 *
 * The assertions are about what it says at a given scroll position, not about how it computes that
 * — the component measures on scroll rather than observing intersections, and a test written
 * against the mechanism would pass just as happily if the strip named the wrong section.
 */

const HEAD = '[data-running-head]';

async function scrollChapterTo(page: import('@playwright/test').Page, y: number) {
  await page.getByRole('dialog').evaluate((el, to) => el.scrollTo(0, to), y);
  // One frame for the listener, one for the commit.
  await page.waitForTimeout(250);
}

/**
 * Put a named part at the top of the chapter, rather than scrolling to a pixel.
 *
 * These used to scroll to 1200 and 2600 and assert which section was there, which was a fact about
 * how tall the chapter happened to be — adding a contents list to the head of every chapter moved
 * everything down by four hundred pixels and two of them began asserting the wrong section. What
 * the strip has to do is name the part the reader is in, so the tests say which part and let the
 * page decide where it is.
 */
async function scrollTo(page: import('@playwright/test').Page, domId: string) {
  await page.locator(`#${domId}`).evaluate(el => el.scrollIntoView({ block: 'start' }));
  await page.waitForTimeout(250);
}

test('stays out of the way while the chapter masthead is still on screen', async ({ page }) => {
  await page.goto('/#/module/td', { waitUntil: 'networkidle' });

  // The chapter's own masthead says the same thing at the top of the page, and two of them at once
  // is one too many.
  await expect(page.locator(HEAD)).toHaveAttribute('data-active', 'false');
  await expect(page.locator(HEAD)).toHaveCSS('opacity', '0');
});

test('names the section the reader is inside, and keeps up as they move', async ({ page }) => {
  await page.goto('/#/module/td', { waitUntil: 'networkidle' });

  await scrollTo(page, 'sec-5-1');
  await expect(page.locator(HEAD)).toHaveAttribute('data-active', 'true');
  await expect(page.locator(HEAD)).toContainText('§5.1');
  await expect(page.locator(HEAD)).toContainText('Bootstrapping without a model');

  await scrollTo(page, 'sec-5-4');
  await expect(page.locator(HEAD)).toContainText('§5.4');
  await expect(page.locator(HEAD)).toContainText('Learning about a policy you do not follow');

  // Back up, and it must come back rather than only ever advancing.
  await scrollTo(page, 'sec-5-1');
  await expect(page.locator(HEAD)).toContainText('§5.1');

  await scrollChapterTo(page, 0);
  await expect(page.locator(HEAD)).toHaveAttribute('data-active', 'false');
});

test('names plates on the labs tab, since that is what is numbered there', async ({ page }) => {
  await page.goto('/#/module/td', { waitUntil: 'networkidle' });
  await page.getByRole('tab', { name: /interactive labs/i }).click();
  await page.getByText('Loading lab').first().waitFor({ state: 'hidden' }).catch(() => {});

  await scrollChapterTo(page, 1400);
  await expect(page.locator(HEAD)).toContainText('fig. 5.');
  await expect(page.locator(HEAD)).not.toContainText('§');
});

test('carries the chapter it is in, and always that chapter', async ({ page }) => {
  for (const [id, expected] of [
    ['bandits', 'ch. 01'],
    ['traces', 'ch. 09'],
  ] as const) {
    await page.goto(`/#/module/${id}`, { waitUntil: 'networkidle' });
    await scrollChapterTo(page, 1400);
    await expect(page.locator(HEAD), id).toContainText(expected);
  }
});

test('is a locator, not a control, and not a second structure to navigate', async ({ page }) => {
  await page.goto('/#/module/td', { waitUntil: 'networkidle' });
  await scrollChapterTo(page, 2600);

  // Hidden from assistive technology on purpose: the heading structure already answers "where am I"
  // precisely and on demand, and a strip that silently rewrites itself as the page moves would be
  // a second, noisier answer to the same question.
  await expect(page.locator(HEAD)).toHaveAttribute('aria-hidden', 'true');
  expect(await page.locator(`${HEAD} a, ${HEAD} button`).count()).toBe(0);
  // It lies over the chapter, so it must not intercept a click meant for what is underneath it.
  await expect(page.locator(HEAD)).toHaveCSS('pointer-events', 'none');
});

test('does not print', async ({ page }) => {
  await page.goto('/#/module/td', { waitUntil: 'networkidle' });
  await scrollChapterTo(page, 2600);
  await expect(page.locator(HEAD)).toBeVisible();

  // Paper already has the real furniture: a folio, a rule, and an edge to stop at.
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator(HEAD)).toBeHidden();
});

test('keeps both halves legible on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  await page.goto('/#/module/td', { waitUntil: 'networkidle' });
  await scrollTo(page, 'sec-5-4');

  /**
   * The chapter's name goes and the position stays: a reader chose this chapter, but where they are
   * inside it is the thing they cannot get any other way.
   *
   * `useInnerText`, because the plain form compares `textContent`, which includes text inside a
   * `display: none` element — the first version of this assertion passed the chapter title straight
   * through and would have gone green whether the name was hidden or not.
   */
  await expect(page.locator(HEAD)).toContainText('ch. 05', { useInnerText: true });
  await expect(page.locator(HEAD)).not.toContainText('Temporal-Difference Learning', {
    useInnerText: true,
  });

  /**
   * The reference stays and the section's title goes with the chapter's.
   *
   * "§5.4 Learning about a policy you do not follow" is 49px too wide at this width. It used to be
   * ellipsised, which this test caught: a locator that trails off mid-word is worse than a shorter
   * one, and it was doing it on the longest headings — the ones a reader is most likely to be lost
   * inside.
   */
  await expect(page.locator(HEAD)).toContainText('§5.4', { useInnerText: true });
  await expect(page.locator(HEAD)).not.toContainText('Learning about a policy you do not follow', {
    useInnerText: true,
  });

  const clipped = await page.locator(HEAD).evaluate(node => {
    const inner = node.firstElementChild!;
    return {
      strip: inner.scrollWidth - inner.clientWidth,
      // Nothing inside it may be clipped either: showing less is the answer, not trailing off.
      parts: [...inner.children].map(c => c.scrollWidth - c.clientWidth),
    };
  });
  expect(clipped.strip, 'the strip overflows its own width').toBe(0);
  expect(clipped.parts, 'something in the strip is ellipsised').toEqual([0, 0]);
});

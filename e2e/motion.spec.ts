import { expect, test } from '@playwright/test';

/**
 * The motion vocabulary, which is one idea: ink arrives by soaking into paper, never by moving
 * across it.
 *
 * The site already had motion for things that change — a tile re-tinting, the agent stepping. What
 * these check is the half that was missing and the rule it was given: an arrival animates opacity
 * and nothing else.
 */

test('a chapter plate soaks in rather than appearing', async ({ page }) => {
  await page.goto('/#/module/td', { waitUntil: 'domcontentloaded' });

  const plate = page.locator('.chapter-plate');
  await plate.waitFor();

  const running = await plate.evaluate(node =>
    node.getAnimations().map(a => ({
      name: (a as CSSAnimation).animationName,
      duration: a.effect?.getTiming().duration,
    }))
  );
  expect(running).toEqual([{ name: 'ink-in', duration: 260 }]);
});

test('an equation inks in when the typesetter finally arrives', async ({ page }) => {
  await page.goto('/#/module/td', { waitUntil: 'domcontentloaded' });

  /**
   * The most visible arrival on the site: KaTeX is a 254 kB deferred chunk, so every formula spends
   * a moment as raw TeX and then becomes an equation between two frames. The class goes on at the
   * render rather than in the markup, because a placeholder that animated would be announcing the
   * wrong event.
   */
  // Scrolled to the first equation rather than to a pixel: the chapter contents moved every
  // offset in this chapter down when it landed at the head of one.
  await page.locator('figure.equation').first().scrollIntoViewIfNeeded();
  const math = page.locator('.math-block.ink-in').first();
  await math.waitFor({ timeout: 20000 });
  await expect(math).toBeVisible();
});

test('a figure’s readouts arrive as a short press run', async ({ page }) => {
  await page.goto('/#/module/td', { waitUntil: 'networkidle' });
  await page.getByRole('tab', { name: /interactive labs/i }).click();
  await page.getByText('Loading lab').first().waitFor({ state: 'hidden' }).catch(() => {});

  const delays = await page
    .locator('.figure-stat')
    .evaluateAll(nodes => nodes.slice(0, 4).map(n => getComputedStyle(n).animationDelay));

  // 55ms apart. Under about 40 the sequence reads as one event; over about 90 it reads as a queue.
  expect(delays).toEqual(['0s', '0.055s', '0.11s', '0.165s']);
});

test('nothing that arrives moves while it does', async ({ page }) => {
  /**
   * The whole rule, checked rather than described. A printed mark does not travel to its position —
   * it is already in its position and it darkens. If an arrival ever grows a translate or a scale,
   * this is where it is caught.
   */
  await page.goto('/#/module/td', { waitUntil: 'networkidle' });

  const properties = await page.evaluate(() => {
    const seen = new Set<string>();
    for (const element of document.querySelectorAll('*')) {
      for (const animation of element.getAnimations()) {
        const effect = animation.effect as KeyframeEffect | null;
        for (const frame of effect?.getKeyframes() ?? []) {
          for (const key of Object.keys(frame)) {
            // Keyframe bookkeeping, not properties being animated.
            if (['offset', 'computedOffset', 'easing', 'composite'].includes(key)) continue;
            seen.add(key);
          }
        }
      }
    }
    return [...seen];
  });

  expect(properties.sort()).toEqual(['opacity']);
});

test.describe('with reduced motion', () => {
  test('arrives instantly, and a stagger does not become a wait', async ({ page }) => {
    /**
     * `emulateMedia`, which is what the rest of the suite uses. `test.use({ reducedMotion })` in a
     * describe block did not reach the page under this config, and the first version of this test
     * could not tell: it read the delay of the first column and then its opacity, and the first
     * column has no delay whether the preference is honoured or not — so the fixture failing looked
     * exactly like the animation misbehaving. Hence the assertion below, before anything else.
     */
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/#/module/td', { waitUntil: 'networkidle' });

    expect(
      await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches),
      'the reduced-motion preference did not reach the page'
    ).toBe(true);

    await page.getByRole('tab', { name: /interactive labs/i }).click();
    await page.getByText('Loading lab').first().waitFor({ state: 'hidden' }).catch(() => {});

    /**
     * The delay has to be zeroed along with the duration. `ink-in` fills backwards, so during its
     * delay the element is held at opacity 0 — killing only the duration would leave a staggered
     * strip invisible for the length of its own stagger and then snap, which is worse than the
     * animation and delivered to the reader who asked for less of it.
     */
    const timings = await page
      .locator('.figure-stat')
      .evaluateAll(nodes =>
        nodes.slice(0, 4).map(n => {
          const style = getComputedStyle(n);
          return { delay: style.animationDelay, opacity: style.opacity };
        })
      );

    for (const timing of timings) {
      expect(timing.delay).toBe('0s');
      expect(timing.opacity).toBe('1');
    }

    await expect(page.locator('.chapter-plate')).toHaveCSS('opacity', '1');
  });
});

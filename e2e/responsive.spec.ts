import { expect, test } from '@playwright/test';
import { MODULE_IDS, openLabs } from './helpers';

/**
 * Horizontal overflow is the classic mobile regression: one fixed-width grid or canvas and the
 * whole page scrolls sideways. Only meaningful on the mobile project.
 */
test.describe('mobile layout', () => {
  test.skip(({ isMobile }) => !isMobile, 'mobile viewport only');

  test('the landing page does not scroll sideways', async ({ page }) => {
    await page.goto('/');
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth + 1);
  });

  for (const moduleId of MODULE_IDS) {
    test(`${moduleId} labs do not scroll sideways`, async ({ page }) => {
      await openLabs(page, moduleId);
      const { scrollWidth, clientWidth, widest } = await page.evaluate(() => {
        let worst = { tag: '', width: 0 };
        for (const el of document.querySelectorAll('canvas, table, .grid')) {
          const width = el.getBoundingClientRect().width;
          if (width > worst.width) {
            worst = { tag: `${el.tagName}.${el.className}`.slice(0, 60), width: Math.round(width) };
          }
        }
        return {
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
          widest: worst,
        };
      });

      expect(
        scrollWidth,
        `overflow on ${moduleId}; widest element ${widest.tag} at ${widest.width}px`
      ).toBeLessThanOrEqual(clientWidth + 1);
    });
  }

  test('manual labs are drivable by touch, not just arrow keys', async ({ page }) => {
    await openLabs(page, 'fa');

    const cartpole = page
      .locator('div.glass-card')
      .filter({ has: page.getByRole('heading', { name: /CartPole/ }) })
      .first();
    await cartpole.scrollIntoViewIfNeeded();
    await cartpole.getByRole('button', { name: 'Manual' }).click();

    const left = cartpole.getByRole('button', { name: 'Push cart left' });
    const right = cartpole.getByRole('button', { name: 'Push cart right' });
    await expect(left).toBeVisible();
    await expect(right).toBeVisible();

    // Press-and-hold semantics: pressed while down, released on up.
    await left.dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true });
    await expect(left).toHaveAttribute('aria-pressed', 'true');
    await left.dispatchEvent('pointerup', { pointerId: 1, isPrimary: true });
    await expect(left).toHaveAttribute('aria-pressed', 'false');
  });

  test('the MDP graph fits a narrow canvas and stays interactive', async ({ page }) => {
    await openLabs(page, 'mdps');
    const canvas = page.getByRole('img', { name: /MDP with/ });
    await canvas.scrollIntoViewIfNeeded();

    const box = (await canvas.boundingBox())!;
    // Node positions are normalised, so even a very narrow canvas keeps every node reachable.
    const NODE_RADIUS = 30;
    await page.mouse.click(
      box.x + NODE_RADIUS + 0.04 * (box.width - NODE_RADIUS * 2),
      box.y + NODE_RADIUS + 0.5 * (box.height - NODE_RADIUS * 2)
    );
    await expect(page.getByText(/Bellman Optimality Equation for S0/)).toBeVisible();
  });
});

test.describe('canvas sizing', () => {
  test.skip(({ isMobile }) => isMobile, 'desktop only');

  test('canvases redraw when the viewport changes', async ({ page }) => {
    await openLabs(page, 'bandits');
    const canvas = page.locator('canvas').first();
    await canvas.scrollIntoViewIfNeeded();

    // Give the chart some data so the redraw is visually distinguishable.
    const bandit = page
      .locator('div.glass-card')
      .filter({ has: page.getByRole('heading', { name: /Interactive Lab: Multi-Armed Bandits/ }) })
      .first();
    for (let i = 0; i < 5; i++) await bandit.getByRole('button', { name: /Step/ }).click();

    const before = (await canvas.screenshot()).byteLength;
    await page.setViewportSize({ width: 900, height: 900 });
    await expect.poll(async () => (await canvas.screenshot()).byteLength).not.toBe(before);
  });
});

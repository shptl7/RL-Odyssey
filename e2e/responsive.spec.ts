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
      .locator('figure.lab-figure')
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

/**
 * Figure 1 has three layouts, and which one is on screen is decided in JavaScript rather than by
 * `display: none` on both — so these resize a live page rather than reloading at each width. That
 * exercises the path that actually breaks: the grid's observer has to reattach when a reader widens
 * the window past 640, and an effect that ran once on a mount with no grid would never do it.
 */
test.describe('figure 1 across the breakpoints', () => {
  test.skip(({ isMobile }) => isMobile, 'drives its own viewport sizes');

  const GRID = 'div[role="grid"]';

  test('abandons the grid below 640px for a map and a set list', async ({ page }) => {
    await page.goto('/');

    for (const width of [320, 375, 500, 639]) {
      await page.setViewportSize({ width, height: 900 });

      await expect(page.locator(GRID), `grid still present at ${width}`).toHaveCount(0);
      await expect(page.locator('.gw-map'), `no map at ${width}`).toHaveCount(1);
      await expect(page.locator('.gw-list-item'), `list at ${width}`).toHaveCount(10);
      await expect(page.locator('#curriculum')).toContainText('fig. 1 — the course, as a map');

      // Forty tap targets on a phone is not a goal, and neither is a chart of walks nobody can take.
      await expect(page.locator('.gw-trail'), `trail at ${width}`).toHaveCount(0);
      await expect(page.locator('.gw-agent'), `agent at ${width}`).toHaveCount(0);
      await expect(page.locator('.gw-curve'), `reward curve at ${width}`).toHaveCount(0);
    }
  });

  test('keeps eight columns from 640px up, shorter and with fewer labels', async ({ page }) => {
    await page.goto('/');

    for (const width of [640, 768, 899] as const) {
      await page.setViewportSize({ width, height: 900 });
      await expect(page.locator(GRID), `no grid at ${width}`).toHaveCount(1);
      await expect(page.locator(`${GRID} [role="gridcell"]`)).toHaveCount(40);

      const tiles = await page.evaluate(() => {
        const all = [...document.querySelectorAll<HTMLElement>('.gw-tile')];
        const labelled = all.filter(tile => {
          const label = tile.querySelector('.t-tile-label');
          return label !== null && getComputedStyle(label).display !== 'none';
        });
        return {
          height: all[0].getBoundingClientRect().height,
          labelled: labelled.length,
          values: all.filter(tile => tile.querySelector('.t-tile-value')).length,
          // Every value on one baseline. `space-between` alone puts a lone child at the top, so the
          // unlabelled tiles used to float their number while the chapters kept theirs at the foot.
          baselines: new Set(
            all
              .map(tile => tile.querySelector('.t-tile-value')?.getBoundingClientRect().bottom)
              .filter((bottom): bottom is number => bottom !== undefined)
              .map(bottom => Math.round(bottom))
          ).size,
        };
      });

      expect(tiles.height, `tile height at ${width}`).toBeCloseTo(46, 0);
      expect(tiles.labelled, `labels at ${width}`).toBe(10); // the chapters, and nothing else
      expect(tiles.values, `values at ${width}`).toBe(36);
      expect(tiles.baselines, `value baselines at ${width}`).toBe(5); // one per row
    }
  });

  test('runs the full grid from 900px up', async ({ page }) => {
    await page.goto('/');

    for (const width of [900, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const tile = await page.locator('.gw-tile').first().boundingBox();
      expect(tile!.height, `tile height at ${width}`).toBeGreaterThanOrEqual(56);
      await expect(page.locator('.gw-trail')).toHaveCount(1);
      await expect(page.locator('.gw-curve')).toHaveCount(1);
    }
  });

  test('reaches every chapter by one anchor at every width', async ({ page }) => {
    await page.goto('/');

    for (const width of [320, 375, 639, 640, 768, 900, 1440, 2560]) {
      await page.setViewportSize({ width, height: 900 });
      for (const id of MODULE_IDS) {
        // Exactly one, not merely at least one: rendering both layouts and hiding one with CSS would
        // put every chapter in the document twice.
        await expect(
          page.locator(`a[href="#/module/${id}"]`),
          `${id} at ${width}px`
        ).toHaveCount(1);
      }
    }
  });

  test('never scrolls sideways from 320px to 2560px', async ({ page }) => {
    await page.goto('/');

    for (const width of [320, 360, 375, 414, 639, 640, 768, 899, 900, 1024, 1440, 1920, 2560]) {
      await page.setViewportSize({ width, height: 900 });
      const { scrollWidth, clientWidth } = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(scrollWidth, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(clientWidth + 1);
    }
  });

  test('re-measures the grid when a reader widens the window past the breakpoint', async ({ page }) => {
    // The agent and the trail live in the grid's pixel space, so a grid that mounted after a resize
    // has to be measured or both land at the origin.
    await page.setViewportSize({ width: 500, height: 900 });
    await page.goto('/');
    await expect(page.locator('.gw-agent')).toHaveCount(0);

    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(page.locator('.gw-agent')).toHaveCount(1);

    const agent = await page.locator('.gw-agent').boundingBox();
    const start = await page
      .locator('div[role="row"]')
      .last()
      .locator('[role="gridcell"]')
      .first()
      .boundingBox();

    expect(Math.abs(agent!.x + agent!.width / 2 - (start!.x + start!.width / 2))).toBeLessThan(4);
    expect(Math.abs(agent!.y + agent!.height / 2 - (start!.y + start!.height / 2))).toBeLessThan(4);
  });
});

test.describe('with reduced motion', () => {
  test.skip(({ isMobile }) => isMobile, 'covered once');

  test('transitions are instant and scrolling does not animate', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');

    const settled = await page.evaluate(() => ({
      scroll: getComputedStyle(document.documentElement).scrollBehavior,
      tile: getComputedStyle(document.querySelector('.gw-tile')!).transitionDuration,
    }));

    expect(settled.scroll).toBe('auto');
    // The reset in index.css collapses every transition rather than removing it, so a state change
    // still lands — it just does not travel.
    expect(parseFloat(settled.tile)).toBeLessThan(0.05);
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
      .locator('figure.lab-figure')
      .filter({ has: page.getByRole('heading', { name: /Interactive Lab: Multi-Armed Bandits/ }) })
      .first();
    for (let i = 0; i < 5; i++) await bandit.getByRole('button', { name: /Step/ }).click();

    const before = (await canvas.screenshot()).byteLength;
    await page.setViewportSize({ width: 900, height: 900 });
    await expect.poll(async () => (await canvas.screenshot()).byteLength).not.toBe(before);
  });
});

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
        /**
         * Exactly one, not merely at least one: rendering both layouts and hiding one with CSS
         * would put every chapter on the map twice.
         *
         * Scoped to the curriculum section rather than to the href. Since the index landed at the
         * back of the issue there are two kinds of link to a chapter on this page, which is what a
         * contents page and an index have always been — but this test is about the map, and an
         * unscoped count would now be counting the index.
         *
         * The section and not the tile class: below 640px the map is a list rather than a grid and
         * those anchors are not tiles, which is the whole thing this test exists to check.
         */
        await expect(
          page.locator(`#curriculum a[href="#/module/${id}"]`),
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

/**
 * The brief names six widths. These walk all six in one page rather than reloading at each, which
 * is also the harder case: the layout has to survive being resized, not merely being born correct.
 */
test.describe('at every width the brief names', () => {
  test.skip(({ isMobile }) => isMobile, 'drives its own viewport sizes');

  const WIDTHS = [320, 375, 768, 1024, 1440, 2560];

  test('never scrolls sideways', async ({ page }) => {
    await page.goto('/');

    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      const { scrollWidth, clientWidth } = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(scrollWidth, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(clientWidth + 1);
    }
  });

  test('keeps the hero leading on the baseline unit at each band', async ({ page }) => {
    await page.goto('/');

    // 64 above 900, 52 between, 40 below 640 — all whole multiples of four, so the hero never
    // pushes what follows it off the grid.
    for (const [width, leading] of [
      [320, '40px'],
      [375, '40px'],
      [768, '52px'],
      [1024, '64px'],
      [1440, '64px'],
      [2560, '64px'],
    ] as const) {
      await page.setViewportSize({ width, height: 900 });
      const hero = await page.evaluate(
        () => getComputedStyle(document.querySelector('.t-hero')!).lineHeight
      );
      expect(hero, `hero leading at ${width}px`).toBe(leading);
    }
  });

  test('screens only where there is room, and trims only where there is a margin', async ({ page }) => {
    await page.goto('/');

    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });

      const state = await page.evaluate(() => {
        const dense = document.querySelector('.gw-tile[data-step="4"]');
        return {
          screened: dense ? getComputedStyle(dense).backgroundImage !== 'none' : false,
          hasGrid: !!document.querySelector('div[role="grid"]'),
        };
      });

      const wide = width >= 900;
      expect(state.screened, `screen at ${width}px`).toBe(wide);
      // Below 900 the crop marks and the target go together; above it they arrive together.
      await expect(page.locator('.crop-mark').first(), `crop marks at ${width}px`).toBeVisible({
        visible: wide,
      });
      await expect(page.locator('.registration-target'), `target at ${width}px`).toBeVisible({
        visible: wide,
      });
    }
  });
});

/**
 * The accessibility floor asks for 44px targets. What matters is not the size of the box but whether
 * a finger landing near a control activates it, so this hit-tests: from each control's centre, step
 * out to a 44x44 footprint and ask the document what is there.
 *
 * Several controls are deliberately smaller than 44px — a mono nav link is 16px tall by design — and
 * carry an expanded hit area instead. Measuring boxes would have called those failures and measuring
 * nothing would have called them fine.
 */
test.describe('touch targets', () => {
  test.skip(({ isMobile }) => isMobile, 'runs once, at a phone width');

  for (const [name, url] of [
    ['landing page', '/'],
    ['module dialog', '/#/module/dp'],
  ] as const) {
    test(`every control on the ${name} can be hit at 44px`, async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 900 });
      await page.goto(url);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(200);

      const failures = await page.evaluate(() => {
        const out: string[] = [];
        const controls = [
          ...document.querySelectorAll('a, button, [role="checkbox"], input'),
        ].filter(el => {
          const style = getComputedStyle(el);
          // sr-only controls are full size once focused; they are not the problem.
          if (style.position === 'absolute' && style.clip !== 'auto') return false;
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= window.innerHeight;
        });

        for (const el of controls) {
          const r = el.getBoundingClientRect();
          const cx = r.left + r.width / 2;
          const cy = r.top + r.height / 2;

          // Occluded by something above it — the page under an open dialog — so not a target here.
          const centre = document.elementFromPoint(cx, cy);
          if (!centre || (centre !== el && !el.contains(centre))) continue;

          const half = 21;
          const missed = [
            [cx, cy - half],
            [cx, cy + half],
            [cx - half, cy],
            [cx + half, cy],
          ].filter(([x, y]) => {
            const hit = document.elementFromPoint(x, y);
            return !hit || (hit !== el && !el.contains(hit) && !hit.contains(el));
          }).length;

          if (missed > 0) {
            const label = (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30);
            out.push(`${Math.round(r.width)}x${Math.round(r.height)} "${label}" misses ${missed}/4`);
          }
        }
        return out;
      });

      expect(failures, 'controls whose hit area is under 44px').toEqual([]);
    });
  }

  test('an expanded hit area never steals a tap from its neighbour', async ({ page }) => {
    /**
     * The reason the completion mark in the progress list is a real 44px button rather than a 14px
     * one with an overlay: its neighbour sits 8px away, and an invisible expander would have covered
     * the chapter title. Tapping the title must still open the chapter.
     */
    await page.setViewportSize({ width: 375, height: 900 });
    await page.goto('/');
    await page.locator('#progress').scrollIntoViewIfNeeded();

    const title = page.locator('#progress button', { hasText: 'Multi-Armed Bandits' }).first();
    const box = (await title.boundingBox())!;

    /**
     * The left edge of the title, which is where an overlay from the mark would reach.
     *
     * `click({ position })` rather than `mouse.click` at the same coordinates: it hit-tests the
     * point and retries until the element under it is the one being clicked, which is the assertion
     * this test is making anyway. The raw version had a race — this section is `content-visibility:
     * auto`, and a subtree that has just scrolled into view needs a frame before it is rendered, so
     * a click issued in the same frame as the scroll landed on the section instead of the button.
     */
    await title.click({ position: { x: 4, y: box.height / 2 } });
    await expect(page.getByRole('dialog')).toBeVisible();

    // And the mark itself still toggles rather than opening anything.
    await page.keyboard.press('Escape');
    await page.locator('#progress [role="checkbox"]').first().click();
    await expect(page.locator('#progress [role="checkbox"]').first()).toHaveAttribute(
      'aria-checked',
      'true'
    );
  });
});

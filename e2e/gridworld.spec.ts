import { expect, test } from '@playwright/test';
import { MODULE_IDS, resolveToken } from './helpers';

/**
 * Figure 1 — the gridworld.
 *
 * Desktop only, and it stays that way: below 640px the design abandons the grid for a list, so these
 * assertions are about the 8x5 map specifically. The claims that must hold at every width — every
 * chapter one anchor away, focus ring visible — live in accessibility.spec.ts, which both projects
 * run.
 *
 * Nothing here is scripted through the component's internals. The heat is read back off the rendered
 * tiles and compared against the tokens the stylesheet declares, so a value function that quietly
 * stopped being a value function would show up as the wrong tint rather than as a passing test.
 */

const GRID = 'div[role="grid"]';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.locator(GRID).scrollIntoViewIfNeeded();
});

test('renders the state space as a grid of the declared shape', async ({ page }) => {
  const grid = page.locator(GRID);
  await expect(grid).toHaveAttribute('aria-label', 'Course chapters arranged as a state space');
  await expect(grid).toHaveAttribute('aria-rowcount', '5');
  await expect(grid).toHaveAttribute('aria-colcount', '8');
  await expect(grid.locator('[role="row"]')).toHaveCount(5);

  // Forty tiles, four of them walls. The walls are in the markup and out of the accessibility tree,
  // so a reader sees 36 cells — aria-colindex is what keeps their geometry honest across the gaps.
  await expect(page.locator(`${GRID} [role="gridcell"]`)).toHaveCount(40);
  await expect(page.locator(`${GRID} [role="gridcell"][aria-hidden="true"]`)).toHaveCount(4);

  const columns = await page.evaluate(() =>
    [...document.querySelectorAll('div[role="row"]')].map(row =>
      [...row.querySelectorAll('[role="gridcell"]')].map(cell => cell.getAttribute('aria-colindex'))
    )
  );
  for (const row of columns) {
    expect(row).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
  }
});

test('puts every chapter on its own tile, as an anchor named for the chapter', async ({ page }) => {
  const tiles = page.locator(`${GRID} a[href^="#/module/"]`);
  await expect(tiles).toHaveCount(MODULE_IDS.length);

  // The name a screen reader hears. The value number is not in it on purpose.
  await expect(page.locator(`${GRID} a[href="#/module/bandits"]`)).toHaveAttribute(
    'aria-label',
    'Chapter 01, Multi-Armed Bandits, 2 labs'
  );
  await expect(page.locator(`${GRID} a[href="#/module/mc"]`)).toHaveAttribute(
    'aria-label',
    'Chapter 04, Monte Carlo Methods, 1 lab'
  );
  await expect(page.locator(`${GRID} a[href="#/module/pg"]`)).toHaveAttribute(
    'aria-label',
    'Chapter 10, Policy Gradient Methods, 5 labs'
  );
});

test('prints a discounted value on every walkable tile, never a raw float', async ({ page }) => {
  const printed = await page.evaluate(() =>
    [...document.querySelectorAll('div[role="grid"] .t-tile-value')].map(
      span => span.textContent ?? ''
    )
  );

  expect(printed).toHaveLength(36);
  for (const value of printed) {
    expect(value, 'a tile value is not two decimal places').toMatch(/^\d\.\d{2}$/);
  }

  // gamma^0 at the source, gamma^11 at the far corner — the map is rooted at the goal in this phase.
  expect(printed).toContain('1.00');
  expect(printed).toContain('0.17');
});

test('keeps the value numbers out of the accessible name', async ({ page }) => {
  // Announcing forty floats on the way to a chapter is hostile, so every value carries aria-hidden
  // and the tile's own label says what a listener needs.
  const values = page.locator(`${GRID} .t-tile-value`);
  await expect(values).toHaveCount(36);

  const exposed = await page.evaluate(() =>
    [...document.querySelectorAll('div[role="grid"] .t-tile-value')]
      .filter(span => span.getAttribute('aria-hidden') !== 'true')
      .map(span => span.textContent ?? '')
  );

  expect(exposed, 'tile values announced to a screen reader').toEqual([]);
});

test('tints each tile by its heat step, in discrete steps of the ramp', async ({ page }) => {
  const backgrounds = await page.evaluate(() => {
    const read = (selector: string) => {
      const el = document.querySelector(selector);
      return el ? getComputedStyle(el).backgroundColor : null;
    };
    // The heated tiles: walls take the wall stock, not a step of the ramp.
    const tiles = [...document.querySelectorAll('div[role="grid"] .gw-tile')].filter(
      tile => !tile.classList.contains('gw-tile--wall')
    );
    return {
      // Top-right corner: the goal, which is this phase's source, so V = 1.
      goal: read('div[role="row"]:first-child [role="gridcell"]:last-child'),
      chapterFour: read('a[href="#/module/mc"]'),
      chapterOne: read('a[href="#/module/bandits"]'),
      count: tiles.length,
      distinct: new Set(tiles.map(tile => getComputedStyle(tile).backgroundColor)).size,
    };
  });

  const heat = await Promise.all(
    [0, 1, 2, 3, 4].map(step => resolveToken(page, `--heat-${step}`))
  );

  // Read straight off the value field: the goal is 1.00 (step 4), chapter 04 at 0.61 is step 3,
  // chapter 01 at 0.23 is step 1.
  expect(backgrounds.goal).toBe(heat[4]);
  expect(backgrounds.chapterFour).toBe(heat[3]);
  expect(backgrounds.chapterOne).toBe(heat[1]);

  // Discrete, not interpolated. Every tint on the map is one of the five declared steps, and the
  // map uses several of them — a single tint would mean the value function had collapsed, and a
  // count above five would mean somebody had interpolated the ramp.
  expect(backgrounds.count).toBe(36);
  expect(backgrounds.distinct).toBeGreaterThan(2);
  expect(backgrounds.distinct).toBeLessThanOrEqual(heat.length);
});

test('walls are scenery: hidden, unfocusable, and never a link', async ({ page }) => {
  const walls = page.locator(`${GRID} [aria-hidden="true"].gw-tile`);
  await expect(walls).toHaveCount(4);

  const focusable = await page.evaluate(
    () =>
      document.querySelectorAll('div[role="grid"] [aria-hidden="true"] a, div[role="grid"] [aria-hidden="true"][tabindex]')
        .length
  );
  expect(focusable, 'a wall is reachable').toBe(0);
});

test('draws no shadow and no gradient anywhere on the map', async ({ page }) => {
  const offences = await page.evaluate(() => {
    const bad: string[] = [];
    for (const el of document.querySelectorAll('div[role="grid"], div[role="grid"] *')) {
      const style = getComputedStyle(el);
      // The inset rings are the one box-shadow the design permits, and they carry no blur — which
      // is what lets "shadows: none" still hold. Chrome reports them as
      // "rgba(...) 0px 0px 0px 1px inset": offset-x, offset-y, blur, spread. Anything with a
      // non-zero blur, or anything not inset, is a shadow in the sense the spec bans.
      if (style.boxShadow !== 'none' && !/ 0px 0px 0px \d/.test(style.boxShadow)) {
        bad.push(`blurred or offset shadow: ${style.boxShadow}`);
      }
      if (style.boxShadow !== 'none' && !/inset/.test(style.boxShadow)) {
        bad.push(`outer shadow: ${style.boxShadow}`);
      }
      if (/gradient/.test(style.backgroundImage)) bad.push(`gradient: ${style.backgroundImage}`);
      if (style.backdropFilter && style.backdropFilter !== 'none') {
        bad.push(`backdrop-filter: ${style.backdropFilter}`);
      }
    }
    return [...new Set(bad)];
  });

  expect(offences).toEqual([]);
});

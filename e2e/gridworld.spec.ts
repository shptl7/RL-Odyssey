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

/** The live status line in Figure 1's caption row, which names the tile the heat is rooted at. */
const status = (page: import('@playwright/test').Page) =>
  page.locator('#curriculum figcaption span').nth(1);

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
      goal: read('div[role="row"] [role="gridcell"]:last-child'),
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

test('re-roots the value function on whatever the pointer is over', async ({ page }) => {
  const rooted = status(page);
  await expect(rooted).toHaveText('value estimated from the frontier');

  await page.locator('a[href="#/module/planning"]').hover();
  await expect(rooted).toHaveText('value estimated from planning');

  // The tile the reader is pointing at is by definition zero steps from itself.
  await expect(page.locator('a[href="#/module/planning"] .t-tile-value')).toHaveText('1.00');
  const heat4 = await resolveToken(page, '--heat-4');
  await expect(page.locator('a[href="#/module/planning"]')).toHaveCSS('background-color', heat4);

  // Off the map, and it falls back to the goal.
  await page.mouse.move(5, 5);
  await expect(rooted).toHaveText('value estimated from the frontier');
  await expect(page.locator('a[href="#/module/planning"] .t-tile-value')).toHaveText('0.38');
});

test('names unlabelled tiles by their coordinates', async ({ page }) => {
  const rooted = status(page);

  await page.locator('div[role="row"]').nth(1).locator('[role="gridcell"]').nth(3).hover();
  await expect(rooted).toHaveText('value estimated from (3, 1)');
});

test('puts one tile in the tab order and moves it with the arrow keys', async ({ page }) => {
  // A roving tabindex: forty tab stops in the middle of a page is an obstacle, not navigation.
  await expect(page.locator(`${GRID} [tabindex="0"]`)).toHaveCount(1);

  const focusedTile = () =>
    page.evaluate(() => {
      const active = document.activeElement as HTMLElement | null;
      const label = active?.getAttribute('aria-label');
      return label ?? active?.textContent?.trim() ?? null;
    });

  await page.locator(`${GRID} [tabindex="0"]`).focus();
  expect(await focusedTile()).toContain('start');

  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  expect(await focusedTile()).toBe('Chapter 01, Multi-Armed Bandits, 2 labs');

  // Still exactly one tab stop, and it followed focus.
  await expect(page.locator(`${GRID} [tabindex="0"]`)).toHaveCount(1);

  // End jumps to the goal, which carries no label — so what is focused is the tile now reading
  // 1.00, because focusing it made it the source.
  await page.keyboard.press('End');
  expect(await focusedTile()).toBe('1.00');

  await page.keyboard.press('Home');
  expect(await focusedTile()).toContain('start');
});

test('arrow keys step over walls rather than stopping at them', async ({ page }) => {
  // Row 2 has a wall at column 2, between chapters 07 and 06. Arrowing right from 07 must land on
  // 06: a key that sometimes does nothing reads as a broken control.
  await page.locator('a[href="#/module/fa"]').focus();
  await page.keyboard.press('ArrowRight');

  const label = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
  expect(label).toBe('Chapter 06, Planning & Learning, 2 labs');
});

test('keyboard focus re-roots the heat exactly as hover does', async ({ page }) => {
  await page.locator('a[href="#/module/td"]').focus();
  await expect(status(page)).toHaveText('value estimated from td');
  await expect(page.locator('a[href="#/module/td"] .t-tile-value')).toHaveText('1.00');
});

test('selects a chapter instead of opening it, and Enter agrees with the click', async ({ page }) => {
  /**
   * The tiles are real anchors, and a plain click deliberately does not follow them: the spec puts a
   * detail panel below the grid that updates on selection, which nothing would ever reach if a click
   * opened the dialog. What matters is that the keyboard and the pointer do the same thing.
   */
  await page.locator('a[href="#/module/dp"]').click();
  await expect(page.getByRole('dialog')).toBeHidden();
  expect(page.url()).not.toContain('#/module/');
  await expect(page.locator('[aria-selected="true"] a')).toHaveAttribute(
    'aria-label',
    'Chapter 03, Dynamic Programming, 2 labs'
  );

  await page.locator('a[href="#/module/traces"]').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.locator('[aria-selected="true"]')).toHaveCount(1);
  await expect(page.locator('[aria-selected="true"] a')).toHaveAttribute(
    'aria-label',
    'Chapter 09, Eligibility Traces, 2 labs'
  );
});

test('walks the agent one tile at a time rather than teleporting it', async ({ page }) => {
  /**
   * Recorded in-page with a MutationObserver rather than sampled from outside. An external poll
   * measures how fast the test can ask, not how fast the page moved — the repo has been bitten by
   * exactly that before, in a lab test that only passed because a backdrop-filter made the page slow.
   */
  await page.evaluate(() => {
    const stamps: number[] = [];
    (window as unknown as { __steps: number[] }).__steps = stamps;
    const observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === 'attributes' && record.attributeName === 'points') {
          stamps.push(performance.now());
        }
      }
    });
    observer.observe(document.querySelector('.gw-grid')!, {
      subtree: true,
      attributes: true,
      attributeFilter: ['points'],
    });
  });

  await page.locator('a[href="#/module/pg"]').click();
  await page.waitForFunction(
    () => (window as unknown as { __steps: number[] }).__steps.length >= 8,
    null,
    { timeout: 15_000 }
  );
  await page.waitForTimeout(400);

  const stamps = await page.evaluate(() => (window as unknown as { __steps: number[] }).__steps);
  const elapsed = stamps[stamps.length - 1] - stamps[0];

  // Nine steps from the corner at 170ms each. Generous bounds: this asserts the walk is paced, not
  // that the browser hit a frame budget.
  expect(stamps.length).toBeGreaterThanOrEqual(8);
  expect(elapsed).toBeGreaterThan(170 * (stamps.length - 1) * 0.6);

  const agent = await page.locator('.gw-agent').boundingBox();
  const target = await page.locator('a[href="#/module/pg"]').boundingBox();
  expect(Math.abs(agent!.x + agent!.width / 2 - (target!.x + target!.width / 2))).toBeLessThan(4);
  expect(Math.abs(agent!.y + agent!.height / 2 - (target!.y + target!.height / 2))).toBeLessThan(4);
});

test('leaves one overprinted segment per walk, and never fades them', async ({ page }) => {
  const trail = page.locator('.gw-trail');
  await expect(trail).toHaveCSS('mix-blend-mode', 'multiply');
  await expect(trail).toHaveAttribute('aria-hidden', 'true');
  await expect(page.locator('.gw-trail polyline')).toHaveCount(0);

  for (const id of ['bandits', 'td', 'triad']) {
    await page.locator(`a[href="#/module/${id}"]`).click();
    // Longer than the longest walk on this grid: eleven steps at 170ms.
    await page.waitForTimeout(2200);
  }

  // One per walk, not one for the session: they composite against each other inside the overlay, so
  // an edge taken twice is visibly darker than one taken once. A single polyline cannot do that.
  await expect(page.locator('.gw-trail polyline')).toHaveCount(3);

  const opacity = await page.evaluate(
    () => getComputedStyle(document.querySelector('.gw-trail polyline')!).strokeOpacity
  );
  expect(Number(opacity)).toBeCloseTo(0.45, 2);

  // Walking home does not draw a line home: the reset teleports, so the next walk starts a segment.
  const before = await page.locator('.gw-trail polyline').count();
  await page.getByRole('button', { name: 'walk from the start' }).click();
  await page.waitForTimeout(300);
  expect(await page.locator('.gw-trail polyline').count()).toBe(before);
});

test('hides the trail where a second ink pass has no meaning', async ({ page }) => {
  // A forced-colours palette has no notion of a second ink pass: the trail would come through as a
  // flat system colour laid over the tiles, hiding what it is meant to annotate.
  await page.emulateMedia({ forcedColors: 'active' });
  await expect(page.locator('.gw-trail')).toBeHidden();

  // Below 640px it is not hidden but absent, because the grid it annotates is.
  await page.emulateMedia({ forcedColors: 'none' });
  await page.setViewportSize({ width: 500, height: 900 });
  await expect(page.locator('.gw-trail')).toHaveCount(0);
  await expect(page.locator(GRID)).toHaveCount(0);
});

test('teleports the agent and draws the whole route when motion is reduced', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });

  const started = Date.now();
  await page.locator('a[href="#/module/pg"]').click();
  await expect(page.locator('.gw-trail polyline')).toHaveCount(1);

  // The entire route lands in one update. Nine stepped tiles would take a second and a half.
  const points = await page.evaluate(
    () => document.querySelector('.gw-trail polyline')!.getAttribute('points')!.split(' ').length
  );
  expect(points).toBeGreaterThan(5);
  expect(Date.now() - started).toBeLessThan(900);
});

test('the legend shows the ramp as five discrete steps with their thresholds', async ({ page }) => {
  const swatches = page.locator('#curriculum ul li');
  await expect(swatches).toHaveCount(5);
  await expect(swatches).toHaveText(['0.00', '0.15', '0.33', '0.55', '0.80']);

  const heat = await Promise.all([0, 1, 2, 3, 4].map(step => resolveToken(page, `--heat-${step}`)));
  for (let step = 0; step < 5; step++) {
    await expect(swatches.nth(step).locator('span').first()).toHaveCSS(
      'background-color',
      heat[step]
    );
  }

  // The parameters that make the map mean what it says.
  await expect(page.locator('#curriculum')).toContainText('γ = 0.85 · 8 × 5 tiles · 4 walls');
});

test('the detail panel gives direction before a chapter is picked, then the chapter', async ({ page }) => {
  const panel = page.locator('[aria-live="polite"]');
  await expect(panel).toContainText('no chapter selected');
  await expect(panel).toContainText('Click a chapter to send the agent walking');

  await page.locator('a[href="#/module/fa"]').click();
  await expect(panel).toContainText('chapter 07 · tile (1, 2) · 4 labs');
  await expect(panel.getByRole('heading', { name: 'Function Approximation' })).toBeVisible();
  await expect(panel).toContainText('the value function takes features as input');
});

test('the panel is the door: open chapter routes to the dialog', async ({ page }) => {
  await page.locator('a[href="#/module/mc"]').click();
  await page.getByRole('button', { name: 'open chapter' }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Monte Carlo Methods' })).toBeVisible();
  expect(page.url()).toContain('#/module/mc');

  await page.goBack();
  await expect(dialog).toBeHidden();
});

test('figure 2 starts empty and says what would fill it', async ({ page }) => {
  const figure = page.locator('#curriculum figure').nth(1);
  await expect(figure).toContainText('fig. 2 — mean return per episode, first run');
  await expect(figure).toContainText('no episodes yet');
  await expect(figure).toContainText('click a chapter to send the agent, and its return lands here');

  // The axes are drawn from the first paint, so the figure reserves its height and nothing shifts
  // when the first episode lands.
  await expect(figure.locator('.gw-curve-axis')).toHaveCount(1);
  await expect(figure.locator('polyline')).toHaveCount(0);
});

test('figure 2 plots the return the map already showed for that walk', async ({ page }) => {
  /**
   * The loop Ruling 6 asks for, asserted end to end. Rooting the value function at the start tile
   * makes the map print 0.72 on chapter 01 — gamma squared, two steps away. Walking there collects
   * exactly that return, and it is the number the curve reports.
   */
  await page.locator('div[role="row"]').last().locator('[role="gridcell"]').first().hover();
  await expect(page.locator('a[href="#/module/bandits"] .t-tile-value')).toHaveText('0.72');

  await page.locator('a[href="#/module/bandits"]').click();
  await expect(page.locator('#curriculum figure').nth(1)).toContainText('1 episode');
  await expect(page.locator('.gw-curve')).toHaveAttribute(
    'aria-label',
    /most recently 0\.72\./
  );
});

test('figure 2 holds the mean back until it is one', async ({ page }) => {
  // With one bucket per episode the "smoothed" series is the raw series drawn thicker on top of
  // itself, which hides the noise it exists to summarise.
  for (const id of ['bandits', 'mdps', 'dp']) {
    await page.locator(`a[href="#/module/${id}"]`).click();
    await page.waitForTimeout(2200);
  }
  await expect(page.locator('.gw-curve-raw')).toHaveCount(1);
  await expect(page.locator('.gw-curve-mean')).toHaveCount(0);
  await expect(page.locator('.gw-curve-head')).toHaveCount(1);

  for (const id of ['mc', 'td', 'planning']) {
    await page.locator(`a[href="#/module/${id}"]`).click();
    await page.waitForTimeout(2200);
  }
  await expect(page.locator('.gw-curve-mean')).toHaveCount(1);
  await expect(page.locator('.gw-curve-raw')).toHaveCount(1);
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

test('lands the grid on the baseline unit', async ({ page }) => {
  // Five 56px tiles on a 4px gutter is 296px, a whole multiple of 4 — so the figure drops into the
  // page without pushing everything after it off the rhythm. Asserted because it is the kind of
  // number that survives a redesign only if something is watching it.
  const grid = await page.locator(GRID).boundingBox();
  expect(Math.round(grid!.height)).toBe(296);

  const geometry = await page.evaluate(() => {
    const style = getComputedStyle(document.querySelector('.gw-grid')!);
    const tile = getComputedStyle(document.querySelector('.gw-tile')!);
    return { gap: style.gap, padding: tile.padding, overflow: tile.overflow };
  });

  expect(geometry.gap).toBe('4px');
  // A pixel less at the foot: mono digits have no descenders, so an equal box sits visually low.
  expect(geometry.padding).toBe('6px 6px 5px');
  // Never hidden — it would clip the trail's round caps on the outer tiles, which is exactly where
  // a walk to a corner chapter ends.
  expect(geometry.overflow).toBe('visible');
});

test('re-tints faster than it releases', async ({ page }) => {
  // 180ms in, 240ms out. The map re-tints on every tile the pointer crosses, and a symmetric
  // duration makes forty tiles feel twitchy; the slower release is what reads as considered.
  const atRest = await page.evaluate(
    () => getComputedStyle(document.querySelector('.gw-tile')!).transitionDuration
  );
  expect(atRest).toBe('0.24s, 0.24s');

  await page.locator('a[href="#/module/planning"]').hover();
  const onHover = await page.evaluate(
    () => getComputedStyle(document.querySelector('.gw-tile')!).transitionDuration
  );
  // One value, applied to both transitioned properties — which is what a single duration in a
  // two-property transition list computes to.
  expect(onHover).toBe('0.18s');
});

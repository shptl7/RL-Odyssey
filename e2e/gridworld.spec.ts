import { expect, test } from '@playwright/test';
import { MODULE_IDS, resolveToken } from './helpers';
import { CHAPTER_TILES } from '../src/data/grid';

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
  await expect(page.locator(`${GRID} a.gw-tile[href="#/module/bandits"]`)).toHaveAttribute(
    'aria-label',
    'Chapter 01, Multi-Armed Bandits, 2 labs'
  );
  await expect(page.locator(`${GRID} a.gw-tile[href="#/module/mc"]`)).toHaveAttribute(
    'aria-label',
    'Chapter 04, Monte Carlo Methods, 1 lab'
  );
  await expect(page.locator(`${GRID} a.gw-tile[href="#/module/pg"]`)).toHaveAttribute(
    'aria-label',
    'Chapter 10, Policy Gradient Methods, 5 labs'
  );
});

test('states the reading order on the map, not only in the accessible name', async ({ page }) => {
  /**
   * The value on a tile says how far it is from the goal, which is a different question from what to
   * read next — nothing on the grid answered the second one, though the phone's list had carried
   * `chapter 01` since it was built. The number is derived from `CHAPTER_TILES`, so reordering the
   * syllabus reorders the map rather than making this test a liar.
   */
  for (const [index, chapter] of CHAPTER_TILES.entries()) {
    const number = String(index + 1).padStart(2, '0');
    const label = page.locator(`${GRID} a.gw-tile[href="#/module/${chapter.id}"] .t-tile-label`);

    await expect(label, chapter.id).toHaveText(`${number} ${chapter.id}`);
    await expect(label.locator('.gw-tile-number'), chapter.id).toHaveText(number);
  }

  // Ordinals line up down a column rather than shuffling, which is what tabular figures are for.
  const variant = await page
    .locator('.gw-tile-number')
    .first()
    .evaluate(el => getComputedStyle(el).fontVariantNumeric);
  expect(variant).toContain('tabular-nums');
});

test('the numbered label fits its tile at every width the grid survives', async ({ page }) => {
  // 06 planning is the longest, and it is three characters longer than it used to be. At 660px a
  // tile is 73px wide; wrapping it to a second line took the whole grid off its 246px height.
  for (const width of [900, 820, 700, 660, 640]) {
    await page.setViewportSize({ width, height: 940 });
    await page.waitForTimeout(150);

    const overflow = await page.evaluate(() =>
      [...document.querySelectorAll('.gw-tile--chapter .t-tile-label')]
        .filter(l => l.scrollWidth > l.clientWidth + 1 || l.getBoundingClientRect().height > 20)
        .map(l => l.textContent?.trim())
    );

    expect(overflow, `labels clipped or wrapped at ${width}px`).toEqual([]);
  }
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
      chapterFour: read('a.gw-tile[href="#/module/mc"]'),
      chapterOne: read('a.gw-tile[href="#/module/bandits"]'),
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

  await page.locator('a.gw-tile[href="#/module/planning"]').hover();
  await expect(rooted).toHaveText('value estimated from planning');

  // The tile the reader is pointing at is by definition zero steps from itself.
  await expect(page.locator('a.gw-tile[href="#/module/planning"] .t-tile-value')).toHaveText('1.00');
  const heat4 = await resolveToken(page, '--heat-4');
  await expect(page.locator('a.gw-tile[href="#/module/planning"]')).toHaveCSS('background-color', heat4);

  // Off the map, and it falls back to the goal.
  await page.mouse.move(5, 5);
  await expect(rooted).toHaveText('value estimated from the frontier');
  await expect(page.locator('a.gw-tile[href="#/module/planning"] .t-tile-value')).toHaveText('0.38');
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
  await page.locator('a.gw-tile[href="#/module/fa"]').focus();
  await page.keyboard.press('ArrowRight');

  const label = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
  // Three since chapter 8.4 landed. The tile announces what the registry holds, so this literal
  // moves when a lab is added — which is the point of it being stated rather than derived here.
  expect(label).toBe('Chapter 06, Planning & Learning, 6 labs');
});

test('keyboard focus re-roots the heat exactly as hover does', async ({ page }) => {
  await page.locator('a.gw-tile[href="#/module/td"]').focus();
  await expect(status(page)).toHaveText('value estimated from td');
  await expect(page.locator('a.gw-tile[href="#/module/td"] .t-tile-value')).toHaveText('1.00');
});

test('selects a chapter instead of opening it, and Enter agrees with the click', async ({ page }) => {
  /**
   * The tiles are real anchors, and a plain click deliberately does not follow them: the spec puts a
   * detail panel below the grid that updates on selection, which nothing would ever reach if a click
   * opened the dialog. What matters is that the keyboard and the pointer do the same thing.
   */
  await page.locator('a.gw-tile[href="#/module/dp"]').click();
  await expect(page.getByRole('dialog')).toBeHidden();
  expect(page.url()).not.toContain('#/module/');
  await expect(page.locator('[aria-selected="true"] a')).toHaveAttribute(
    'aria-label',
    'Chapter 03, Dynamic Programming, 2 labs'
  );

  await page.locator('a.gw-tile[href="#/module/traces"]').focus();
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
        // The ink pass only: each step mutates both plates, and counting both would halve the
        // apparent cadence.
        const target = record.target as Element;
        if (
          record.type === 'attributes' &&
          record.attributeName === 'points' &&
          target.classList.contains('gw-trail-ink')
        ) {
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

  await page.locator('a.gw-tile[href="#/module/pg"]').click();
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
  const target = await page.locator('a.gw-tile[href="#/module/pg"]').boundingBox();
  expect(Math.abs(agent!.x + agent!.width / 2 - (target!.x + target!.width / 2))).toBeLessThan(4);
  expect(Math.abs(agent!.y + agent!.height / 2 - (target!.y + target!.height / 2))).toBeLessThan(4);
});

test('leaves one overprinted pair per walk, and never fades them', async ({ page }) => {
  const trail = page.locator('.gw-trail');
  await expect(trail).toHaveCSS('mix-blend-mode', 'multiply');
  await expect(trail).toHaveAttribute('aria-hidden', 'true');
  await expect(page.locator('.gw-trail polyline')).toHaveCount(0);

  for (const id of ['bandits', 'td', 'triad']) {
    await page.locator(`a.gw-tile[href="#/module/${id}"]`).click();
    // Longer than the longest walk on this grid: eleven steps at 170ms.
    await page.waitForTimeout(2200);
  }

  // One pair per walk, not one polyline for the session: the pairs composite against each other
  // inside the overlay, so an edge taken twice is visibly darker than one taken once. A single
  // polyline cannot do that — a shape does not blend with itself.
  await expect(page.locator('.gw-trail .gw-trail-ink')).toHaveCount(3);
  await expect(page.locator('.gw-trail .gw-trail-offset')).toHaveCount(3);

  const ink = await page.evaluate(() => {
    const style = getComputedStyle(document.querySelector('.gw-trail .gw-trail-ink')!);
    return {
      opacity: Number(style.strokeOpacity),
      width: style.strokeWidth,
      // Mitred corners on a 6px stroke spike visibly at every direction change, and the agent turns
      // a lot — worth checking rather than assuming.
      join: style.strokeLinejoin,
      cap: style.strokeLinecap,
    };
  });

  expect(ink.opacity).toBeCloseTo(0.4, 2);
  expect(ink.width).toBe('6px');
  expect(ink.join).toBe('round');
  expect(ink.cap).toBe('round');

  // Walking home does not draw a line home: the reset teleports, so the next walk starts a segment.
  const before = await page.locator('.gw-trail .gw-trail-ink').count();
  await page.getByRole('button', { name: 'walk from the start' }).click();
  await page.waitForTimeout(300);
  expect(await page.locator('.gw-trail .gw-trail-ink').count()).toBe(before);
});

test('lands the second plate exactly one pixel off register', async ({ page }) => {
  // One pixel, and only one. At two it reads as a mistake rather than as a press, and nothing else
  // in the design is misregistered at all.
  await page.locator('a.gw-tile[href="#/module/pg"]').click();
  await page.waitForTimeout(2400);

  const offsets = await page.evaluate(() => {
    const parse = (el: Element) =>
      el
        .getAttribute('points')!
        .split(' ')
        .map(pair => pair.split(',').map(Number));

    const ink = parse(document.querySelector('.gw-trail .gw-trail-ink')!);
    const offset = parse(document.querySelector('.gw-trail .gw-trail-offset')!);

    return ink.map((point, i) => [offset[i][0] - point[0], offset[i][1] - point[1]]);
  });

  expect(offsets.length).toBeGreaterThan(4);
  for (const [dx, dy] of offsets) {
    expect([dx, dy]).toEqual([1, 1]);
  }

  const lighter = await page.evaluate(() =>
    Number(getComputedStyle(document.querySelector('.gw-trail .gw-trail-offset')!).strokeOpacity)
  );
  expect(lighter).toBeCloseTo(0.14, 2);
});

test('deepens over hot tiles and stays pale over cold paper', async ({ page }) => {
  /**
   * The acceptance line for the whole overprint: if the trail looks like one uniform pink, the
   * blend mode is not applying and the line is carrying half the information it should.
   *
   * Read off rendered pixels rather than off the stylesheet. The screenshot is fed back into the
   * page and sampled through a canvas, because what matters is what multiply actually produced —
   * a stylesheet assertion would pass just as happily with the blend mode removed.
   */
  for (const id of ['bandits', 'dp', 'mc', 'pg']) {
    await page.locator(`a.gw-tile[href="#/module/${id}"]`).click();
    await page.waitForTimeout(2400);
  }
  await page.mouse.move(5, 5);
  await page.waitForTimeout(400);

  const grid = page.locator(GRID);
  const box = (await grid.boundingBox())!;

  const geometry = await page.evaluate(() => {
    const points: { x: number; y: number }[] = [];
    for (const line of document.querySelectorAll('.gw-trail .gw-trail-ink')) {
      for (const pair of line.getAttribute('points')!.split(' ')) {
        const [x, y] = pair.split(',').map(Number);
        points.push({ x, y });
      }
    }
    const tiles = [...document.querySelectorAll<HTMLElement>('.gw-tile')].map(tile => {
      const rect = tile.getBoundingClientRect();
      return {
        step: Number(tile.dataset.step ?? -1),
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
      };
    });
    return { points, tiles };
  });

  /**
   * Each probe is a pixel the trail runs through, tagged with the plate underneath it.
   *
   * The comparison is against the tile's own declared colour rather than against a second sampled
   * pixel. Finding a "clear" pixel in the same tile sounds simpler and is not: a fixed offset lands
   * on the label, the value, the gutter or another leg of the same walk, and tile text is dark blue,
   * so the comparison quietly inverts. The token is what the tile would be with no ink on it.
   */
  const probes = geometry.points
    .map(point => {
      const tile = geometry.tiles.find(
        t =>
          point.x + box.x >= t.left &&
          point.x + box.x < t.left + t.width &&
          point.y + box.y >= t.top &&
          point.y + box.y < t.top + t.height
      );
      return tile && tile.step >= 0 ? { step: tile.step, on: point } : null;
    })
    .filter((probe): probe is NonNullable<typeof probe> => probe !== null);

  const luminance = ([r, g, b]: number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

  // Resolved before the page is replaced below. The screenshot has to be sampled somewhere, and the
  // simplest somewhere is a blank document — but a blank document has no custom properties, so
  // reading the tokens afterwards silently returns black and every comparison inverts.
  const plate = await Promise.all(
    [0, 1, 2, 3, 4].map(async step => {
      const rgb = (await resolveToken(page, `--heat-${step}`)).match(/\d+/g)!.slice(0, 3).map(Number);
      return luminance(rgb);
    })
  );

  const shot = await grid.screenshot();
  await page.setContent('<body style="margin:0"></body>');

  const samples = await page.evaluate(
    async ({ png, probes }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();

      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(image, 0, 0);

      // A 5x5 mean, because the grain is one-bit noise and a single pixel would sample it.
      const patch = (x: number, y: number) => {
        const data = ctx.getImageData(Math.round(x) - 2, Math.round(y) - 2, 5, 5).data;
        let r = 0;
        let g = 0;
        let b = 0;
        for (let i = 0; i < data.length; i += 4) {
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
        }
        const n = data.length / 4;
        return [r / n, g / n, b / n];
      };

      return probes.map(probe => ({ step: probe.step, on: patch(probe.on.x, probe.on.y) }));
    },
    { png: shot.toString('base64'), probes }
  );

  const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;

  const byStep = new Map<number, number[]>();
  for (const sample of samples) {
    if (!byStep.has(sample.step)) byStep.set(sample.step, []);
    byStep.get(sample.step)!.push(luminance(sample.on));
  }

  const steps = [...byStep.keys()].sort((a, b) => a - b);

  /**
   * Per plate rather than per pixel. A single probe can sit on a tile boundary and be attributed to
   * its neighbour, and the headroom shrinks as the plate darkens — multiply has a lot to take off a
   * pale tile and little off step 4 — so one sample is not evidence either way. The mean across a
   * plate is.
   */
  for (const step of steps) {
    expect(mean(byStep.get(step)!), `step ${step}: the trail does not darken its plate`).toBeLessThan(
      plate[step] - 4
    );
  }
  expect(steps.length, 'the walk did not cross tiles of different heat').toBeGreaterThan(1);

  // Not one pink. Multiply darkens each tile within its own hue, so the ink over the coldest tile
  // the walk crossed and the ink over the hottest are visibly different colours.
  const coldest = mean(byStep.get(steps[0])!);
  const hottest = mean(byStep.get(steps[steps.length - 1])!);
  expect(coldest - hottest, 'the trail is one uniform pink — multiply is not applying').toBeGreaterThan(25);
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
  await page.locator('a.gw-tile[href="#/module/pg"]').click();
  await expect(page.locator('.gw-trail .gw-trail-ink')).toHaveCount(1);

  // The entire route lands in one update. Nine stepped tiles would take a second and a half.
  const points = await page.evaluate(
    () => document.querySelector('.gw-trail .gw-trail-ink')!.getAttribute('points')!.split(' ').length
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

  await page.locator('a.gw-tile[href="#/module/fa"]').click();
  await expect(panel).toContainText('chapter 07 · tile (1, 2) · 4 labs');
  await expect(panel.getByRole('heading', { name: 'Function Approximation' })).toBeVisible();
  await expect(panel).toContainText('the value function takes features as input');
});

test('the panel is the door: open chapter routes to the dialog', async ({ page }) => {
  await page.locator('a.gw-tile[href="#/module/mc"]').click();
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
  await expect(page.locator('a.gw-tile[href="#/module/bandits"] .t-tile-value')).toHaveText('0.72');

  await page.locator('a.gw-tile[href="#/module/bandits"]').click();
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
    await page.locator(`a.gw-tile[href="#/module/${id}"]`).click();
    await page.waitForTimeout(2200);
  }
  await expect(page.locator('.gw-curve-raw')).toHaveCount(1);
  await expect(page.locator('.gw-curve-mean')).toHaveCount(0);
  await expect(page.locator('.gw-curve-head')).toHaveCount(1);

  for (const id of ['mc', 'td', 'planning']) {
    await page.locator(`a.gw-tile[href="#/module/${id}"]`).click();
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

  await page.locator('a.gw-tile[href="#/module/planning"]').hover();
  const onHover = await page.evaluate(
    () => getComputedStyle(document.querySelector('.gw-tile')!).transitionDuration
  );
  // One value, applied to both transitioned properties — which is what a single duration in a
  // two-property transition list computes to.
  expect(onHover).toBe('0.18s');
});

test('records each walk as its own plate on a contact sheet', async ({ page }) => {
  /**
   * Figure 2 says what each episode returned; this says what each episode did. Two walks can return
   * the same number by taking quite different routes, which is the whole reason to print them side
   * by side rather than trust the curve to have said it already.
   */
  await expect(page.locator('.contact-frame')).toHaveCount(0);

  await page.locator('a.gw-tile[href="#/module/pg"]').click();
  await expect(page.locator('.contact-frame')).toHaveCount(1);

  await page.locator('a.gw-tile[href="#/module/bandits"]').click();
  await expect(page.locator('.contact-frame')).toHaveCount(2);

  // The plate carries the route, not a picture of one: a walk of N tiles is a polyline of N points.
  const points = await page.evaluate(() => {
    const line = document.querySelector('.contact-frame .gw-trail-ink');
    return (line?.getAttribute('points') ?? '').trim().split(/\s+/).length;
  });
  expect(points, 'the first route is a single point').toBeGreaterThan(1);

  // Announced with its return, since the plate itself carries no labels.
  await expect(page.locator('.contact-plate').first()).toHaveAttribute(
    'aria-label',
    /^Episode 1, \d+ steps, returning 0\.\d\d$/
  );
});

test('draws the contact sheet in the same two passes as the map', async ({ page }) => {
  // A thumbnail that used a different ink would read as a different kind of mark. The failure this
  // catches is real and was hit: the plates inherit nothing from `.gw-trail`, so the first version
  // drew filled black polygons — a polyline defaults to a black fill and no stroke.
  await page.locator('a.gw-tile[href="#/module/traces"]').click();
  await expect(page.locator('.contact-frame')).toHaveCount(1);

  const ink = await resolveToken(page, '--accent');
  const drawn = await page.evaluate(() => {
    const line = document.querySelector('.contact-frame .gw-trail-ink')!;
    const s = getComputedStyle(line);
    return { stroke: s.stroke, fill: s.fill, blend: getComputedStyle(line.parentElement!).mixBlendMode };
  });

  expect(drawn.fill, 'a filled polyline is a blob, not a route').toBe('none');
  expect(drawn.blend).toBe('multiply');

  /**
   * Both sides parsed the same way. `resolveToken` returns whatever the property holds and that is
   * not one format — `--accent` comes back as `rgb()` here while `--heat-N` comes back as hex — so a
   * comparison that assumed either one reports a colour mismatch that is really a parser mismatch.
   */
  const rgb = (colour: string) => {
    const hex = colour.trim().match(/^#([0-9a-fA-F]{6})/);
    if (hex) return [0, 2, 4].map(i => parseInt(hex[1].slice(i, i + 2), 16));
    return (colour.match(/\d+/g) ?? []).slice(0, 3).map(Number);
  };

  expect(rgb(drawn.stroke), 'the sheet is not drawn in the data ink').toEqual(rgb(ink));
});

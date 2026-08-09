import { expect, test } from '@playwright/test';
import { MODULE_IDS } from './helpers';
import { CHAPTER_TILES, tileCoords } from '../src/data/grid';

/**
 * The chapter template, which Ruling 2 puts inside the dialog because this site has one route.
 *
 * The expectations are derived from `grid.ts` rather than transcribed, so moving a chapter on the
 * map moves what its breadcrumb has to say — the same arrangement the README counts and the palette
 * both use, and for the same reason.
 */

test('every chapter names its own position on the map', async ({ page }) => {
  for (const [index, chapter] of CHAPTER_TILES.entries()) {
    await page.goto(`/#/module/${chapter.id}`);

    const { col, row } = tileCoords(chapter.tile);
    // Not first(): the masthead folio is a caption too, and sits above this one.
    const breadcrumb = page.locator('[role="dialog"] p.t-caption', { hasText: 'fig. 1 ·' });

    await expect(breadcrumb, chapter.id).toContainText(
      `fig. 1 · tile (${col}, ${row}) · chapter ${String(index + 1).padStart(2, '0')}`
    );
    // The book's own numbering survives alongside the map's.
    await expect(breadcrumb, chapter.id).toContainText('sutton & barto ch.');
  }
});

test('the breadcrumb is a way back, not just a label', async ({ page }) => {
  await page.goto('/#/module/traces');
  await expect(page.getByRole('dialog')).toBeVisible();

  await page.getByRole('button', { name: 'fig. 1' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  expect(page.url()).not.toContain('#/module/');
});

test('the mini-map rings the chapter the reader is in, and only that one', async ({ page }) => {
  for (const chapter of [CHAPTER_TILES[0], CHAPTER_TILES[6], CHAPTER_TILES[9]]) {
    await page.goto(`/#/module/${chapter.id}`);

    const ringed = page.locator('[role="dialog"] .gw-map-here');
    await expect(ringed, chapter.id).toHaveCount(1);

    const { col, row } = tileCoords(chapter.tile);
    const placed = await ringed.evaluate(rect => ({
      x: Number(rect.getAttribute('x')),
      y: Number(rect.getAttribute('y')),
      width: Number(rect.getAttribute('width')),
      height: Number(rect.getAttribute('height')),
    }));

    // The map is laid out on a fixed pitch, so a ring in the right place is arithmetic.
    expect(placed.x / (placed.width + 2), `${chapter.id} column`).toBe(col);
    expect(placed.y / (placed.height + 2), `${chapter.id} row`).toBe(row);

    // A chapter tile also carries the faint hairline every chapter has; the ring replaces it here.
    await expect(page.locator('[role="dialog"] .gw-map-chapter')).toHaveCount(
      CHAPTER_TILES.length - 1
    );
  }
});

test('every lab sits in a figure frame, numbered from its chapter', async ({ page }) => {
  for (const [index, chapter] of CHAPTER_TILES.entries()) {
    await page.goto(`/#/module/${chapter.id}`);
    await page.getByRole('tab', { name: /interactive labs/i }).click();

    const figures = page.locator('figure.lab-figure');
    const count = await figures.count();
    expect(count, `${chapter.id} has no labs`).toBeGreaterThan(0);

    // The tab says how many, so the frames and the label cannot disagree.
    await expect(page.getByRole('tab', { name: /interactive labs/i })).toHaveText(
      `Interactive labs (${count})`
    );

    for (let i = 0; i < count; i++) {
      const figure = figures.nth(i);
      // Mono number above, serif title, the lab, mono caption below, one hairline under it.
      await expect(figure.locator('p.t-caption').first()).toHaveText(
        new RegExp(`^fig\\. ${index + 1}\\.${i + 1}\\b`)
      );
      await expect(figure.getByRole('heading', { level: 3 }).first()).toBeVisible();
      await expect(figure.locator('figcaption')).toHaveCount(1);
    }
  }
});

test('sets prose at the reading measure and lets figures break out', async ({ page }) => {
  await page.goto('/#/module/dp');
  // The chapter template is a lazy chunk, so the dialog arrives a tick after the page does. Every
  // other test here waits on a locator and got this for free; this one reaches straight for the DOM.
  await expect(page.getByRole('dialog')).toBeVisible();

  const widths = await page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"]')!;
    const width = (selector: string) =>
      dialog.querySelector(selector)?.getBoundingClientRect().width ?? 0;
    return {
      prose: width('blockquote')!,
      // The equation grid is a figure and is allowed the full column.
      figures: Math.max(
        ...[...dialog.querySelectorAll('section')].map(s => s.getBoundingClientRect().width)
      ),
    };
  });

  expect(widths.prose).toBeLessThanOrEqual(720);
  expect(widths.figures).toBeGreaterThan(720);
});

test('the labs tab still reaches every lab component it did before', async ({ page }) => {
  // The frames replaced the cards; nothing inside them was rebuilt. This is the count check, per
  // module, that the wrapper change did not quietly drop one.
  const expected: Record<string, number> = {};
  for (const id of MODULE_IDS) expected[id] = 0;

  for (const id of MODULE_IDS) {
    await page.goto(`/#/module/${id}`);
    await page.getByRole('tab', { name: /interactive labs/i }).click();
    expected[id] = await page.locator('figure.lab-figure').count();
  }

  // 29 since the n-step figure landed in chapter 5. This is a tripwire for the frames silently
  // dropping one, so it is a written number rather than a count of the same thing twice — which
  // means adding a lab is supposed to redden it, and the number is moved by hand when it does.
  expect(Object.values(expected).reduce((a, b) => a + b, 0), 'total lab slots').toBe(29);
});

test('every chapter opens as an issue of the same publication', async ({ page }) => {
  // The same masthead the landing page carries: a chapter is not an overlay on the site, it is a
  // page of it. The wordmark is the way back.
  for (const chapter of [CHAPTER_TILES[0], CHAPTER_TILES[4], CHAPTER_TILES[9]]) {
    await page.goto(`/#/module/${chapter.id}`);

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('button', { name: /RL Odyssey/ }), chapter.id).toBeVisible();
    await expect(dialog, chapter.id).toContainText(`of ${CHAPTER_TILES.length} · two inks`);
  }

  /**
   * Reached from a clean load, deliberately. Navigating between two hashes does not reload the
   * document, so each goto above fired a hashchange and left a history entry — and closing unwinds
   * one, which would land on the previous chapter rather than on the map. That is correct behaviour
   * and the wrong setup for asserting it.
   */
  await page.goto('/');
  await page.locator('a.gw-tile[href="#/module/pg"]').click();
  // The tile selects; the panel below the map is what opens.
  await page.getByRole('button', { name: 'open chapter' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();

  await page.getByRole('dialog').getByRole('button', { name: /RL Odyssey/ }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('ends every chapter on the map, with the chapters either side live', async ({ page }) => {
  for (const [index, chapter] of CHAPTER_TILES.entries()) {
    await page.goto(`/#/module/${chapter.id}`);

    // Last figure on the page: the reader has finished, and is deciding what to do next.
    const map = page.locator('[role="dialog"] .fig-frame').last();
    await expect(map, chapter.id).toContainText(`fig. ${index + 1}.0 — where this chapter sits`);

    // Exactly one tile ringed, and it is this chapter's.
    await expect(page.locator('[role="dialog"] .gw-map-here'), chapter.id).toHaveCount(1);

    // Adjacency is in the syllabus, not on the grid — chapters are never orthogonally adjacent, by
    // build-enforced invariant, so grid adjacency would be empty every time.
    const expected = [CHAPTER_TILES[index - 1], CHAPTER_TILES[index + 1]].filter(Boolean);
    const links = await page.evaluate(() =>
      [...document.querySelectorAll('.gw-map-link')].map(a => a.getAttribute('href'))
    );

    expect(links, chapter.id).toEqual(expected.map(c => `#/module/${c.id}`));
  }
});

test('says so at the two ends rather than showing a dead link', async ({ page }) => {
  await page.goto(`/#/module/${CHAPTER_TILES[0].id}`);
  await expect(page.locator('[role="dialog"] .fig-frame').last()).toContainText(
    'this is the first chapter'
  );
  await expect(page.locator('.gw-map-link')).toHaveCount(1);

  await page.goto(`/#/module/${CHAPTER_TILES[9].id}`);
  await expect(page.locator('[role="dialog"] .fig-frame').last()).toContainText(
    'this is the last chapter'
  );
  await expect(page.locator('.gw-map-link')).toHaveCount(1);
});

test('following a neighbour moves to that chapter', async ({ page }) => {
  await page.goto('/#/module/dp');

  await page.locator('.gw-map-link').first().click();

  expect(page.url()).toContain('#/module/mdps');
  await expect(page.locator('#module-detail-title')).toHaveText('Markov Decision Processes');
  // And the map has moved with it.
  await expect(page.locator('[role="dialog"] .fig-frame').last()).toContainText('fig. 2.0');
});

test('announces the map as links once it has any', async ({ page }) => {
  /**
   * `role="img"` makes everything inside presentational, which is right for a picture and wrong the
   * moment the picture contains links — they would be announced by nothing at all.
   */
  await page.goto('/#/module/dp');
  const inChapter = page.locator('[role="dialog"] svg[aria-label*="course"]');
  await expect(inChapter).toHaveAttribute('role', 'group');

  for (const link of await page.locator('.gw-map-link').all()) {
    await expect(link).toHaveAttribute('aria-label', /^Chapter \d\d, /);
  }

  // On the phone the same component is a picture, and should be announced as one.
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto('/');
  await expect(page.locator('.gw-map')).toHaveAttribute('role', 'img');
});

test('sets notes in the margin without taking width from the prose', async ({ page }) => {
  /**
   * The regression this exists to catch: a right float inside the measure carves a notch out of the
   * text instead of sitting beside it, and every annotated paragraph ends up a different width from
   * its neighbours. The negative margin has to exceed the note's own width for that not to happen —
   * 192 against 176 — and nothing about the rendered result says which of those two numbers is
   * larger, so it has to be measured.
   */
  await page.setViewportSize({ width: 1350, height: 1000 });
  await page.goto('/#/module/td');
  // The chapter template is a lazy chunk; `evaluate` does not wait for it the way a locator does.
  await expect(page.locator('.margin-note').first()).toBeVisible();

  const widths = await page.evaluate(() => {
    const paragraphs = [...document.querySelectorAll('.t-prose p')];
    return [...new Set(paragraphs.map(p => Math.round(p.getBoundingClientRect().width)))];
  });

  expect(widths, 'paragraphs are not all one measure').toHaveLength(1);

  // And the note is outside that measure, not inside it.
  const clear = await page.evaluate(() => {
    const note = document.querySelector('.margin-note')!.getBoundingClientRect();
    const prose = document.querySelector('.t-prose p')!.getBoundingClientRect();
    return note.left >= prose.right;
  });
  expect(clear, 'the note overlaps the text column').toBe(true);
});

test('every section is numbered, and every chapter glosses one of its own terms', async ({
  page,
}) => {
  for (const [index, chapter] of CHAPTER_TILES.entries()) {
    await page.goto(`/#/module/${chapter.id}`);

    /**
     * One number per section, and it is at the section's head. Counting `.margin-note` would no
     * longer say this: a glossed section has two margin notes now, because a gloss moved to the
     * paragraph it annotates and the number stayed where a number belongs.
     */
    const sections = await page.locator('.t-prose section').count();
    await expect(page.locator('.margin-note-number'), chapter.id).toHaveCount(sections);

    // Numbered from the chapter, so §5.2 is the second section of chapter five.
    await expect(page.locator('.margin-note-number').first(), chapter.id).toHaveText(
      `§${index + 1}.1`
    );

    // One authored gloss per chapter, at minimum, and every one of them tied to a word.
    const glosses = await page.locator('.margin-note--gloss').count();
    expect(glosses, `${chapter.id} has no margin gloss`).toBeGreaterThan(0);
    await expect(page.locator('.gloss-anchor'), `${chapter.id} anchors`).toHaveCount(glosses);
  }
});

test('a gloss sits beside the line it is about, not at the top of the section', async ({ page }) => {
  await page.setViewportSize({ width: 1350, height: 1000 });
  await page.goto('/#/module/td', { waitUntil: 'networkidle' });

  /**
   * §5.1 glosses "bootstrapping" and its body never uses that word — it says "Dynamic programming
   * bootstrapped". That is the case the declared anchor exists for, and the one where the old
   * arrangement was most obviously adrift: the note defined a term the reader could not find.
   */
  const anchor = page.locator('.gloss-anchor').first();
  await expect(anchor).toHaveText('bootstrapped');

  const gloss = page.locator('.margin-note--gloss').first();
  await expect(gloss).toContainText('bootstrapping — updating an estimate');

  // The note's top is within a line or two of the marked word's, which is what "beside" means.
  const [markTop, noteTop] = await Promise.all([
    anchor.evaluate(el => el.getBoundingClientRect().top),
    gloss.evaluate(el => el.getBoundingClientRect().top),
  ]);
  expect(Math.abs(markTop - noteTop), 'the gloss is not beside its word').toBeLessThan(60);
});

test('every chapter starts at its own beginning, however you arrived', async ({ page }) => {
  /**
   * `ModuleDetail` sits in the same position in the tree for every chapter, so React reuses the
   * instance unless it is keyed — and both the tab and the dialog's scroll position survived the
   * change. Following "next chapter" from a lab landed a reader 1,591px into the next chapter, on
   * its labs tab, having never seen a word of its theory. The whole course read in order was
   * affected: nine of the ten chapters opened past their own prose.
   */
  await page.goto('/#/module/bandits');
  await expect(page.getByRole('tab', { selected: true })).toHaveText('Theory & math');

  await page.getByRole('tab', { name: /interactive labs/i }).click();
  await expect(page.getByRole('tab', { selected: true })).toContainText('Interactive labs');

  // The way a reader moves on: the neighbour link in the map that closes every chapter.
  await page.locator('.gw-map-link').last().scrollIntoViewIfNeeded();
  await page.locator('.gw-map-link').last().click();
  await expect(page.locator('#module-detail-title')).toHaveText('Markov Decision Processes');

  await expect(page.getByRole('tab', { selected: true }), 'inherited the previous tab').toHaveText(
    'Theory & math'
  );
  await expect(page.locator('.t-prose p').first()).toBeVisible();

  const scrolled = await page.evaluate(
    () => document.querySelector('[role="dialog"]')!.scrollTop
  );
  expect(scrolled, 'opened part-way down the chapter').toBeLessThan(40);
});

/**
 * The margin pointers, which used to be dead.
 *
 * Every one of them read `#/module/<the chapter you are already in>`, so following one changed the
 * hash to what it already was, fired no `hashchange`, and did nothing. Two of the fourteen crossed
 * chapters and worked, which is why it looked fine. These check the two halves separately: that the
 * link lands the reader on the plate, and that the route it produces is deep-linkable.
 */
test('a margin pointer opens the plate its sentence is about', async ({ page }) => {
  await page.goto('/#/module/traces', { waitUntil: 'networkidle' });

  // §12.4 points at the control lab, which is the second plate in the chapter, not the first.
  const pointer = page.getByRole('link', { name: /control lab runs three trace lengths/i });
  await expect(pointer).toHaveAttribute('href', '#/module/traces/fig/2');
  await pointer.click();

  await expect(page.getByRole('tab', { name: /interactive labs/i })).toHaveAttribute(
    'aria-selected',
    'true'
  );

  const plate = page.locator('#fig-9-2');
  await expect(plate).toBeVisible();
  await expect(plate.getByRole('heading', { name: /SARSA/i })).toBeInViewport();
});

test('a pointer still works when the hash already names its plate', async ({ page }) => {
  // The case a hash route cannot cover on its own: arrive at the figure, go back to the theory,
  // then follow the same pointer again. The hash never changes, so nothing would fire.
  await page.goto('/#/module/planning/fig/2', { waitUntil: 'networkidle' });
  await page.getByRole('tab', { name: /theory/i }).click();
  await expect(page.locator('#fig-6-2')).toBeHidden();

  await page.getByRole('link', { name: /changes the walls mid-run/i }).click();
  await expect(page.locator('#fig-6-2')).toBeVisible();
});

test('a figure route is deep-linkable and opens on the labs tab', async ({ page }) => {
  await page.goto('/#/module/planning/fig/2', { waitUntil: 'networkidle' });

  await expect(page.getByRole('tab', { name: /interactive labs/i })).toHaveAttribute(
    'aria-selected',
    'true'
  );
  await expect(page.locator('#fig-6-2')).toBeInViewport();
});

/**
 * The equation summary at the foot of a chapter, and the narrative it repeats.
 *
 * Seventeen of the thirty-eight equations are printed twice on the theory tab with nothing saying
 * so. The reference is computed from the LaTeX, so what these check is the half a unit test cannot:
 * that following it lands on the section it names, and that doing so does not throw away the route.
 */
test('an equation cites the section that arrives at it, and the citation can be followed', async ({
  page,
}) => {
  await page.goto('/#/module/td', { waitUntil: 'networkidle' });

  // eq. 5.3 is SARSA, which §5.3 of the narrative builds to.
  const citation = page.getByRole('link', { name: '§5.3' });
  await expect(citation).toHaveAttribute('href', '#sec-5-3');
  await citation.click();

  await expect(page.locator('#sec-5-3')).toBeInViewport();
  await expect(
    page.locator('#sec-5-3').getByRole('heading', { name: 'From values to control' })
  ).toBeVisible();

  // The dialog routes on the hash, so a citation that navigated would close the chapter.
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(page.url()).toContain('#/module/td');
});

test('cites only the equations a narrative actually states', async ({ page }) => {
  await page.goto('/#/module/td', { waitUntil: 'networkidle' });

  // The TD error is listed as an equation of the chapter but is not set as one in the prose, so it
  // carries no reference. A summary that cited a section for everything would be citing nothing.
  const captions = page.locator('figure.equation figcaption');
  const withCitation = await captions.filter({ hasText: '§' }).count();
  const total = await captions.count();

  expect(withCitation, 'equations citing a section').toBeGreaterThan(0);
  expect(withCitation, 'equations citing a section').toBeLessThan(total);
});

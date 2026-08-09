import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import katex from 'katex';
import { modules, type Module } from '../src/data/curriculum';
import { theoryFor } from '../src/data/theory';
import { CHAPTER_TILES, chapterNumber, tileCoords } from '../src/data/grid';
import { MINI_MAP, miniMapCells, miniMapPosition } from '../src/utils/miniMap';

/**
 * Emits a static page per chapter, and a static chapter index, so the site works with JavaScript
 * disabled.
 *
 * The tiles on Figure 1 have always been real anchors, but that is not enough on its own: this is a
 * client-rendered app whose `index.html` is an empty root div, so with JS off there is nothing for
 * the anchors to be inside. The brief's requirement is upstream of the markup.
 *
 * What this does not do is server-render the app. Rendering the real component tree in Node would
 * mean teaching `useModuleRoute`, `useGridworldAgent` and the twenty canvas labs to survive without
 * a DOM, for a fallback nobody with JavaScript will ever see. The chapters are data, so the fallback
 * is generated from the data — every word on these pages comes from `curriculum.ts` and
 * `data/theory/`, the same source the app renders from, which is what stops the two drifting.
 *
 * Interactive labs cannot exist here and the pages say so rather than pretending.
 */

const escape = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** KaTeX runs in Node, so the fallback pages get real mathematics rather than quoted source. */
function math(latex: string): string {
  try {
    return katex.renderToString(latex, { displayMode: true, throwOnError: false });
  } catch {
    return `<code>${escape(latex)}</code>`;
  }
}

const TILE_BY_ID = new Map(CHAPTER_TILES.map(chapter => [chapter.id, chapter.tile]));

/**
 * The mini-map, as markup.
 *
 * `GridMiniMap` renders the identical cells in JSX; this writes them as a string, because there is
 * no React in this build step. Both call `miniMapCells`, so the map here cannot drift from the map
 * on the site — which was the reason this page went without one until now.
 *
 * Announced as a group rather than an image whenever it carries links, for the same reason the
 * component does it: `role="img"` makes its contents presentational and would silence them.
 */
function miniMapMarkup(ringed: string, links: { tile: string; href: string; label: string }[]): string {
  const cells = miniMapCells(ringed as never)
    .map(cell => {
      const cls = cell.className ? ` class="${cell.className}"` : '';
      return `<rect x="${cell.x}" y="${cell.y}" width="${cell.width}" height="${cell.height}" rx="${MINI_MAP.radius}" fill="${cell.fill}"${cls} />`;
    })
    .join('');

  const ways = links
    .map(link => {
      const at = miniMapPosition(link.tile as never);
      return `<a href="${link.href}" aria-label="${escape(link.label)}" class="gw-map-link"><rect x="${at.x}" y="${at.y}" width="${at.width}" height="${at.height}" rx="${MINI_MAP.radius}" fill="transparent" /></a>`;
    })
    .join('');

  return `<svg viewBox="0 0 ${MINI_MAP.width} ${MINI_MAP.height}" class="gw-map w-full max-w-[420px]" role="${
    links.length > 0 ? 'group' : 'img'
  }" aria-label="The course as a state space, with this chapter marked">${cells}${ways}</svg>`;
}

function chapterPage(mod: Module, stylesheet: string): string {
  const number = chapterNumber(mod.id);

  // The chapters either side, so a reader without JavaScript can still move through the course in
  // order rather than returning to the index between every one.
  const before = number > 1 ? modules.find(m => m.id === CHAPTER_TILES[number - 2].id) : undefined;
  const after =
    number < CHAPTER_TILES.length
      ? modules.find(m => m.id === CHAPTER_TILES[number].id)
      : undefined;
  const tile = TILE_BY_ID.get(mod.id);
  const position = tile ? tileCoords(tile) : null;
  const sections = theoryFor(mod.id) ?? [];

  const breadcrumb = [
    'fig. 1',
    position ? `tile (${position.col}, ${position.row})` : null,
    `chapter ${String(number).padStart(2, '0')}`,
    `sutton &amp; barto ${escape(mod.chapter.toLowerCase())}`,
  ]
    .filter(Boolean)
    .join(' · ');

  const theoryHtml = sections
    .map(section => {
      const paragraphs = section.body
        .split(/\n\s*\n/)
        .map(p => `<p class="t-body">${escape(p.trim())}</p>`)
        .join('\n');

      const formula = section.formula
        ? `<figure class="bg-paper-sunk rounded-lg p-5 mt-5">
             <figcaption class="t-caption mb-3">${escape(section.formula.name)}</figcaption>
             ${math(section.formula.latex)}
           </figure>`
        : '';

      return `<section><h3 class="t-h3 mb-4">${escape(section.heading)}</h3>${paragraphs}${formula}</section>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escape(mod.title)} — RL Odyssey</title>
    <meta name="description" content="${escape(mod.subtitle)} ${escape(mod.keyInsight)}" />
    <meta name="theme-color" content="#faf6ee" />
    <link rel="stylesheet" href="${stylesheet}" />
    <link
      rel="stylesheet"
      href="https://cdn.jsdelivr.net/npm/katex@0.18.1/dist/katex.min.css"
      crossorigin="anonymous"
    />
  </head>
  <body>
    <div class="min-h-screen bg-paper text-ink">
      <header>
        <div class="max-w-[960px] mx-auto px-6">
          <div class="h-[3px] bg-ink"></div>
          <div class="flex items-baseline justify-between gap-8 py-4">
            <a class="font-serif text-[29px] leading-9 text-ink" href="../../index.html">RL Odyssey</a>
          </div>
          <div class="h-[0.75px] bg-ink"></div>
        </div>
      </header>

      <main class="max-w-[960px] mx-auto px-6 py-11">
        <div class="border-b border-rule pb-8 mb-16">
          <p class="t-caption mb-5">${breadcrumb}</p>
          <h1 class="t-h2">${escape(mod.title)}</h1>
          <p class="t-deck mt-3">${escape(mod.subtitle)}</p>
        </div>

        <figure class="measure mb-16">
          <figcaption class="t-caption border-b border-rule pb-3 mb-5">The idea in one sentence</figcaption>
          <blockquote class="t-h3">${escape(mod.keyInsight)}</blockquote>
        </figure>

        <div class="t-prose measure mb-16 space-y-11">${theoryHtml}</div>

        <section class="measure mb-16">
          <h2 class="t-caption border-b border-rule pb-3 mb-5">Core concepts</h2>
          <ol class="list-none">
            ${mod.concepts
              .map(
                (concept, i) =>
                  `<li class="flex items-baseline gap-4 py-2.5 border-b border-rule"><span class="t-caption shrink-0">${String(
                    i + 1
                  ).padStart(2, '0')}</span><span class="t-body">${escape(concept)}</span></li>`
              )
              .join('\n')}
          </ol>
        </section>

        <section class="measure mb-16">
          <h2 class="t-caption border-b border-rule pb-3 mb-5">Algorithms</h2>
          <ul class="flex flex-wrap gap-2 list-none">
            ${mod.algorithms
              .map(
                algo =>
                  `<li class="t-caption text-ink border border-rule rounded-[4px] px-2.5 py-1.5">${escape(
                    algo
                  )}</li>`
              )
              .join('\n')}
          </ul>
        </section>

        <section class="mb-16">
          <h2 class="t-caption border-b border-rule pb-3 mb-5">Key mathematical formulations</h2>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-8">
            ${mod.formulas
              .map(
                (formula, i) =>
                  `<figure><figcaption class="t-caption mb-3">eq. ${number}.${i + 1} — ${escape(
                    formula.name
                  )}</figcaption><div class="bg-paper-sunk rounded-lg p-5 overflow-x-auto" tabindex="0">${math(
                    formula.latex
                  )}</div></figure>`
              )
              .join('\n')}
          </div>
        </section>

        <section class="measure mb-16">
          <h2 class="t-caption border-b border-rule pb-3 mb-5">Curated references</h2>
          <ul class="list-none">
            ${mod.resources
              .map(
                res =>
                  `<li class="border-b border-rule"><a class="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-3" href="${escape(
                    res.url
                  )}" target="_blank" rel="noopener noreferrer"><span class="t-caption w-16 shrink-0">${escape(
                    res.type
                  )}</span><span class="t-body">${escape(res.title)}</span></a></li>`
              )
              .join('\n')}
          </ul>
        </section>

        <nav class="measure border-t border-rule pt-5 mb-11 flex flex-wrap justify-between gap-x-8 gap-y-2" aria-label="Chapters either side">
          ${before ? `<a class="t-caption" href="../${before.id}/index.html">previous — ${escape(before.title)}</a>` : `<span class="t-caption">this is the first chapter</span>`}
          ${after ? `<a class="t-caption" href="../${after.id}/index.html">next — ${escape(after.title)}</a>` : `<span class="t-caption">this is the last chapter</span>`}
        </nav>

        <figure class="fig-frame measure mb-11">
          <p class="t-caption mb-4">fig. ${number}.0 — where this chapter sits</p>
          ${miniMapMarkup(
            CHAPTER_TILES[number - 1].tile,
            [before, after]
              .filter((m): m is Module => Boolean(m))
              .map(m => ({
                tile: CHAPTER_TILES[chapterNumber(m.id) - 1].tile,
                href: `../${m.id}/index.html`,
                label: `Chapter ${String(chapterNumber(m.id)).padStart(2, '0')}, ${m.title}`,
              }))
          )}
        </figure>

        <p class="t-caption measure">
          This is the chapter without JavaScript. Its ${mod.vizDescription ? 'interactive labs' : 'labs'}
          need it — <a class="text-accent-deep underline underline-offset-4" href="../../index.html">the map</a>
          runs them.
        </p>
      </main>

      <footer class="px-6 pb-11">
        <div class="max-w-[960px] mx-auto">
          <div class="h-[0.75px] bg-ink"></div>
          <p class="t-caption py-4">mit licence · after Sutton &amp; Barto, Reinforcement Learning: An Introduction, 2nd edition</p>
          <div class="h-[3px] bg-ink"></div>
        </div>
      </footer>
    </div>
  </body>
</html>
`;
}

/** The chapter list the page falls back to when the app cannot run. */
function chapterIndex(): string {
  const items = CHAPTER_TILES.map((chapter, i) => {
    const mod = modules.find(m => m.id === chapter.id);
    if (!mod) return '';
    return `<li class="border-b border-rule">
      <a class="block py-5" href="module/${chapter.id}/index.html">
        <span class="t-caption block mb-2">chapter ${String(i + 1).padStart(2, '0')}</span>
        <span class="t-h3 block mb-1">${escape(mod.title)}</span>
        <span class="t-body block text-ink-soft">${escape(mod.blurb)}</span>
      </a>
    </li>`;
  }).join('\n');

  return `<noscript>
      <div class="max-w-[960px] mx-auto px-6 py-11">
        <div class="h-[3px] bg-ink"></div>
        <div class="py-4"><span class="font-serif text-[29px] leading-9">RL Odyssey</span></div>
        <div class="h-[0.75px] bg-ink"></div>
        <p class="t-body measure mt-8 mb-11">
          Figure 1 is a gridworld the reader walks an agent across, and it needs JavaScript. The ten
          chapters themselves do not — every one is below, and each is a page.
        </p>
        <ol class="list-none border-t border-rule">${items}</ol>
      </div>
    </noscript>`;
}

export function prerenderChapters(): Plugin {
  return {
    name: 'prerender-chapters',
    apply: 'build',

    closeBundle() {
      const dist = 'dist';

      // The stylesheet is fingerprinted, so it has to be found rather than named.
      const assets = readdirSync(join(dist, 'assets'));
      const css = assets.find(file => /^index-.*\.css$/.test(file));
      if (!css) throw new Error('prerender: no built stylesheet found in dist/assets');

      for (const mod of modules) {
        const page = chapterPage(mod, `../../assets/${css}`);

        // A chapter that rendered to a shell is worse than one that failed, because it ships. The
        // shortest real page is around 6 KB; anything near the template's own size means the data
        // did not arrive.
        if (page.length < 4000) {
          throw new Error(`prerender: ${mod.id} produced only ${page.length} bytes`);
        }
        if (!page.includes(mod.keyInsight.slice(0, 40))) {
          throw new Error(`prerender: ${mod.id} is missing its own content`);
        }

        const dir = join(dist, 'module', mod.id);
        mkdirSync(dir, { recursive: true });
        writeFileSync(join(dir, 'index.html'), page);
      }

      // Inside <noscript>, so a reader with JavaScript never sees it flash before React mounts.
      const indexPath = join(dist, 'index.html');
      const html = readFileSync(indexPath, 'utf8');
      const target = '<div id="root"></div>';
      if (!html.includes(target)) {
        throw new Error('prerender: index.html no longer contains the root div to inject beside');
      }

      writeFileSync(indexPath, html.replace(target, `${target}\n    ${chapterIndex()}`));

      console.log(`prerendered ${modules.length} chapters and the no-JS index`);
    },
  };
}

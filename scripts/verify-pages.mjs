import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname } from 'node:path';

/**
 * Serve `dist/` the way GitHub Pages serves a project site, and drive a real browser over it.
 *
 * A base-path mistake is the one deployment failure this project can have that is completely
 * invisible beforehand: `npm run preview` serves from the root, so it passes whatever the base is
 * set to, and the first evidence is a blank page on the live URL. So this asks the artefact itself
 * where it thinks it lives — the base is read out of the built `index.html`, not passed in — mounts
 * it there, and checks that every layer resolves: the entry chunk, the lazily-loaded chapter, a
 * lab chunk under that, the prerendered static pages, and the files copied from `public/`.
 *
 * Run against the artefact that is about to ship:
 *
 *     npm run build && npm run verify:pages
 *
 * The Pages workflow runs it between building and uploading, so a broken base path fails the deploy
 * rather than publishing a white screen.
 */

const PORT = 4181;
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain',
  '.json': 'application/json',
};

/** Where the build thinks it will be served from, taken from the shell's own script tag. */
async function builtBase() {
  const html = await readFile('dist/index.html', 'utf8');
  const src = html.match(/<script[^>]+src="([^"]+)"/)?.[1];
  if (!src) throw new Error('dist/index.html has no module script — is dist/ a real build?');
  // `/repo/assets/index-hash.js` → `/repo/`; `/assets/index-hash.js` → `/`.
  const base = src.slice(0, src.indexOf('assets/'));
  return base.startsWith('/') ? base : `/${base}`;
}

const base = await builtBase();
const outside = [];
const notFound = [];

/**
 * If the caller says which base it meant, hold the build to it.
 *
 * Without this the script only proves the artefact is internally consistent under whatever base it
 * happens to carry — which is the failure it exists for, but not the only one. CI knows the base it
 * asked for, so it can also catch a build that quietly ignored it.
 */
const intended = process.env.VITE_BASE;
if (intended && intended !== base) {
  console.error(`built for ${base}, but VITE_BASE asked for ${intended}`);
  process.exit(1);
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');

  if (!url.pathname.startsWith(base)) {
    // The failure this whole script exists for: an asset asked for at the domain root.
    outside.push(url.pathname);
    res.writeHead(404).end();
    return;
  }

  let file = join('dist', decodeURIComponent(url.pathname.slice(base.length)));
  try {
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    notFound.push(url.pathname);
    res.writeHead(404).end();
  }
});

await new Promise(resolve => server.listen(PORT, resolve));

const browser = await chromium.launch();
const page = await browser.newPage();
const errors = [];
page.on('pageerror', e => errors.push(`page error: ${e.message}`));
page.on('requestfailed', r => errors.push(`request failed: ${r.url()}`));

const root = `http://localhost:${PORT}${base}`;
const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), detail });

try {
  // The shell, its fonts and the entry chunk.
  await page.goto(root, { waitUntil: 'networkidle' });
  check('landing page mounts', await page.getByRole('heading', { level: 1 }).first().isVisible());
  const tiles = await page.locator('#curriculum a[href*="module/"]').count();
  check('figure 1 has all ten chapters', tiles === 10, `${tiles} tiles`);

  // A chapter, through the hash route: the chapter template is its own chunk.
  await page.goto(`${root}#/module/td`, { waitUntil: 'networkidle' });
  await page.getByRole('dialog').waitFor({ timeout: 15000 });
  const title = await page.locator('#module-detail-title').innerText();
  check('a chapter opens', title === 'Temporal-Difference Learning', title);

  // A lab, which is a chunk below that one.
  await page.getByRole('tab', { name: /interactive labs/i }).click();
  await page.getByText('Loading lab').first().waitFor({ state: 'hidden' }).catch(() => {});
  const labs = await page.locator('figure.lab-figure').count();
  check('its labs load', labs > 0, `${labs} figures`);

  // KaTeX, which is the deferred 260 kB chunk plus the CDN stylesheet.
  await page.getByRole('tab', { name: /theory/i }).click();
  await page.locator('figure.equation').first().scrollIntoViewIfNeeded();
  await page.locator('.katex').first().waitFor({ timeout: 20000 });
  check('an equation typesets', true);

  // The prerendered chapter pages, which Pages serves as real URLs and which carry their own CSS.
  await page.goto(`${root}module/td/`, { waitUntil: 'networkidle' });
  check('a prerendered chapter serves', (await page.locator('h1').innerText()).length > 0);
  const paper = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  check('and is styled', paper === 'rgb(250, 246, 238)', paper);

  // Everything copied from `public/`.
  for (const file of ['og.png', 'robots.txt', '.nojekyll']) {
    const status = (await page.request.get(`${root}${file}`)).status();
    check(`${file} is published`, status === 200, String(status));
  }
} finally {
  await browser.close();
  server.close();
}

check('nothing asked for a path outside the base', outside.length === 0, outside.join(', '));
check('nothing 404ed', notFound.length === 0, notFound.join(', '));
check('no page errors', errors.length === 0, errors.join(', '));

console.log(`served from ${base}\n`);
for (const { name, ok, detail } of checks) {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${detail && !ok ? ` — ${detail}` : ''}`);
}

const failed = checks.filter(c => !c.ok);
console.log(failed.length ? `\n${failed.length} failed` : '\nall good');
process.exit(failed.length ? 1 : 0);

import { readFileSync, writeFileSync } from 'node:fs';

/**
 * Rebuilds the favicon from the palette rather than from memory.
 *
 * It is the gridworld in miniature — nine plates on a diagonal ramp, coldest at the bottom left
 * where the agent starts and hottest at the top right where the goal is — and its colours had been
 * an earlier draft of the heat ramp since before the values were settled. Reading them out of
 * `index.css` is the only way it stays right through the next change.
 */

const css = readFileSync('src/index.css', 'utf8');

function token(name) {
  const match = css.match(new RegExp(`^\\s*--${name}:\\s*(#[0-9a-fA-F]{6});`, 'm'));
  if (!match) throw new Error(`token --${name} not found`);
  return match[1];
}

const paper = token('paper');
const sunk = token('paper-sunk');
const heat = [1, 2, 3, 4].map(i => token(`heat-${i}`));

// Reading order, top row first. The diagonal runs cold at bottom-left to hot at top-right, which
// is the way the real map runs.
const plates = [
  heat[1], heat[2], heat[3],
  heat[0], heat[1], heat[2],
  sunk,    heat[0], heat[1],
];

const rects = plates
  .map((fill, i) => {
    const x = 4 + (i % 3) * 8;
    const y = 4 + Math.floor(i / 3) * 8;
    return `%3Crect x='${x}' y='${y}' width='7' height='7' rx='1.5' fill='${fill.replace('#', '%23')}'/%3E`;
  })
  .join('');

const svg =
  `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E` +
  `%3Crect width='32' height='32' rx='7' fill='${paper.replace('#', '%23')}'/%3E` +
  rects +
  `%3C/svg%3E`;

let html = readFileSync('index.html', 'utf8');

html = html.replace(/href="data:image\/svg\+xml,[^"]*"/, `href="${svg}"`);
html = html.replace(
  /<meta name="theme-color" content="#[0-9a-fA-F]{6}" \/>/,
  `<meta name="theme-color" content="${paper}" />`
);

writeFileSync('index.html', html);
console.log(`favicon rebuilt from the palette: ${paper} ground, ${plates.length} plates`);

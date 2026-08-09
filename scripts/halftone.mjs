/**
 * Prints the two screen tiles as CSS `background-image` data URIs.
 *
 *   node scripts/halftone.mjs        # then paste the output into index.css
 *
 * A 6px cell with two dots on the 45-degree stagger, at 1.5,1.5 and 4.5,4.5. Only the two dense
 * plates are screened; the pale ones carry too little tone to hold a dot and screening them would
 * double the contrast problem for no gain.
 *
 * The wrapped copies are the part that is easy to get wrong. At r = 2.7 a dot centred at 1.5,1.5
 * reaches -1.2, so it crosses the cell's left and top edges — and a repeating background does not
 * continue a shape into the next tile. Without the eight translates the dots render clipped, and the
 * screen reads as a grid of quarter-circles rather than as a screen.
 *
 * Generated rather than typed for the same reason: eight coordinates per plate, by hand, twice.
 */

const CELL = 6;
const DOTS = [
  [1.5, 1.5],
  [4.5, 4.5],
];

const PLATES = [
  { step: 3, radius: 2.1 },
  { step: 4, radius: 2.7 },
];

const GROUND = '#faf6ee';
const INK = '#d66535';

/** Every translate of a dot that can reach into the cell, including the cell itself. */
function wrapped([x, y], radius) {
  const out = [];
  for (const dx of [-CELL, 0, CELL]) {
    for (const dy of [-CELL, 0, CELL]) {
      const cx = x + dx;
      const cy = y + dy;
      // Keep it only if its bounding box overlaps the cell at all.
      if (cx + radius > 0 && cx - radius < CELL && cy + radius > 0 && cy - radius < CELL) {
        out.push([cx, cy]);
      }
    }
  }
  return out;
}

for (const { step, radius } of PLATES) {
  const circles = DOTS.flatMap(dot => wrapped(dot, radius))
    .map(([cx, cy]) => `<circle cx='${cx}' cy='${cy}' r='${radius}'/>`)
    .join('');

  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='${CELL}' height='${CELL}'>` +
    `<rect width='${CELL}' height='${CELL}' fill='${GROUND}'/>` +
    `<g fill='${INK}'>${circles}</g>` +
    `</svg>`;

  // Only the characters CSS and the URL grammar actually object to.
  const encoded = svg.replace(/</g, '%3C').replace(/>/g, '%3E').replace(/#/g, '%23');

  console.log(`/* step ${step}: r ${radius}, ${circles.match(/<circle/g).length} dots with wraps */`);
  console.log(`  .gw-tile[data-step='${step}'] {`);
  console.log(`    background-image: url("data:image/svg+xml,${encoded}");`);
  console.log(`  }\n`);
}

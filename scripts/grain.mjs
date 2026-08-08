import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

/**
 * Bakes the paper grain to a seamlessly tiling 180×180 PNG.
 *
 * The grain is one fine-noise layer over the whole page at 7% multiply. It is generated from
 * `feTurbulence` once, here, and shipped as an asset — a live SVG filter stretched across the
 * viewport is a repaint on every scroll, for a texture that never changes.
 *
 *   node scripts/grain.mjs
 *
 * Two things make it work, and both are easy to leave out:
 *
 * `stitchTiles="stitch"` is what makes the tile seamless. Without it the noise function is sampled
 * from an infinite field and the tile's edges do not meet their opposite sides, which reads as a
 * grid of faint seams at 180px intervals — a rendering bug, not paper.
 *
 * The bit depth is what makes it small, and why it is 1 is worked through on `greyscalePng` below.
 */

const SIZE = 180;

/**
 * A 1-bit greyscale PNG, encoded by hand.
 *
 * The depth is forced by arithmetic, not taste. Fractal noise is close to incompressible — measured,
 * deflate lands within 10% of the entropy bound at every depth — so a 180×180 tile costs about
 * `32400 × bits / 8` bytes whatever you do to it. At 8 bits that is 16.5 KB, at 2 bits 9.3 KB, and
 * only 1 bit fits the 6 KB budget the brief sets alongside the 180×180 size.
 *
 * It is also the right answer rather than a concession. The layer composites at 7%, so a pixel is
 * either untouched or darkened by 7% — an even, very fine stochastic screen, which is what grain in
 * print actually is. Canvas only hands back RGBA, and an RGBA envelope around one channel is four
 * times the data for no extra information; that is what put the first attempt at 24 KB.
 */
function greyscalePng(pixels, size, threshold) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });

  const crc32 = buffer => {
    let c = 0xffffffff;
    for (const byte of buffer) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };

  const chunk = (type, data) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 1; // bit depth: two levels, packed eight to a byte
  ihdr[9] = 0; // colour type 0: greyscale
  // 10-12: compression, filter and interlace methods, all zero.

  // Filter type 0 on every row. Noise has nothing for Sub or Paeth to predict, and a wrong filter
  // adds entropy rather than removing it.
  const stride = Math.ceil(size / 8);
  const raw = Buffer.alloc(size * (stride + 1));
  for (let y = 0; y < size; y++) {
    const row = y * (stride + 1);
    raw[row] = 0;
    for (let x = 0; x < size; x++) {
      // 1 is white, and white is where the grain leaves the paper alone.
      if (pixels[y * size + x] >= threshold) raw[row + 1 + (x >> 3)] |= 0x80 >> (x & 7);
    }
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: SIZE, height: SIZE }, deviceScaleFactor: 1 });

const luminance = await page.evaluate(
  async ({ size }) => {
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
        <filter id="g" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3"
                        stitchTiles="stitch" result="n"/>
          <feColorMatrix type="saturate" values="0"/>
        </filter>
        <rect width="100%" height="100%" filter="url(#g)"/>
      </svg>`;

    const image = new Image();
    image.src = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
    await image.decode();

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    // Flatten onto white before reading. feTurbulence writes noise into alpha as well as into the
    // colour channels, and getImageData hands back unpremultiplied colour — so reading the red
    // channel off a transparent canvas returns a nearly uniform mid-grey and throws away most of
    // the noise. The first attempt at this produced a 0.1 KB tile, which is what that looks like.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(image, 0, 0);

    // Already desaturated, so one channel carries the whole value.
    return [...ctx.getImageData(0, 0, size, size).data].filter((_, i) => i % 4 === 0);
  },
  { size: SIZE }
);

/**
 * Split at the distribution's own median rather than at 128.
 *
 * Turbulence carries noise in alpha as well as in colour, so flattening it onto white lands the
 * whole distribution somewhere in the upper half — mine sits around 190. A fixed midpoint threshold
 * therefore marks every pixel white and produces a blank tile, which is what the first two attempts
 * did. The median splits it evenly wherever the filter happens to put it.
 */
const sorted = [...luminance].sort((a, b) => a - b);
const median = sorted[sorted.length >> 1];
const spread = sorted[sorted.length - 1] - sorted[0];

const png = greyscalePng(Uint8Array.from(luminance), SIZE, median);
writeFileSync('src/assets/grain.png', png);

const ink = luminance.filter(v => v < median).length;
const share = ((ink / luminance.length) * 100).toFixed(1);

console.log(`wrote src/assets/grain.png — ${SIZE}×${SIZE}, ${(png.length / 1024).toFixed(1)} KB`);
console.log(`split at ${median}, spread ${spread}, ${share}% of pixels carry ink`);

if (png.length > 6 * 1024) {
  console.error('over the 6 KB budget');
  process.exitCode = 1;
}
// A filter that silently did not run leaves a flat field, which costs nothing and shows nothing.
if (spread < 24) {
  console.error('the tile is nearly uniform — the filter did not take');
  process.exitCode = 1;
}

await browser.close();

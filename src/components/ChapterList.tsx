import { modules } from '../data/curriculum';
import {
  CHAPTER_TILES,
  GOAL,
  chapterAt,
  isWall,
  tileCoords,
  tileRows,
  valueFrom,
} from '../data/grid';
import { labCount } from './labRegistry';
import { heatStep } from '../utils/palette';

/**
 * Figure 1 below 640px: the course as a map, then the course as a list.
 *
 * The grid is abandoned rather than shrunk. Forty tap targets on a phone is not a goal — at 375px a
 * tile is 38px wide, which cannot hold a chapter slug, cannot hold a value, and cannot be pointed at
 * precisely enough for hovering to re-root anything. Everything the grid does on a desktop depends on
 * a pointer that can rest on one tile at a time.
 *
 * So the map stays as a picture, drawn from the same value function so it is still true, and the
 * chapters become a set list: mono number, serif title, sans blurb, hairlines between. That is a
 * better reading experience than a squeezed grid, and it is the same content — the blurb here is the
 * blurb the detail panel shows on a desktop.
 */

const MODULE_BY_ID = new Map(modules.map(mod => [mod.id, mod]));

/** Heat rooted at the goal, exactly as the grid renders it before anyone points at anything. */
const VALUES = valueFrom(GOAL);

/**
 * The map's geometry, in SVG user units: a 19-unit tile on a 20-unit pitch, so the 1-unit gutter
 * matches the grid's 5px gap at the size this actually renders.
 */
const CELL = 19;
const PITCH = 20;
const MAP = {
  width: 8 * PITCH - (PITCH - CELL),
  height: 5 * PITCH - (PITCH - CELL),
};

export default function ChapterList() {
  return (
    <>
      <figure>
        <figcaption className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1 border-b border-rule pb-3 mb-5">
          <span className="t-caption">fig. 1 — the course, as a map</span>
          <span className="t-caption">value estimated from the frontier</span>
        </figcaption>

        <svg
          viewBox={`0 0 ${MAP.width} ${MAP.height}`}
          className="gw-map w-full max-w-[280px]"
          role="img"
          aria-label="The ten chapters as tiles on an eight by five grid, tinted by how far each one is from the end of the course."
        >
          {tileRows()
            .flat()
            .map(tile => {
              const { col, row } = tileCoords(tile);
              const wall = isWall(tile);
              return (
                <rect
                  key={tile}
                  x={col * PITCH}
                  y={row * PITCH}
                  width={CELL}
                  height={CELL}
                  rx={2}
                  fill={wall ? 'var(--wall)' : `var(--heat-${heatStep(VALUES.get(tile) ?? 0)})`}
                  /* The chapters are ringed even though nothing is labelled. Without that the map
                     shows a gradient across a room rather than where the ten chapters sit in it,
                     which is the one thing it is here to say. */
                  className={chapterAt(tile) ? 'gw-map-chapter' : undefined}
                />
              );
            })}
        </svg>
      </figure>

      <ol className="mt-11 border-t border-rule list-none">
        {CHAPTER_TILES.map((chapter, index) => {
          const mod = MODULE_BY_ID.get(chapter.id);
          if (!mod) return null;

          const labs = labCount(chapter.id);
          return (
            <li key={chapter.id} className="border-b border-rule">
              {/* The whole row is the anchor, and carries no aria-label: the accessible name is the
                  number, the title and the blurb, which is what a reader would want read out before
                  deciding. An aria-label here would be tidier and would silence the blurb. */}
              <a href={`#/module/${chapter.id}`} className="gw-list-item block py-5">
                <span className="t-caption block mb-2">
                  chapter {String(index + 1).padStart(2, '0')} ·{' '}
                  {labs === 1 ? '1 lab' : `${labs} labs`}
                </span>
                <h3 className="t-h3 mb-1">{mod.title}</h3>
                <p className="t-body text-ink-soft">{mod.blurb}</p>
              </a>
            </li>
          );
        })}
      </ol>
    </>
  );
}

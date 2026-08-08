import { GOAL, chapterAt, isWall, tileCoords, tileRows, valueFrom, type TileKey } from '../data/grid';
import { heatStep } from '../utils/palette';

/**
 * Figure 1 as a picture, and — at the end of a chapter — as a way out of it.
 *
 * Three places need one: the phone, where the grid is abandoned because forty tap targets is not a
 * goal; the module dialog, where it says where in the course the reader currently is; and the
 * prerendered pages. All want the same thing — the real value function, the real walls, no labels
 * and no values — so it is one component and the map cannot drift from the map.
 *
 * The proportions are the grid's own, not squares. A tile on the landing page is about 115 by 56,
 * and a mini-map made of squares is a different room; a reader should recognise this as the thing
 * they were just looking at.
 */

/** 40% of the rendered grid: a 115x56 tile on a 4px gap, rounded to whole user units. */
const CELL = { width: 46, height: 22 };
const GAP = 2;

const MAP = {
  width: 8 * CELL.width + 7 * GAP,
  height: 5 * CELL.height + 4 * GAP,
};

/** Rooted at the goal, exactly as the grid renders before anyone points at anything. */
const VALUES = valueFrom(GOAL);

export interface MiniMapLink {
  tile: TileKey;
  href: string;
  /** Announced in full, since the map itself carries no labels. */
  label: string;
}

interface Props {
  /** The tile to ring, if the map is standing in for a place the reader is. */
  ringed?: TileKey;
  /**
   * Tiles that are a way somewhere. Given these, the map stops being an image and becomes a small
   * piece of navigation, which changes how it has to be announced — see the role below.
   */
  links?: readonly MiniMapLink[];
  /** What the map is being used to say, since it carries no labels of its own. */
  label: string;
  className?: string;
}

function position(tile: TileKey) {
  const { col, row } = tileCoords(tile);
  return {
    x: col * (CELL.width + GAP),
    y: row * (CELL.height + GAP),
    width: CELL.width,
    height: CELL.height,
  };
}

export default function GridMiniMap({ ringed, links, label, className }: Props) {
  const interactive = links !== undefined && links.length > 0;

  return (
    <svg
      viewBox={`0 0 ${MAP.width} ${MAP.height}`}
      className={className}
      /**
       * `role="img"` makes everything inside presentational, which is right for a picture and wrong
       * the moment the picture contains links — they would be announced by nothing. A map with a way
       * out of it is a group of links that happens to be drawn.
       */
      role={interactive ? 'group' : 'img'}
      aria-label={label}
    >
      {tileRows()
        .flat()
        .map(tile => {
          const wall = isWall(tile);

          return (
            <rect
              key={tile}
              {...position(tile)}
              rx={2}
              fill={wall ? 'var(--wall)' : `var(--heat-${heatStep(VALUES.get(tile) ?? 0)})`}
              /* The chapters keep a hairline even though nothing is labelled: without it the map
                 shows a gradient across a room rather than where the ten chapters sit in it, which
                 is the one thing it is here to say. The ringed tile takes the same 1.5px ink ring a
                 selected tile takes on the grid itself. */
              className={
                tile === ringed ? 'gw-map-here' : chapterAt(tile) ? 'gw-map-chapter' : undefined
              }
            />
          );
        })}

      {/* Drawn last so they sit above every plate, and transparent so the plate still shows. */}
      {links?.map(link => (
        <a key={link.tile} href={link.href} aria-label={link.label} className="gw-map-link">
          <rect {...position(link.tile)} rx={2} fill="transparent" />
        </a>
      ))}
    </svg>
  );
}

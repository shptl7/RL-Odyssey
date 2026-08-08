import { GOAL, chapterAt, isWall, tileCoords, tileRows, valueFrom, type TileKey } from '../data/grid';
import { heatStep } from '../utils/palette';

/**
 * Figure 1 as a picture rather than a control.
 *
 * Two places need one: the phone, where the grid is abandoned because forty tap targets is not a
 * goal, and the module dialog, where it says where in the course the reader currently is. Both want
 * the same thing — the real value function, the real walls, no labels and no values — so it is one
 * component and the map cannot drift from the map.
 *
 * The proportions are the grid's own, not squares. A tile on the landing page is about 115 by 56,
 * and a mini-map made of squares is a different room; a reader should recognise this as the thing
 * they were just looking at.
 */

/** 40% of the rendered grid: a 115x56 tile on a 5px gap, rounded to whole user units. */
const CELL = { width: 46, height: 22 };
const GAP = 2;

const MAP = {
  width: 8 * CELL.width + 7 * GAP,
  height: 5 * CELL.height + 4 * GAP,
};

/** Rooted at the goal, exactly as the grid renders before anyone points at anything. */
const VALUES = valueFrom(GOAL);

interface Props {
  /** The tile to ring, if the map is standing in for a place the reader is. */
  ringed?: TileKey;
  /** What the map is being used to say, since it carries no labels of its own. */
  label: string;
  className?: string;
}

export default function GridMiniMap({ ringed, label, className }: Props) {
  return (
    <svg
      viewBox={`0 0 ${MAP.width} ${MAP.height}`}
      className={className}
      role="img"
      aria-label={label}
    >
      {tileRows()
        .flat()
        .map(tile => {
          const { col, row } = tileCoords(tile);
          const wall = isWall(tile);
          const isRinged = tile === ringed;

          return (
            <rect
              key={tile}
              x={col * (CELL.width + GAP)}
              y={row * (CELL.height + GAP)}
              width={CELL.width}
              height={CELL.height}
              rx={2}
              fill={wall ? 'var(--wall)' : `var(--heat-${heatStep(VALUES.get(tile) ?? 0)})`}
              /* The chapters keep a hairline even though nothing is labelled: without it the map
                 shows a gradient across a room rather than where the ten chapters sit in it, which
                 is the one thing it is here to say. The ringed tile takes the same 1.5px ink ring a
                 selected tile takes on the grid itself. */
              className={
                isRinged ? 'gw-map-here' : chapterAt(tile) ? 'gw-map-chapter' : undefined
              }
            />
          );
        })}
    </svg>
  );
}

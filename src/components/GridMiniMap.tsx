import type { TileKey } from '../data/grid';
import { MINI_MAP, miniMapCells, miniMapPosition } from '../utils/miniMap';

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

export default function GridMiniMap({ ringed, links, label, className }: Props) {
  const interactive = links !== undefined && links.length > 0;

  return (
    <svg
      viewBox={`0 0 ${MINI_MAP.width} ${MINI_MAP.height}`}
      className={className}
      /**
       * `role="img"` makes everything inside presentational, which is right for a picture and wrong
       * the moment the picture contains links — they would be announced by nothing. A map with a way
       * out of it is a group of links that happens to be drawn.
       */
      role={interactive ? 'group' : 'img'}
      aria-label={label}
    >
      {miniMapCells(ringed).map(cell => (
        <rect
          key={cell.tile}
          x={cell.x}
          y={cell.y}
          width={cell.width}
          height={cell.height}
          rx={MINI_MAP.radius}
          fill={cell.fill}
          className={cell.className}
        />
      ))}

      {/* Drawn last so they sit above every plate, and transparent so the plate still shows. */}
      {links?.map(link => (
        <a key={link.tile} href={link.href} aria-label={link.label} className="gw-map-link">
          <rect {...miniMapPosition(link.tile)} rx={MINI_MAP.radius} fill="transparent" />
        </a>
      ))}
    </svg>
  );
}

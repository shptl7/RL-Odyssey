import { GOAL, chapterAt, isWall, tileCoords, tileRows, valueFrom, type TileKey } from '../data/grid';
import { heatStep } from './palette';

/**
 * The mini-map's geometry and plates, as data.
 *
 * `GridMiniMap` draws this in JSX and `scripts/prerender.ts` writes it as a string, because a page
 * built in Node has no React to render with. Both read from here rather than each knowing where a
 * tile goes — the alternative is the same 8x5 arithmetic written twice, and a map that can disagree
 * with itself about where chapter seven is.
 *
 * Everything here is derived from `grid.ts`, so moving a chapter still moves it everywhere at once.
 */

/** 40% of the rendered grid: a 115x56 tile on a 4px gap, rounded to whole user units. */
const CELL = { width: 46, height: 22 };
const GAP = 2;

export const MINI_MAP = {
  width: 8 * CELL.width + 7 * GAP,
  height: 5 * CELL.height + 4 * GAP,
  radius: 2,
};

/** Rooted at the goal, exactly as the grid renders before anyone points at anything. */
const VALUES = valueFrom(GOAL);

export interface MiniMapCell {
  tile: TileKey;
  x: number;
  y: number;
  width: number;
  height: number;
  /** A CSS variable, so the plates track the palette rather than copying it. */
  fill: string;
  /**
   * The chapters keep a hairline even though nothing is labelled: without it the map shows a
   * gradient across a room rather than where the ten chapters sit in it, which is the one thing it
   * is here to say. The ringed tile takes the ink ring a selected tile takes on the grid itself.
   */
  className?: string;
}

export function miniMapPosition(tile: TileKey) {
  const { col, row } = tileCoords(tile);
  return {
    x: col * (CELL.width + GAP),
    y: row * (CELL.height + GAP),
    width: CELL.width,
    height: CELL.height,
  };
}

/**
 * The centre of a tile in map coordinates, which is where a route drawn across the map has to turn.
 *
 * In the same space as `miniMapPosition`, so a polyline built from these lands on the plates rather
 * than near them — and because the contact sheet reuses the mini-map's own viewBox rather than
 * inventing a third set of dimensions, one thumbnail and one full-size map cannot disagree about
 * where a tile is.
 */
export function miniMapCentre(tile: TileKey): { x: number; y: number } {
  const at = miniMapPosition(tile);
  return { x: at.x + at.width / 2, y: at.y + at.height / 2 };
}

/** A walk as a polyline's `points` attribute, in map coordinates. */
export function miniMapRoute(tiles: readonly TileKey[]): string {
  return tiles
    .map(tile => {
      const c = miniMapCentre(tile);
      return `${c.x},${c.y}`;
    })
    .join(' ');
}

export function miniMapCells(ringed?: TileKey): MiniMapCell[] {
  return tileRows()
    .flat()
    .map(tile => ({
      tile,
      ...miniMapPosition(tile),
      fill: isWall(tile) ? 'var(--wall)' : `var(--heat-${heatStep(VALUES.get(tile) ?? 0)})`,
      className:
        tile === ringed ? 'gw-map-here' : chapterAt(tile) ? 'gw-map-chapter' : undefined,
    }));
}

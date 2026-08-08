import { describe, expect, it } from 'vitest';
import {
  CHAPTER_TILES,
  GAMMA,
  GOAL,
  GRID,
  GRID_INVARIANTS,
  START,
  WALLS,
  assertGridInvariants,
  chapterAt,
  chapterNumber,
  distancesFrom,
  formatValue,
  isWall,
  neighbours,
  pathBetween,
  tileKey,
  tileRows,
  valueFrom,
  type TileKey,
} from './grid';
import { modules } from './curriculum';

/**
 * The layout invariants are enforced at build time by the Vite plugin in `vite.config.ts`, which
 * calls `assertGridInvariants` on `buildStart`. They are asserted here too, one `it` per invariant,
 * because a build failure says only that something is wrong — this says which property broke and
 * where. The two are not redundant: the plugin is the gate, this is the diagnosis.
 */
describe('the gridworld layout', () => {
  for (const invariant of GRID_INVARIANTS) {
    it(invariant.name, () => {
      expect(invariant.check()).toEqual([]);
    });
  }

  it('passes the assertion the build calls', () => {
    expect(() => assertGridInvariants()).not.toThrow();
  });

  it('carries every curriculum module exactly once, in teaching order', () => {
    // Derived from the curriculum rather than transcribed, so adding or reordering a chapter
    // reddens the suite instead of silently leaving a tile pointing at a module that moved.
    expect(CHAPTER_TILES.map(chapter => chapter.id)).toEqual(modules.map(mod => mod.id));
  });

  it('numbers chapters from one', () => {
    expect(chapterNumber('bandits')).toBe(1);
    expect(chapterNumber('pg')).toBe(CHAPTER_TILES.length);
    expect(chapterAt('2,4')?.id).toBe('bandits');
    expect(chapterAt(START)).toBeUndefined();
    expect(chapterAt(GOAL)).toBeUndefined();
  });
});

describe('the tile graph', () => {
  it('lays out every tile once, in rows', () => {
    const rows = tileRows();
    expect(rows).toHaveLength(GRID.rows);
    for (const row of rows) expect(row).toHaveLength(GRID.cols);
    expect(new Set(rows.flat()).size).toBe(GRID.rows * GRID.cols);
  });

  it('treats walls as impassable rather than merely costly', () => {
    for (const wall of WALLS) {
      expect(isWall(wall)).toBe(true);
      // No walkable tile ever offers a wall as a neighbour, so no search can route through one.
      for (const tile of tileRows().flat()) {
        expect(neighbours(tile)).not.toContain(wall);
      }
    }
  });

  it('never steps diagonally or off the edge', () => {
    expect(neighbours('0,0').sort()).toEqual(['1,0']); // '0,1' is a wall
    expect(neighbours(GOAL).sort()).toEqual(['6,0', '7,1']);
    expect(neighbours('3,1').sort()).toEqual(['2,1', '3,0', '3,2', '4,1'].filter(t => !isWall(t as TileKey)).sort());
  });

  it('reports no distance at all from inside a wall', () => {
    expect(distancesFrom(WALLS[0]).size).toBe(0);
  });

  it('measures graph distance, not straight-line distance', () => {
    const fromGoal = distancesFrom(GOAL);
    expect(fromGoal.get(GOAL)).toBe(0);
    // Manhattan distance from '7,0' to '0,4' is 11, and the walls happen not to lengthen it.
    expect(fromGoal.get(START)).toBe(11);
    // '0,0' is a pocket: the wall at '0,1' seals it from below and the wall at '4,0' breaks the top
    // row, so the only route is a detour down into row 1 and back up at column 1 — nine steps, not
    // the seven a reader counting along the edge would expect.
    expect(fromGoal.get('0,0')).toBe(9);
    expect(distancesFrom(START).get(GOAL)).toBe(fromGoal.get(START));
  });

  it('honours the caller-supplied blocked set without blocking the source', () => {
    const open = distancesFrom('0,0');
    expect(open.get('2,0')).toBe(2);

    const walled = distancesFrom('0,0', new Set(['1,0']));
    // The only other route out of the top-left pocket is down through '0,1' — which is a wall.
    expect(walled.has('2,0')).toBe(false);
    expect(walled.get('0,0')).toBe(0);

    // A source inside the blocked set still searches; otherwise the teaching-order invariant would
    // pass vacuously the moment a chapter was blocked as "later than itself".
    expect(distancesFrom('0,0', new Set(['0,0'])).size).toBe(open.size);
  });
});

describe('the path the agent walks', () => {
  it('returns a route the agent can actually take', () => {
    const path = pathBetween(START, GOAL);
    expect(path[0]).toBe(START);
    expect(path[path.length - 1]).toBe(GOAL);
    // A shortest path has one more tile than it has steps.
    expect(path).toHaveLength(distancesFrom(START).get(GOAL)! + 1);

    for (let i = 0; i < path.length - 1; i++) {
      expect(isWall(path[i]), `${path[i]} is a wall`).toBe(false);
      expect(neighbours(path[i]), `${path[i]} does not touch ${path[i + 1]}`).toContain(path[i + 1]);
    }
  });

  it('detours around a wall rather than through it', () => {
    // '4,0' is a wall, so crossing the top row has to drop into row 1 and come back up.
    const path = pathBetween('3,0', '5,0');
    expect(path).not.toContain('4,0');
    expect(path).toHaveLength(5);
  });

  it('stands still when it is already there', () => {
    expect(pathBetween(GOAL, GOAL)).toEqual([GOAL]);
  });

  it('refuses to route into or out of a wall', () => {
    expect(pathBetween(START, WALLS[0])).toEqual([]);
    expect(pathBetween(WALLS[0], START)).toEqual([]);
  });

  it('is deterministic, so a trail is reproducible', () => {
    expect(pathBetween(START, GOAL)).toEqual(pathBetween(START, GOAL));
  });

  it('reaches every chapter from every other', () => {
    const tiles = CHAPTER_TILES.map(chapter => chapter.tile);
    for (const from of tiles) {
      for (const to of tiles) {
        expect(pathBetween(from, to).length, `${from} cannot reach ${to}`).toBeGreaterThan(0);
      }
    }
  });
});

describe('the value function', () => {
  it('discounts by graph distance', () => {
    const values = valueFrom(GOAL);
    expect(values.get(GOAL)).toBe(1);
    expect(values.get(START)).toBeCloseTo(GAMMA ** 11, 12);
    expect(values.get('6,0')).toBeCloseTo(GAMMA, 12);
  });

  it('re-roots on whichever tile is the source', () => {
    expect(valueFrom(START).get(START)).toBe(1);
    expect(valueFrom('3,2').get('3,2')).toBe(1);
  });

  it('omits walls and anything unreachable rather than calling them zero', () => {
    const values = valueFrom(GOAL);
    for (const wall of WALLS) expect(values.has(wall)).toBe(false);
    // This layout is fully connected, so everything else has a value.
    expect(values.size).toBe(GRID.cols * GRID.rows - WALLS.length);
  });

  it('stays on the ramp at the far corner', () => {
    // Not a law, but the reason gamma is 0.85: at 0.8 the longest path lands on 0.086 and the whole
    // bottom-left of the map falls to heat step 0, which reads as a hole rather than as distance.
    const furthest = Math.min(...valueFrom(GOAL).values());
    expect(furthest).toBeGreaterThan(0.15);
  });

  it('never renders a raw float', () => {
    expect(formatValue(1)).toBe('1.00');
    expect(formatValue(GAMMA ** 11)).toBe('0.17');
    expect(formatValue(0.849999)).toBe('0.85');
    expect(formatValue(undefined)).toBe('—');
    for (const value of valueFrom(GOAL).values()) {
      expect(formatValue(value)).toMatch(/^\d\.\d{2}$/);
    }
  });
});

describe('the tile key', () => {
  it('round-trips through its coordinates', () => {
    for (let row = 0; row < GRID.rows; row++) {
      for (let col = 0; col < GRID.cols; col++) {
        expect(tileKey(col, row)).toBe(`${col},${row}`);
      }
    }
  });
});

/**
 * The syllabus as a discrete state space.
 *
 * Figure 1 is not an illustration of a gridworld — it is one. The ten chapters sit on real tiles in
 * an 8x5 grid with four walls, the heat behind them is a genuine value function computed by BFS from
 * whichever tile is the source, and the agent that walks it in Phase 4 follows a genuine shortest
 * path. Chapters 2, 3 and 4 of the book are therefore demonstrated by the navigation itself.
 *
 * Everything here is pure and dependency-free: it is breadth-first search over forty nodes, which is
 * why the redesign needs no graph library, no layout engine and no chart package.
 *
 * The layout is load-bearing, so four properties of it are checked by `assertGridInvariants` and the
 * Vite plugin in `vite.config.ts` calls that on `buildStart` — moving a chapter into a position that
 * breaks the teaching order, or walling the grid into two components, fails `npm run build` and
 * `npm run dev` rather than shipping a map that quietly lies.
 */

export const GRID = { cols: 8, rows: 5 } as const;

/** `"col,row"`, with row 0 at the top. */
export type TileKey = `${number},${number}`;

export const START: TileKey = '0,4';
export const GOAL: TileKey = '7,0';
export const WALLS: readonly TileKey[] = ['4,0', '0,1', '2,2', '6,3'];

/**
 * The discount. Chosen so that the far corner of a 36-tile room still reads as warm rather than as
 * cold paper: at gamma 0.85 the longest path on this layout is eleven steps, which lands on 0.17 and
 * so on heat step 1 rather than dropping off the ramp entirely.
 */
export const GAMMA = 0.85;

export interface ChapterTile {
  /** Where it sits, `"col,row"`. */
  tile: TileKey;
  /** The module id. Also the slug printed on the tile and the anchor's target. */
  id: string;
}

/**
 * Chapters in teaching order. The index is the chapter number, so this array is the single source of
 * both the ordering the invariants check and the `01`..`10` a reader hears.
 *
 * The arrangement is the legible boustrophedon: row 4 left-to-right, up the right edge, row 2
 * right-to-left, up the left edge, row 0 left-to-right. Ruling 5 in the spec records why graph
 * distance from START is a trend here and not an invariant — monotone distance on this grid forces
 * all ten chapters onto successive anti-diagonals, which reads as a scatter.
 *
 *         c0    c1    c2    c3    c4    c5    c6    c7
 *  r0     .     08    .     09    #     10    .    GOAL
 *  r1     #     .     .     .     .     .     .     .
 *  r2     .     07    #     06    .     05    .     .
 *  r3     .     .     .     .     .     .     #     04
 *  r4   START   .     01    .     02    .     03    .
 */
export const CHAPTER_TILES: readonly ChapterTile[] = [
  { tile: '2,4', id: 'bandits' },
  { tile: '4,4', id: 'mdps' },
  { tile: '6,4', id: 'dp' },
  { tile: '7,3', id: 'mc' },
  { tile: '5,2', id: 'td' },
  { tile: '3,2', id: 'planning' },
  { tile: '1,2', id: 'fa' },
  { tile: '1,0', id: 'triad' },
  { tile: '3,0', id: 'traces' },
  { tile: '5,0', id: 'pg' },
];

const WALL_SET: ReadonlySet<string> = new Set(WALLS);
const CHAPTER_BY_TILE: ReadonlyMap<string, ChapterTile> = new Map(
  CHAPTER_TILES.map(chapter => [chapter.tile, chapter])
);

export function tileKey(col: number, row: number): TileKey {
  return `${col},${row}`;
}

export function tileCoords(key: TileKey): { col: number; row: number } {
  const comma = key.indexOf(',');
  return { col: Number(key.slice(0, comma)), row: Number(key.slice(comma + 1)) };
}

export function isWall(key: TileKey): boolean {
  return WALL_SET.has(key);
}

/** The chapter on a tile, or `undefined` for start, goal, walls and the empty tiles between. */
export function chapterAt(key: TileKey): ChapterTile | undefined {
  return CHAPTER_BY_TILE.get(key);
}

/** Chapter number as a reader sees it: 1-based, so `bandits` is chapter 1. */
export function chapterNumber(id: string): number {
  return CHAPTER_TILES.findIndex(chapter => chapter.id === id) + 1;
}

/** Every tile, walls included, as rows of keys — the order the grid is written in the markup. */
export function tileRows(): TileKey[][] {
  return Array.from({ length: GRID.rows }, (_, row) =>
    Array.from({ length: GRID.cols }, (_, col) => tileKey(col, row))
  );
}

/** Orthogonal neighbours that exist and are not walls. Walls are impassable, never merely costly. */
export function neighbours(key: TileKey): TileKey[] {
  const { col, row } = tileCoords(key);
  const candidates: [number, number][] = [
    [col, row - 1],
    [col + 1, row],
    [col, row + 1],
    [col - 1, row],
  ];

  const out: TileKey[] = [];
  for (const [c, r] of candidates) {
    if (c < 0 || c >= GRID.cols || r < 0 || r >= GRID.rows) continue;
    const next = tileKey(c, r);
    if (isWall(next)) continue;
    out.push(next);
  }
  return out;
}

/**
 * Graph distance from `source` to every tile it can reach, walls impassable.
 *
 * `blocked` additionally closes tiles the caller wants treated as impassable for this search only —
 * which is how invariant 1 asks "can chapter n reach chapter n+1 *without* passing through a later
 * chapter". The source itself is never blocked; a search that cannot leave its own square would
 * report the whole grid unreachable and pass the invariant vacuously.
 */
export function distancesFrom(
  source: TileKey,
  blocked: ReadonlySet<string> = new Set()
): Map<TileKey, number> {
  const distance = new Map<TileKey, number>();
  if (isWall(source)) return distance;

  distance.set(source, 0);
  const queue: TileKey[] = [source];

  // Index rather than shift(): shift() on an array is O(n), and while forty nodes would never
  // notice, the same function runs on every pointer move once Phase 4 re-roots on hover.
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    const next = distance.get(current)! + 1;
    for (const neighbour of neighbours(current)) {
      if (distance.has(neighbour) || blocked.has(neighbour)) continue;
      distance.set(neighbour, next);
      queue.push(neighbour);
    }
  }

  return distance;
}

/**
 * A shortest path from `from` to `to`, both ends included, or an empty array if no path exists.
 *
 * This is what the agent walks. It searches from the agent's current tile rather than from START,
 * so a reader who opens Chapter 6 and then Chapter 7 sees the agent cross between them instead of
 * teleporting home and setting out again — the trail that leaves behind is a record of the route the
 * reader actually took through the syllabus.
 *
 * Ties are broken by `neighbours`' order, which makes the route deterministic: the same two tiles
 * always produce the same path, so a trail is reproducible rather than a different scribble each run.
 */
export function pathBetween(from: TileKey, to: TileKey): TileKey[] {
  if (isWall(from) || isWall(to)) return [];
  if (from === to) return [from];

  const cameFrom = new Map<TileKey, TileKey>();
  const seen = new Set<TileKey>([from]);
  const queue: TileKey[] = [from];

  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    for (const neighbour of neighbours(current)) {
      if (seen.has(neighbour)) continue;
      seen.add(neighbour);
      cameFrom.set(neighbour, current);
      queue.push(neighbour);
    }
  }

  if (!cameFrom.has(to)) return [];

  const path: TileKey[] = [to];
  let cursor = to;
  while (cursor !== from) {
    cursor = cameFrom.get(cursor)!;
    path.push(cursor);
  }
  return path.reverse();
}

/**
 * `V(s) = gamma^d(s)` for every tile reachable from `source`. Unreachable tiles are absent from the
 * map rather than present as zero — the difference between "far" and "no path" is the one thing a
 * value function on a walled grid has to keep, and `formatValue` renders the absence as an em dash.
 */
export function valueFrom(source: TileKey): Map<TileKey, number> {
  const values = new Map<TileKey, number>();
  for (const [tile, distance] of distancesFrom(source)) {
    values.set(tile, GAMMA ** distance);
  }
  return values;
}

/** Two decimal places, always. A raw float on a tile is a bug, not a value. */
export function formatValue(value: number | undefined): string {
  return value === undefined ? '—' : value.toFixed(2);
}

/* ------------------------------------------------------------------ *
 * Build-enforced invariants
 * ------------------------------------------------------------------ */

interface Invariant {
  name: string;
  /** The violations found, as sentences. Empty means the invariant holds. */
  check: () => string[];
}

function walkableTiles(): TileKey[] {
  const out: TileKey[] = [];
  for (const row of tileRows()) for (const tile of row) if (!isWall(tile)) out.push(tile);
  return out;
}

/**
 * 1. Teaching order is walkable: chapter n+1 is reachable from chapter n without passing through a
 *    later chapter. START is included as the origin of the first leg, since that is the walk a
 *    reader actually takes. Earlier chapters stay passable — revisiting Chapter 2 on the way to
 *    Chapter 7 is not a violation of anything.
 */
function teachingOrderProblems(): string[] {
  const problems: string[] = [];
  const legs: TileKey[] = [START, ...CHAPTER_TILES.map(chapter => chapter.tile)];

  for (let i = 0; i < legs.length - 1; i++) {
    const from = legs[i];
    const to = legs[i + 1];
    // Everything from this leg's destination onwards is "later"; the destination itself must stay
    // open or nothing would ever be reachable.
    const later = new Set<string>(
      CHAPTER_TILES.slice(i)
        .map(chapter => chapter.tile)
        .filter(tile => tile !== to)
    );

    if (!distancesFrom(from, later).has(to)) {
      problems.push(
        `chapter ${i + 1} at ${to} is unreachable from ${from} without crossing a later chapter`
      );
    }
  }

  return problems;
}

/**
 * 2. Chapters are never orthogonally adjacent. The empty tiles between them are what make the value
 *    gradient legible — two chapters side by side put two step-4 tiles in contact and the ramp
 *    stops reading as distance.
 */
function chapterSpacingProblems(): string[] {
  const problems: string[] = [];
  for (const chapter of CHAPTER_TILES) {
    for (const neighbour of neighbours(chapter.tile)) {
      const other = chapterAt(neighbour);
      // Report each pair once, in placement order.
      if (other && chapterNumber(other.id) > chapterNumber(chapter.id)) {
        problems.push(`${chapter.id} at ${chapter.tile} touches ${other.id} at ${other.tile}`);
      }
    }
  }
  return problems;
}

/** 3. Walls never disconnect the graph: every non-wall tile is reachable from every other. */
function connectivityProblems(): string[] {
  const walkable = walkableTiles();
  if (walkable.length === 0) return ['every tile is a wall'];

  const reached = distancesFrom(walkable[0]);
  const stranded = walkable.filter(tile => !reached.has(tile));
  return stranded.length === 0
    ? []
    : [`${stranded.length} tile(s) unreachable from ${walkable[0]}: ${stranded.join(' ')}`];
}

/** 4. START is a corner and GOAL is the opposite one. */
function cornerProblems(): string[] {
  const problems: string[] = [];
  const expectedStart = tileKey(0, GRID.rows - 1);
  const expectedGoal = tileKey(GRID.cols - 1, 0);

  if (START !== expectedStart) problems.push(`START is ${START}, not the corner ${expectedStart}`);
  if (GOAL !== expectedGoal) problems.push(`GOAL is ${GOAL}, not the corner ${expectedGoal}`);
  return problems;
}

/**
 * 5. Not in the spec's four, but the same class of mistake: a chapter placed off the grid, on a
 *    wall, or on top of another chapter would break the map without breaking any of the four.
 */
function placementProblems(): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();

  for (const { tile, id } of CHAPTER_TILES) {
    const { col, row } = tileCoords(tile);
    if (!Number.isInteger(col) || !Number.isInteger(row) || col < 0 || col >= GRID.cols || row < 0 || row >= GRID.rows) {
      problems.push(`${id} at ${tile} is outside the ${GRID.cols}x${GRID.rows} grid`);
    }
    if (isWall(tile)) problems.push(`${id} at ${tile} sits on a wall`);
    if (tile === START || tile === GOAL) problems.push(`${id} at ${tile} sits on start or goal`);
    if (seen.has(tile)) problems.push(`${tile} carries more than one chapter`);
    seen.add(tile);
  }

  return problems;
}

export const GRID_INVARIANTS: readonly Invariant[] = [
  { name: 'teaching order is walkable without crossing a later chapter', check: teachingOrderProblems },
  { name: 'chapters are never orthogonally adjacent', check: chapterSpacingProblems },
  { name: 'walls never disconnect the graph', check: connectivityProblems },
  { name: 'start is a corner and goal is the opposite corner', check: cornerProblems },
  { name: 'every chapter sits on a distinct, walkable, in-bounds tile', check: placementProblems },
];

/**
 * Throws unless the layout holds. Called from a Vite plugin on `buildStart`, so a bad grid fails the
 * build and the dev server rather than rendering a map whose heat means nothing.
 */
export function assertGridInvariants(): void {
  const failures: string[] = [];
  for (const invariant of GRID_INVARIANTS) {
    for (const problem of invariant.check()) {
      failures.push(`${invariant.name}: ${problem}`);
    }
  }

  if (failures.length > 0) {
    throw new Error(
      `gridworld layout is invalid (src/data/grid.ts):\n  - ${failures.join('\n  - ')}`
    );
  }
}

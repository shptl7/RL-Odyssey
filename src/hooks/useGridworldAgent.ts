import { useCallback, useEffect, useRef, useState } from 'react';
import { GAMMA, START, pathBetween, type TileKey } from '../data/grid';
import { prefersReducedMotion } from '../utils/scroll';

/** The agent's step. Exactly 170ms, linear — it is a discrete transition, not an ease. */
export const STEP_MS = 170;

export interface Point {
  x: number;
  y: number;
}

/**
 * The agent that walks Figure 1, and the ink it leaves behind.
 *
 * Two things live here that the rendering component should not have to think about. The first is
 * geometry: the trail is an SVG in the grid's pixel space and the agent is absolutely positioned in
 * it, so both need tile centres measured from the laid-out DOM rather than derived from the data
 * model — the grid is fluid, and a computed centre would drift from the real one at every width.
 * Tiles register themselves and a ResizeObserver re-measures.
 *
 * The second is the walk. The path is BFS from the agent's *current* tile, stepped at 170ms per
 * tile; an in-flight walk is cancelled before a new one starts, so clicking three chapters quickly
 * leaves one agent walking to the third rather than three overlapping schedules fighting over the
 * same position.
 *
 * The trail is kept as one array of tiles per walk rather than one long path. That is what makes a
 * revisited edge read as more visited: the segments composite against each other inside the multiply
 * overlay, so a second crossing genuinely deepens. It also means "walk from the start", which
 * teleports, does not draw a line across the map from wherever the agent happened to be.
 */
/** Same tiles in the same places, to the pixel. Sub-pixel drift is not worth a re-render. */
function sameCentres(a: Map<TileKey, Point>, b: Map<TileKey, Point>): boolean {
  if (a.size !== b.size) return false;
  for (const [tile, point] of b) {
    const was = a.get(tile);
    if (!was || Math.round(was.x) !== Math.round(point.x) || Math.round(was.y) !== Math.round(point.y))
      return false;
  }
  return true;
}

export function useGridworldAgent() {
  const gridElement = useRef<HTMLDivElement | null>(null);
  const tileElements = useRef(new Map<TileKey, HTMLElement>());
  const resizeObserver = useRef<ResizeObserver | null>(null);

  const [centres, setCentres] = useState<Map<TileKey, Point>>(new Map());
  const [size, setSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
  const [agentTile, setAgentTile] = useState<TileKey>(START);
  const [walking, setWalking] = useState(false);
  const [trail, setTrail] = useState<TileKey[][]>([]);
  const [episodes, setEpisodes] = useState<number[]>([]);

  const agentTileRef = useRef<TileKey>(START);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const registerTile = useCallback((tile: TileKey, element: HTMLElement | null) => {
    if (element) tileElements.current.set(tile, element);
    else tileElements.current.delete(tile);
  }, []);

  /**
   * Moves real focus, rather than tracking a "focused" index and hoping the two agree. The roving
   * tabindex and the heat's source both follow from where focus actually is, so this is the only
   * thing the arrow keys need to do.
   */
  const focusTile = useCallback((tile: TileKey) => {
    tileElements.current.get(tile)?.focus();
  }, []);

  /**
   * Centres relative to the grid box. `offsetLeft`/`offsetTop` rather than `getBoundingClientRect`
   * because the rows are unpositioned, so every tile's offset parent is the grid itself — which is
   * the coordinate space the overlay and the agent both live in, and unlike client rects it owes
   * nothing to how far the page happens to be scrolled.
   */
  const measure = useCallback(() => {
    const grid = gridElement.current;
    if (!grid) return;

    const next = new Map<TileKey, Point>();
    for (const [tile, element] of tileElements.current) {
      next.set(tile, {
        x: element.offsetLeft + element.offsetWidth / 2,
        y: element.offsetTop + element.offsetHeight / 2,
      });
    }

    /**
     * Bail if nothing moved. A fresh Map is a fresh identity, so setting it unconditionally
     * re-rendered the grid, the trail and the agent on every observer fire — and the observer fires
     * on each of the three font swaps, none of which move a tile by a whole pixel.
     */
    setCentres(previous => (sameCentres(previous, next) ? previous : next));
    setSize(previous =>
      previous.width === grid.offsetWidth && previous.height === grid.offsetHeight
        ? previous
        : { width: grid.offsetWidth, height: grid.offsetHeight }
    );
  }, []);

  /**
   * A callback ref rather than an object ref plus an effect, because the grid comes and goes: below
   * 640px Figure 1 is a list and there is no grid to measure at all. An effect keyed on `measure`
   * would attach its observer once, on a mount that may not have had a grid, and never attach again
   * when a reader widened the window. This runs on every attach and detach, which is exactly when
   * the answer changes.
   *
   * Refs are attached child-first, so every tile has registered by the time this runs.
   */
  const gridRef = useCallback(
    (node: HTMLDivElement | null) => {
      gridElement.current = node;
      resizeObserver.current?.disconnect();
      resizeObserver.current = null;

      if (!node || typeof ResizeObserver === 'undefined') return;

      // Observing the grid rather than the window catches every reflow that moves a tile, including
      // the one the font swap causes when the self-hosted faces finish loading. A ResizeObserver
      // callback runs after layout, so the offset reads inside it are already paid for.
      const observer = new ResizeObserver(measure);
      observer.observe(node);
      resizeObserver.current = observer;

      /**
       * The first measure waits for the first paint. Calling it here instead — synchronously, in a
       * callback ref, during React's commit — reads `offsetLeft` before the browser has ever laid
       * the page out, which forces it to do the whole thing on the spot: a single 211 ms layout on a
       * throttled profile, inside the script, where it blocks. Two frames later the layout is done
       * and the same reads cost nothing.
       *
       * Nothing visible waits on this. The agent and its trail are the only things that need
       * centres, and at first paint the agent is standing still on the start tile.
       */
      requestAnimationFrame(() => requestAnimationFrame(measure));
    },
    [measure]
  );

  useEffect(() => () => resizeObserver.current?.disconnect(), []);

  const cancelWalk = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => cancelWalk, [cancelWalk]);

  const settle = useCallback((tile: TileKey) => {
    agentTileRef.current = tile;
    setAgentTile(tile);
  }, []);

  /**
   * A walk is an episode, and this is the return it collected.
   *
   * One reward of +1 on arrival, discounted once per step: `G = gamma^steps`. That is not a number
   * invented to make a chart move — it is exactly the value Figure 1 printed on the target tile
   * while the agent stood where it started, under the same gamma. Figure 2 is therefore a record of
   * estimates the reader has already seen, which is the whole reason the curve is driven by real
   * walks rather than by a plausible-looking array of thirty floats.
   */
  const recordEpisode = useCallback((steps: number) => {
    setEpisodes(previous => [...previous, GAMMA ** steps]);
  }, []);

  const walkTo = useCallback(
    (target: TileKey) => {
      cancelWalk();

      const path = pathBetween(agentTileRef.current, target);
      if (path.length < 2) {
        setWalking(false);
        return;
      }

      if (prefersReducedMotion()) {
        // No animation at all: the whole route is laid down and the agent is already there. The
        // reader still gets the information the walk carries — which way it went — without the
        // motion.
        setTrail(segments => [...segments, path]);
        settle(target);
        recordEpisode(path.length - 1);
        setWalking(false);
        return;
      }

      setTrail(segments => [...segments, [path[0]]]);
      setWalking(true);

      let step = 1;
      const advance = () => {
        // Read the tile out before scheduling anything. A state updater is a closure React runs
        // when it renders, not when it is called, and `step` has already been incremented by then —
        // the first cut appended `path[step + 1]` and finished each walk by appending undefined,
        // which silently shortened every segment by a tile at both ends.
        const tile = path[step];

        settle(tile);
        // Appending in step with the agent is what keeps the line under it rather than ahead of it.
        setTrail(segments => {
          const next = segments.slice();
          next[next.length - 1] = [...next[next.length - 1], tile];
          return next;
        });

        step += 1;
        if (step < path.length) {
          timerRef.current = setTimeout(advance, STEP_MS);
        } else {
          timerRef.current = null;
          // Recorded on arrival, not on departure: a walk the reader interrupts by clicking
          // somewhere else never finished, and an episode that did not finish has no return.
          recordEpisode(path.length - 1);
          setWalking(false);
        }
      };

      timerRef.current = setTimeout(advance, STEP_MS);
    },
    [cancelWalk, recordEpisode, settle]
  );

  /** Back to the corner, instantly, with no line drawn across the map to get there. */
  const resetToStart = useCallback(() => {
    cancelWalk();
    setWalking(false);
    settle(START);
  }, [cancelWalk, settle]);

  return {
    gridRef,
    registerTile,
    focusTile,
    centres,
    size,
    agentTile,
    agentPoint: centres.get(agentTile),
    trail,
    episodes,
    walking,
    walkTo,
    resetToStart,
  };
}

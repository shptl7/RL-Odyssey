import { useCallback, useMemo, useState } from 'react';
import { modules } from '../data/curriculum';
import {
  GAMMA,
  GOAL,
  GRID,
  START,
  WALLS,
  chapterAt,
  chapterNumber,
  formatValue,
  isWall,
  tileCoords,
  tileKey,
  tileRows,
  valueFrom,
  type TileKey,
} from '../data/grid';
import { labCount } from './labRegistry';
import { heatStep } from '../utils/palette';
import { useGridworldAgent, type Point } from '../hooks/useGridworldAgent';
import { useMediaQuery } from '../hooks/useMediaQuery';
import ChapterList from './ChapterList';
import { CornerTicks } from './PrintFurniture';
import ChapterPanel from './ChapterPanel';
import RewardCurve from './RewardCurve';
import ContactSheet from './ContactSheet';

/**
 * Below this width Figure 1 stops being a grid. The same number appears in `index.css`, where it
 * ends the mid-range rules that shrink the grid rather than replacing it.
 */
const NARROW = '(max-width: 639px)';

/**
 * Figure 1 — the syllabus as a state space.
 *
 * The ten chapters sit on an 8x5 grid and the tint behind them is a real value function: BFS graph
 * distance from a source tile, discounted at gamma 0.85, bucketed into the five print steps of the
 * heat ramp. Pointing at a tile re-roots that source, so the map answers "how far is everything from
 * here" for any here. Clicking a chapter sends the agent walking to it along a real shortest path,
 * and the ink it leaves behind accumulates for the session.
 *
 * The navigation is therefore a working demonstration of the first three chapters of the book, which
 * is the whole reason it exists rather than a list of cards.
 *
 * One decision the spec leaves ambiguous, resolved here: a click selects a chapter and walks to it,
 * it does not open the chapter. The spec's own page architecture puts a detail panel below the grid
 * that updates "on tile selection", and a click that opened the dialog would mean nothing ever
 * reached that panel. Enter does exactly what a click does, because a keyboard and a mouse must not
 * disagree. The tiles stay genuine anchors, so ctrl-click, middle-click and "open in new tab" still
 * go straight to the chapter — and so does the page with JavaScript unavailable.
 */

const TITLE_BY_ID = new Map(modules.map(mod => [mod.id, mod.title]));
const MODULE_BY_ID = new Map(modules.map(mod => [mod.id, mod]));

/**
 * The lower bound of each heat step, as `heatStep` buckets them. Printed under the swatches so the
 * banding reads as a decision rather than as an artefact of rendering.
 */
const HEAT_THRESHOLDS = ['0.00', '0.15', '0.33', '0.55', '0.80'] as const;

/** What the status line calls the tile the value function is currently rooted at. */
function sourceName(tile: TileKey): string {
  if (tile === GOAL) return 'the frontier';
  if (tile === START) return 'start';

  const chapter = chapterAt(tile);
  if (chapter) return chapter.id;

  const { col, row } = tileCoords(tile);
  return `(${col}, ${row})`;
}

const ARROW_STEPS: Record<string, [number, number]> = {
  ArrowRight: [1, 0],
  ArrowLeft: [-1, 0],
  ArrowDown: [0, 1],
  ArrowUp: [0, -1],
};

interface Props {
  /** Opens a chapter's dialog. The map selects; the panel below it opens. */
  onOpenModule: (id: string) => void;
}

export default function Gridworld({ onOpenModule }: Props) {
  const narrow = useMediaQuery(NARROW);

  const {
    gridRef,
    registerTile,
    focusTile,
    centres,
    size,
    agentPoint,
    trail,
    episodes,
    walkTo,
    resetToStart,
  } = useGridworldAgent();

  // Where the value function is rooted. Hover wins over focus so that reaching for the mouse while
  // a tile is focused does what it looks like it does, and letting go of both falls back to the goal.
  const [hovered, setHovered] = useState<TileKey | null>(null);
  const [focused, setFocused] = useState<TileKey | null>(null);
  const [selected, setSelected] = useState<TileKey | null>(null);

  // The roving tabindex's holder: exactly one tile is in the tab order, and the arrow keys move
  // which one. Forty tab stops in the middle of a page is not navigation, it is an obstacle.
  const [activeTile, setActiveTile] = useState<TileKey>(START);

  const source = hovered ?? focused ?? GOAL;
  const values = useMemo(() => valueFrom(source), [source]);

  const select = useCallback(
    (tile: TileKey) => {
      setSelected(tile);
      walkTo(tile);
    },
    [walkTo]
  );

  const onKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        focusTile(event.key === 'Home' ? START : GOAL);
        return;
      }

      const step = ARROW_STEPS[event.key];
      if (!step) return;

      event.preventDefault();
      const [dCol, dRow] = step;
      let { col, row } = tileCoords(activeTile);

      // Walls are skipped rather than stopped at: an arrow key that sometimes does nothing reads as
      // a broken control, and there is always another tile behind the wall.
      for (;;) {
        col += dCol;
        row += dRow;
        if (col < 0 || col >= GRID.cols || row < 0 || row >= GRID.rows) return;
        const candidate = tileKey(col, row);
        if (!isWall(candidate)) {
          focusTile(candidate);
          return;
        }
      }
    },
    [activeTile, focusTile]
  );

  const selectedChapter = selected ? chapterAt(selected) : undefined;

  return (
    <section id="curriculum" className="px-6 pb-24 scroll-mt-8">
      <div className="max-w-[960px] mx-auto">
        {/* The figure caption does the work a section heading normally would, so the heading itself
            is for structure only — a screen-reader user navigating by heading still finds the
            chapters, and the page does not grow a title the design does not want. */}
        <h2 className="sr-only">Chapters</h2>

        {narrow ? (
          <ChapterList />
        ) : (
          <>
            <figure className="fig-frame">
              <CornerTicks />
              <figcaption className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1 border-b border-rule pb-3 mb-5">
                <span className="t-caption">fig. 1 — the syllabus as a state space</span>
                {/* Not a live region. The heat re-roots on every tile the pointer crosses, and narrating
                    that would bury everything else the reader is trying to hear. */}
                <span className="t-caption">value estimated from {sourceName(source)}</span>
              </figcaption>

              <div
                ref={gridRef}
                role="grid"
                aria-label="Course chapters arranged as a state space"
                aria-rowcount={GRID.rows}
                aria-colcount={GRID.cols}
                className="gw-grid"
                onKeyDown={onKeyDown}
                onMouseLeave={() => setHovered(null)}
                onBlur={event => {
                  if (!event.currentTarget.contains(event.relatedTarget)) setFocused(null);
                }}
              >
                {/**
                 * The overprint layer, and the grid's first child so that tile text — which is
                 * positioned, and later in the document — paints over it rather than under it.
                 *
                 * Multiply rather than a flat translucent coral: 45% coral over five heat steps gives
                 * five muddy pinks, where multiplying darkens each tile in its own hue. The trail then
                 * reads as deep rust where the agent crossed high-value territory and pale tan where it
                 * crossed cold paper, which is information the line would otherwise not carry.
                 *
                 * One pair per walk, not one for the session. The pairs composite against each
                 * other inside this overlay before it blends, so an edge the agent takes twice is
                 * visibly darker than one it takes once.
                 *
                 * Each pair is the plate and its second impression, offset a single pixel — see the
                 * note on `.gw-trail` in index.css for why exactly one.
                 */}
                {size.width > 0 && (
                  <svg
                    className="gw-trail"
                    aria-hidden="true"
                    focusable="false"
                    viewBox={`0 0 ${size.width} ${size.height}`}
                    preserveAspectRatio="none"
                  >
                    {trail.map((segment, index) => {
                      const points = segment
                        .map(tile => centres.get(tile))
                        .filter((point): point is Point => point !== undefined);

                      const at = (dx: number, dy: number) =>
                        points.map(point => `${point.x + dx},${point.y + dy}`).join(' ');

                      return (
                        <g key={index}>
                          <polyline className="gw-trail-ink" points={at(0, 0)} />
                          {/* The second plate, a pixel down and right. Drawn after, so its fringe
                              falls outside the first rather than under it. */}
                          <polyline className="gw-trail-offset" points={at(1, 1)} />
                        </g>
                      );
                    })}
                  </svg>
                )}

                {agentPoint && (
                  <div
                    className="gw-agent"
                    aria-hidden="true"
                    style={{ left: `${agentPoint.x}px`, top: `${agentPoint.y}px` }}
                  />
                )}

                {tileRows().map((row, rowIndex) => (
                  <div
                    key={rowIndex}
                    role="row"
                    aria-rowindex={rowIndex + 1}
                    className="gw-row"
                    /* From the data model rather than the stylesheet, so the grid's shape has one
                       source and a wider course cannot disagree with its own CSS. */
                    style={{ gridTemplateColumns: `repeat(${GRID.cols}, minmax(0, 1fr))` }}
                  >
                    {row.map((tile, colIndex) => {
                      const colIndexAttr = colIndex + 1;
                      const chapter = chapterAt(tile);

                      if (isWall(tile)) {
                        /* Walls are scenery. They carry no value, cannot be walked through and are not
                           a place the reader can go, so they leave the accessibility tree entirely --
                           aria-colindex on the tiles either side keeps the grid's geometry intact
                           despite the gap. */
                        return (
                          <div
                            key={tile}
                            role="gridcell"
                            aria-hidden="true"
                            aria-colindex={colIndexAttr}
                            className="gw-tile gw-tile--wall"
                          >
                            <span>—</span>
                          </div>
                        );
                      }

                      const step = heatStep(values.get(tile) ?? 0);
                      const heat = {
                        backgroundColor: `var(--heat-${step})`,
                        color: `var(--heat-${step}-text)`,
                      };
                      // Focus is the single source of truth for both the roving tabindex and the heat's
                      // root, so every path that moves focus updates both without having to remember to.
                      const shared = {
                        // The chapter ring is drawn only on the cold plate, so the stylesheet has to
                        // know which one this is — an attribute is one selector where a class per
                        // step would be five rules.
                        'data-step': step,
                        tabIndex: tile === activeTile ? 0 : -1,
                        onMouseEnter: () => setHovered(tile),
                        onFocus: () => {
                          setFocused(tile);
                          setActiveTile(tile);
                        },
                      };

                      if (chapter) {
                        const number = String(chapterNumber(chapter.id)).padStart(2, '0');
                        const title = TITLE_BY_ID.get(chapter.id) ?? chapter.id;
                        const labs = labCount(chapter.id);

                        /* A genuine anchor, written in the markup rather than created in JS: keyboard
                           navigable, right-clickable, deep-linkable, and the same URL the dialog has
                           always used. Ruling 1 in the spec records why this, and not prerendering, is
                           how the no-JS requirement is met on a site with one route.

                           The cell wraps the anchor rather than being it. Putting role="gridcell" on the
                           <a> directly is the shorter markup and it silently costs the link role — the
                           primary navigation of the site then announces as forty cells and nothing says
                           any of them go anywhere. */
                        return (
                          <div
                            key={tile}
                            role="gridcell"
                            aria-colindex={colIndexAttr}
                            aria-selected={selected === tile}
                            className="gw-cell"
                          >
                            <a
                              {...shared}
                              ref={element => {
                                registerTile(tile, element);
                              }}
                              href={`#/module/${chapter.id}`}
                              aria-label={`Chapter ${number}, ${title}, ${labs} ${labs === 1 ? 'lab' : 'labs'}`}
                              onClick={event => {
                                // Modified clicks are the reader asking the browser for the URL, not
                                // asking the agent to walk. Those are left alone.
                                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                                event.preventDefault();
                                select(tile);
                              }}
                              className={`gw-tile gw-tile--chapter${selected === tile ? ' gw-tile--selected' : ''}`}
                              style={heat}
                            >
                              {/* The reading order, on the map itself. The value function tells a
                                  reader how far a tile is from the goal, which is not the same
                                  question as what to read next — and the mobile list has carried
                                  "chapter 01" since it was built, so the grid was the odd one out.
                                  Not tinted: the structure ink is blue, and blue fails AA on the two
                                  hottest plates, so the number takes the same paired colour as the
                                  slug beside it. */}
                              <span className="t-tile-label">
                                <span className="gw-tile-number">{number}</span> {chapter.id}
                              </span>
                              <span className="t-tile-value self-end" aria-hidden="true">
                                {formatValue(values.get(tile))}
                              </span>
                            </a>
                          </div>
                        );
                      }

                      return (
                        <div
                          {...shared}
                          key={tile}
                          ref={element => {
                            registerTile(tile, element);
                          }}
                          role="gridcell"
                          aria-colindex={colIndexAttr}
                          className="gw-tile"
                          style={heat}
                        >
                          {/* Only the start is named. The goal is the hottest tile on the map and the
                              caption above already calls it the frontier, so a label there would be the
                              third time the page says the same thing. */}
                          <span className="t-tile-label">{tile === START ? 'start' : ''}</span>
                          <span className="t-tile-value self-end" aria-hidden="true">
                            {formatValue(values.get(tile))}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </figure>

            {/**
             * Legend and parameters.
             *
             * The swatches are labelled with the lower bound of each step rather than with a continuous
             * scale, because the ramp is genuinely discrete — five plates, not a gradient — and a reader
             * who cannot see where the steps fall will read the banding as an artefact.
             */}
            <div className="mt-5 border-t border-rule pt-4 flex flex-wrap items-end justify-between gap-x-11 gap-y-5">
              <div className="flex items-end gap-4">
                <span className="t-caption pb-1">value</span>
                <ul className="flex gap-1 list-none">
                  {HEAT_THRESHOLDS.map((threshold, step) => (
                    <li key={step} className="text-center">
                      {/* The hairline is what makes step 0 exist: its fill is the paper itself, so
                          without an edge the legend shows four swatches and five numbers.

                          `data-step` is what carries the screen onto the two dense swatches. A
                          legend that shows a flat plate where the map shows a screened one is not
                          describing the map. */}
                      <span
                        className="gw-swatch block w-9 h-4 rounded-[4px] border border-rule"
                        data-step={step}
                        style={{ backgroundColor: `var(--heat-${step})` }}
                      />
                      <span className="t-caption block mt-1">{threshold}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
                <span className="t-caption">
                  γ = {GAMMA} · {GRID.cols} × {GRID.rows} tiles · {WALLS.length} walls
                </span>
                <button
                  onClick={resetToStart}
                  className="t-label text-accent-deep underline underline-offset-4 decoration-rule hover:decoration-current transition-colors cursor-pointer"
                >
                  walk from the start
                </button>
              </div>
            </div>

            <ChapterPanel
              chapter={selectedChapter ? MODULE_BY_ID.get(selectedChapter.id) ?? null : null}
              tile={selected}
              onOpen={onOpenModule}
            />

            <RewardCurve episodes={episodes} />

            {/* What each episode did, beside what each episode returned. */}
            <ContactSheet walks={trail} returns={episodes} />
          </>
        )}
      </div>
    </section>
  );
}

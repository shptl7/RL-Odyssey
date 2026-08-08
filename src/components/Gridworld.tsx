import { modules } from '../data/curriculum';
import {
  GOAL,
  GRID,
  START,
  chapterAt,
  chapterNumber,
  formatValue,
  isWall,
  tileRows,
  valueFrom,
  type TileKey,
} from '../data/grid';
import { labCount } from './labRegistry';
import { heatStep } from '../utils/palette';

/**
 * Figure 1 — the syllabus as a state space.
 *
 * The ten chapters sit on an 8x5 grid and the tint behind them is a real value function: BFS graph
 * distance from a source tile, discounted at gamma 0.85, bucketed into the five print steps of the
 * heat ramp. Rooted at the goal it reads as "how far is this chapter from the end of the book",
 * which is a true statement about the curriculum and not a decoration.
 *
 * This phase is deliberately inert. There is no state, no handler and no effect here: the heat is
 * computed once at module scope and the tiles are plain anchors, so the navigation works exactly as
 * a link list before a single byte of interaction is added. Hover re-rooting, selection, the walking
 * agent and the overprint trail arrive in Phase 4 on top of this markup, not instead of it.
 */

const VALUES = valueFrom(GOAL);
const TITLE_BY_ID = new Map(modules.map(mod => [mod.id, mod.title]));

/** The shared tile shell — geometry and the heat step's paired background and text colours. */
function tileStyle(tile: TileKey): React.CSSProperties {
  const step = heatStep(VALUES.get(tile) ?? 0);
  return {
    backgroundColor: `var(--heat-${step})`,
    color: `var(--heat-${step}-text)`,
  };
}

function TileValue({ tile }: { tile: TileKey }) {
  // aria-hidden because announcing forty floats on the way to a chapter is hostile. The number is
  // for the eye; the tile's accessible name carries what a listener actually needs.
  return (
    <span className="t-tile-value self-end" aria-hidden="true">
      {formatValue(VALUES.get(tile))}
    </span>
  );
}

export default function Gridworld() {
  return (
    <section id="curriculum" className="px-6 pb-24 scroll-mt-8">
      <div className="max-w-[960px] mx-auto">
        {/* The figure caption does the work a section heading normally would, so the heading itself
            is for structure only — a screen-reader user navigating by heading still finds the
            chapters, and the page does not grow a title the design does not want. */}
        <h2 className="sr-only">Chapters</h2>

        <figure>
          <figcaption className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1 border-b border-rule pb-3 mb-5">
            <span className="t-caption">fig. 1 — the syllabus as a state space</span>
            {/* Phase 4 re-roots this on hover; rooted at the goal it reads "the frontier". */}
            <span className="t-caption">value estimated from the frontier</span>
          </figcaption>

          <div
            role="grid"
            aria-label="Course chapters arranged as a state space"
            aria-rowcount={GRID.rows}
            aria-colcount={GRID.cols}
            className="gw-grid"
          >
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
                        className="gw-cell"
                      >
                        <a
                          href={`#/module/${chapter.id}`}
                          aria-label={`Chapter ${number}, ${title}, ${labs} ${labs === 1 ? 'lab' : 'labs'}`}
                          className="gw-tile gw-tile--chapter"
                          style={tileStyle(tile)}
                        >
                          <span className="t-tile-label">{chapter.id}</span>
                          <TileValue tile={tile} />
                        </a>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={tile}
                      role="gridcell"
                      aria-colindex={colIndexAttr}
                      className="gw-tile"
                      style={tileStyle(tile)}
                    >
                      {/* Only the start is named. The goal is the hottest tile on the map and the
                          caption above already calls it the frontier, so a label there would be the
                          third time the page says the same thing. */}
                      <span className="t-tile-label">{tile === START ? 'start' : ''}</span>
                      <TileValue tile={tile} />
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </figure>
      </div>
    </section>
  );
}

import { isWall, tileRows, type TileKey } from '../data/grid';
import { MINI_MAP, miniMapPosition, miniMapRoute } from '../utils/miniMap';

/**
 * The session as a printer's contact sheet: every walk, as its own small frame, in the order it was
 * made.
 *
 * Figure 2 plots what each episode returned. This says what each episode *did* — and the two
 * answer different questions, because two walks can return the same number by taking quite
 * different routes. Laid out as a proof sheet rather than a gallery: uniform frames, uniform size,
 * numbered underneath, no cropping and no favourites.
 *
 * The plates are deliberately not the heat ramp. Every frame would carry the identical value field,
 * which is forty tiles of noise repeated a dozen times to say nothing that changes between frames.
 * Walls and stock only, so the ink is the only thing that differs — which is the whole point of
 * putting them side by side.
 */

interface Props {
  /** One entry per walk, oldest first, each the tiles that walk crossed. */
  walks: readonly (readonly TileKey[])[];
  /** The return each completed walk collected. Shorter than `walks` while one is in progress. */
  returns: readonly number[];
}

export default function ContactSheet({ walks, returns }: Props) {
  // A walk of one tile is a click on the tile the agent already occupies; it has no route to show.
  const frames = walks
    .map((tiles, index) => ({ tiles, index }))
    .filter(frame => frame.tiles.length > 1);

  if (frames.length === 0) return null;

  return (
    <figure className="fig-frame mt-16">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1 border-b border-rule pb-3 mb-5">
        <span className="t-caption">fig. 3 — the session, as walked</span>
        <span className="t-caption">
          {frames.length === 1 ? 'one episode' : `${frames.length} episodes`}
        </span>
      </figcaption>

      <ol className="contact-sheet">
        {frames.map(frame => {
          const collected = returns[frame.index];

          return (
            /* Each plate inks in as it is pulled. They arrive one at a time — a walk finishing is
               what adds one — so this is a plain arrival and not a sequence: React keeps the
               existing frames mounted, so only the new one animates. */
            <li key={frame.index} className="contact-frame ink-in">
              <svg
                viewBox={`0 0 ${MINI_MAP.width} ${MINI_MAP.height}`}
                className="contact-plate"
                role="img"
                aria-label={`Episode ${frame.index + 1}, ${frame.tiles.length - 1} steps${
                  collected === undefined ? ', still walking' : `, returning ${collected.toFixed(2)}`
                }`}
              >
                {/* The frame, drawn in the SVG rather than as a CSS border: it has to scale with
                    the viewBox so every plate on the sheet gets the same hairline, whatever width
                    the column happens to give it. */}
                <rect
                  x={0.5}
                  y={0.5}
                  width={MINI_MAP.width - 1}
                  height={MINI_MAP.height - 1}
                  rx={MINI_MAP.radius}
                  fill="none"
                  stroke="var(--rule)"
                />

                {tileRows()
                  .flat()
                  .map(tile => (
                    <rect
                      key={tile}
                      {...miniMapPosition(tile)}
                      rx={MINI_MAP.radius}
                      /* Walls in the hairline ink rather than the wall stock: at a third the size
                         the wall/paper-sunk difference is a smudge, and the walls are the only thing
                         that orients a reader in a plate with no labels on it. */
                      fill={isWall(tile) ? 'var(--rule)' : 'var(--paper-sunk)'}
                    />
                  ))}

                {/* The same two passes Figure 1 lays down, so a thumbnail reads as the same ink. */}
                <g className="contact-trail">
                  <polyline className="gw-trail-ink" points={miniMapRoute(frame.tiles)} />
                  <polyline
                    className="gw-trail-offset"
                    points={miniMapRoute(frame.tiles)}
                    transform="translate(2 2)"
                  />
                </g>
              </svg>

              <p className="t-caption contact-caption" aria-hidden="true">
                {String(frame.index + 1).padStart(2, '0')}
                {collected !== undefined && <span> · {collected.toFixed(2)}</span>}
              </p>
            </li>
          );
        })}
      </ol>
    </figure>
  );
}

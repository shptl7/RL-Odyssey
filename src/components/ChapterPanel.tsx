import type { Module } from '../data/curriculum';
import { chapterNumber, tileCoords, type TileKey } from '../data/grid';
import { labCount } from './labRegistry';

interface Props {
  /** The selected chapter, or `null` when the reader has not picked one yet. */
  chapter: Module | null;
  /** Where that chapter sits on the map, for the breadcrumb. */
  tile: TileKey | null;
  onOpen: (id: string) => void;
}

/**
 * The chapter detail panel — recessed stock under Figure 1, updating on selection.
 *
 * This is the door. Clicking a tile selects a chapter and walks the agent to it; the button here is
 * what opens it. That split is what lets the map stay a map: a click that opened the dialog would
 * hide the walk behind a modal and this panel would never be seen.
 *
 * Live and polite, because selection is the one thing on this figure worth announcing. The heat
 * re-roots on every tile the pointer crosses and says nothing at all.
 */
export default function ChapterPanel({ chapter, tile, onOpen }: Props) {
  const position = tile ? tileCoords(tile) : null;
  const labs = chapter ? labCount(chapter.id) : 0;

  return (
    <div
      aria-live="polite"
      className="mt-5 bg-paper-sunk border border-rule rounded-lg px-6 py-5 min-h-[136px]"
    >
      {chapter && position ? (
        <div className="max-w-[720px]">
          <p className="t-caption mb-3">
            chapter {String(chapterNumber(chapter.id)).padStart(2, '0')} · tile ({position.col},{' '}
            {position.row}) · {labs === 1 ? '1 lab' : `${labs} labs`}
          </p>
          <h3 className="t-h3 mb-2">{chapter.title}</h3>
          <p className="t-body text-ink-soft mb-5">{chapter.blurb}</p>
          <button
            onClick={() => onOpen(chapter.id)}
            className="px-5 py-2.5 rounded-[20px] bg-ink text-paper t-label cursor-pointer hover:bg-accent-deep transition-colors"
          >
            open chapter
          </button>
        </div>
      ) : (
        <div className="max-w-[720px]">
          {/* Direction, not apology. The panel is empty because nothing has been picked, and the
              useful thing to say is what picking does. */}
          <p className="t-caption mb-3">no chapter selected</p>
          <p className="t-body text-ink-soft">
            Point at any tile to re-root the value function on it — the numbers are the discounted
            distance from there. Click a chapter to send the agent walking, and open it from here.
          </p>
        </div>
      )}
    </div>
  );
}

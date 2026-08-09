import { plateFor } from '../data/plates';

/**
 * A chapter's frontispiece: the field its own algorithm produced, screened as a halftone.
 *
 * A real screen, not a picture of one — each cell gets one dot and the dot's radius carries the
 * value, which is how a plate is made and why it reads as ink on paper rather than as a heatmap.
 * The alternative, a filled cell per value, would be a bitmap of the ramp and would collide with
 * Figure 1, which already owns that language.
 *
 * Coral throughout, and permitted: §4 reserves it for data, and every dot here is one.
 */

const CELL = 8;

/**
 * A dot at full value is `CELL / 2` across, so the densest cells just touch their neighbours and
 * read as solid ink rather than as a grid of circles. That is what a screen does at high coverage,
 * and stopping short of it — the first version capped at 3.4 against a 4 cell half-width — is why
 * even the densest plates looked like dotted paper instead of like printing.
 */
const MAX_RADIUS = CELL / 2;

/**
 * Radius alone carries about one useful step of contrast at these sizes; a 30% dot and a 45% dot
 * are the same mark to the eye. Taking the tint from the heat ramp as well gives the plate the
 * range the ramp already has, and stays inside §4 — this is the data ramp, used on data.
 *
 * Step 0 is the paper itself and would be an invisible dot, so the ramp starts at 1 here. A cell
 * with nothing in it draws nothing at all rather than drawing paper on paper.
 */
const TINTS = ['var(--heat-1)', 'var(--heat-2)', 'var(--heat-3)', 'var(--heat-4)'];

interface Props {
  moduleId: string;
  /** Named rather than described, since the field means nothing without knowing what produced it. */
  label: string;
}

export default function ChapterPlate({ moduleId, label }: Props) {
  const field = plateFor(moduleId);
  if (!field || field.length === 0) return null;

  const rows = field.length;
  const columns = field[0].length;
  const width = columns * CELL;
  const height = rows * CELL;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      /* The chapter's frontispiece, soaking in as the chapter opens. It is the first image a reader
         meets and the one place on the site where an arrival is the whole event. */
      className="chapter-plate ink-in"
      role="img"
      aria-label={label}
      /* Left-aligned when it letterboxes: a plate is set against the text column's edge, not
         floated in the middle of it. */
      preserveAspectRatio="xMinYMid meet"
    >
      {field.map((row, r) =>
        row.map((value, c) => {
          // Below a fifth of a pixel the dot is invisible and still costs a node; 40 x 24 of those
          // is a thousand elements the browser paints for nothing.
          const radius = value * MAX_RADIUS;
          if (radius < 0.2) return null;

          // Square-rooted so the low end of the field gets most of the size range. Linear radius
          // spends its first half on differences of area too small to see, which flattened every
          // plate whose values cluster low — and most of them do.
          const scaled = Math.sqrt(value) * MAX_RADIUS;
          const tint = TINTS[Math.min(TINTS.length - 1, Math.floor(value * TINTS.length))];

          return (
            <circle
              key={`${r}-${c}`}
              cx={c * CELL + CELL / 2}
              cy={r * CELL + CELL / 2}
              r={scaled}
              fill={tint}
            />
          );
        })
      )}
    </svg>
  );
}

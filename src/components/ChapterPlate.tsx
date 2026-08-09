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
const MAX_RADIUS = 3.4;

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
      className="chapter-plate"
      role="img"
      aria-label={label}
      preserveAspectRatio="xMidYMid meet"
    >
      {field.map((row, r) =>
        row.map((value, c) => {
          // Below a fifth of a pixel the dot is invisible and still costs a node; 40 x 24 of those
          // is a thousand elements the browser paints for nothing.
          const radius = value * MAX_RADIUS;
          if (radius < 0.2) return null;

          return (
            <circle
              key={`${r}-${c}`}
              cx={c * CELL + CELL / 2}
              cy={r * CELL + CELL / 2}
              r={radius}
              fill="var(--accent)"
            />
          );
        })
      )}
    </svg>
  );
}

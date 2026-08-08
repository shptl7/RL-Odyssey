import type { CanvasSize } from '../hooks/useCanvas';
import { cellKey, isGoal, isWall, type MazeLayout } from '../rl/maze';
import { ACCENT, INK, PAPER_SUNK, WALL, withAlpha } from './palette';

/**
 * Canvas drawing for the two Sutton & Barto ch. 8 maze labs (src/components/DynaMaze.tsx and
 * ModelIsWrong.tsx). Both draw the same picture — grid, walls, a tint over cells the model has
 * learned something about, the goal star, the agent — and previously did it with two copies of
 * the same loop that had quietly drifted apart in padding, agent size and star size. This is a
 * sibling to utils/chart.ts rather than an addition to it: chart.ts is about plotting series on
 * axes, not about grids of cells, and stays React-free and DOM-free the same way chart.ts does.
 *
 * The two labs' canvases are genuinely different sizes (Lab 1 is one wide maze; Lab 2 is two
 * side-by-side panels, so each is physically smaller), and Lab 2 draws its own label in the space
 * above the grid. Everything else — padding, agent radius, star size — is one shared constant:
 * parameterising those too would just re-introduce the drift this module exists to remove.
 */

const PADDING = 16;
const AGENT_RADIUS_FRACTION = 0.3;
const STAR_SIZE_FRACTION = 0.55;
const STAR_BASELINE_FRACTION = 0.72;

export interface MazeDrawOptions {
  /** Vertical space reserved above the grid, e.g. for a label the caller draws itself. */
  topInset?: number;
  /** Fill for cells the model holds a transition for, but that were not backed up this step. */
  modelColor?: string;
  /** Cells to render with `highlightColor` instead of `modelColor` — e.g. this step's planning backups. */
  highlightCells?: ReadonlySet<string>;
  highlightColor?: string;
  agentColor?: string;
}

/** Grid, walls, model tint, goal star, and the agent — everything but a caller's own title text. */
export function drawMaze(
  ctx: CanvasRenderingContext2D,
  size: CanvasSize,
  layout: MazeLayout,
  afterSwitch: boolean,
  modelCells: ReadonlySet<string>,
  agentPosition: readonly [number, number],
  options: MazeDrawOptions = {}
): void {
  // The model tint and this step's backups are the same accent at two strengths, so a learner reads
  // them as one quantity rather than two unrelated colours; the agent is the solid accent, and the
  // goal keeps ink so it stays distinct from everything the agent does.
  const {
    topInset = 0,
    modelColor = withAlpha(ACCENT, 0.12),
    highlightCells,
    highlightColor = withAlpha(ACCENT, 0.4),
    agentColor = ACCENT,
  } = options;

  // cell is sized off a height budget that reserves PADDING, exactly like the width budget below
  // it — but originY, unlike originX, must not centre within that already-shrunk budget: doing so
  // put the padding entirely below the grid whenever height was the binding constraint (every
  // width >= 328px for Lab 1), because availableHeight - cell * rows collapsed to ~0 there. Centre
  // instead within the *full* height available below topInset, mirroring how originX centres
  // within the full size.width — that splits the leftover space evenly above and below the grid.
  const availableHeight = size.height - topInset - PADDING;
  const cell = Math.min((size.width - PADDING) / layout.cols, availableHeight / layout.rows);
  const originX = (size.width - cell * layout.cols) / 2;
  const originY = topInset + (size.height - topInset - cell * layout.rows) / 2;

  for (let r = 0; r < layout.rows; r++) {
    for (let c = 0; c < layout.cols; c++) {
      const x = originX + c * cell;
      const y = originY + r * cell;
      const key = cellKey(r, c);

      if (isWall(layout, r, c, afterSwitch)) ctx.fillStyle = WALL;
      else if (highlightCells?.has(key)) ctx.fillStyle = highlightColor;
      else if (modelCells.has(key)) ctx.fillStyle = modelColor;
      else ctx.fillStyle = PAPER_SUNK;

      ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);

      if (isGoal(layout, r, c)) {
        ctx.fillStyle = INK;
        ctx.font = `${Math.round(cell * STAR_SIZE_FRACTION)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('★', x + cell / 2, y + cell * STAR_BASELINE_FRACTION);
      }
    }
  }

  const [ar, ac] = agentPosition;
  ctx.fillStyle = agentColor;
  ctx.beginPath();
  ctx.arc(
    originX + ac * cell + cell / 2,
    originY + ar * cell + cell / 2,
    cell * AGENT_RADIUS_FRACTION,
    0,
    Math.PI * 2
  );
  ctx.fill();
}

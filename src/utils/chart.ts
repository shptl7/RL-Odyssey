import type { CanvasSize } from '../hooks/useCanvas';
import { ACCENT, FONT_DATA, FONT_VOICE, INK, SECOND_INK, PAPER, RULE, withAlpha } from './palette';

export interface Padding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface Plot {
  left: number;
  top: number;
  width: number;
  height: number;
  minY: number;
  maxY: number;
  /** x for index i of a series of length n. */
  x(i: number, n: number): number;
  /** y for a data value. */
  y(value: number): number;
}

export function makePlot(size: CanvasSize, padding: Padding, minY: number, maxY: number): Plot {
  const left = padding.left;
  const top = padding.top;
  const width = size.width - padding.left - padding.right;
  const height = size.height - padding.top - padding.bottom;
  const range = maxY - minY || 1;

  return {
    left,
    top,
    width,
    height,
    minY,
    maxY,
    x: (i, n) => (n <= 1 ? left : left + (i / (n - 1)) * width),
    y: value => top + ((maxY - value) / range) * height,
  };
}

/** Trailing moving average — the smoothing every learning-curve chart here wanted. */
export function runningAverage(data: readonly number[], window: number): number[] {
  const out: number[] = [];
  let sum = 0;
  for (let i = 0; i < data.length; i++) {
    sum += data[i];
    if (i >= window) sum -= data[i - window];
    out.push(sum / Math.min(i + 1, window));
  }
  return out;
}

/**
 * A y-range anchored at a low quantile rather than the true minimum, so a handful of
 * enormous early values don't squash the informative part of the curve into a few pixels.
 * `clipped` reports whether anything falls outside the returned window.
 */
export function quantileRange(
  values: readonly number[],
  lowQuantile = 0.1,
  padFraction = 0.08
): { minY: number; maxY: number; clipped: boolean } {
  if (values.length === 0) return { minY: 0, maxY: 1, clipped: false };

  const sorted = [...values].sort((a, b) => a - b);
  const floor = sorted[Math.floor(sorted.length * lowQuantile)];
  const top = sorted[sorted.length - 1];

  const pad = (top - floor) * padFraction || 1;
  const minY = floor - pad;
  const maxY = top + pad;

  return { minY, maxY, clipped: sorted[0] < minY };
}

export function drawBackground(
  ctx: CanvasRenderingContext2D,
  size: CanvasSize,
  radius = 12,
  fill = PAPER
) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(0, 0, size.width, size.height, radius);
  ctx.fill();
}

export function drawHorizontalGrid(
  ctx: CanvasRenderingContext2D,
  plot: Plot,
  lines = 4,
  options: { color?: string; labels?: boolean; format?: (v: number) => string } = {}
) {
  const { color = RULE, labels = true, format = v => v.toFixed(0) } = options;
  const range = plot.maxY - plot.minY;

  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  for (let i = 0; i <= lines; i++) {
    const y = plot.top + (i / lines) * plot.height;
    ctx.beginPath();
    ctx.moveTo(plot.left, y);
    ctx.lineTo(plot.left + plot.width, y);
    ctx.stroke();

    if (labels) {
      ctx.font = FONT_DATA(9);
      ctx.fillStyle = SECOND_INK;
      ctx.textAlign = 'right';
      ctx.fillText(format(plot.maxY - (i / lines) * range), plot.left - 8, y + 3);
    }
  }
}

export function drawXTicks(
  ctx: CanvasRenderingContext2D,
  plot: Plot,
  maxValue: number,
  ticks = 4,
  bottomOffset = 15
) {
  ctx.font = FONT_DATA(9);
  ctx.fillStyle = SECOND_INK;
  ctx.textAlign = 'center';
  for (let i = 0; i <= ticks; i++) {
    ctx.fillText(
      String(Math.round((i / ticks) * maxValue)),
      plot.x(i, ticks + 1),
      plot.top + plot.height + bottomOffset
    );
  }
}

export function drawSeries(
  ctx: CanvasRenderingContext2D,
  plot: Plot,
  values: readonly number[],
  options: { color: string; width?: number; dashed?: boolean; dash?: readonly number[] } = {
    color: ACCENT,
  }
) {
  if (values.length < 2) return;
  const { color, width = 2, dashed = false, dash } = options;

  // `dash` is the explicit form, for callers separating many series by stroke pattern rather than by
  // hue; `dashed` stays as the shorthand the existing callers use. An empty array means solid, so a
  // caller can pass `series(i).dash` straight through without checking it.
  const pattern = dash ?? (dashed ? [4, 4] : []);
  if (pattern.length > 0) ctx.setLineDash([...pattern]);
  ctx.beginPath();
  for (let i = 0; i < values.length; i++) {
    const x = plot.x(i, values.length);
    const y = plot.y(values[i]);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
  if (pattern.length > 0) ctx.setLineDash([]);
}

/** Horizontal reference line with an optional right-aligned label. */
export function drawReferenceLine(
  ctx: CanvasRenderingContext2D,
  plot: Plot,
  value: number,
  options: { color?: string; label?: string } = {}
) {
  if (value < plot.minY || value > plot.maxY) return;
  // Callers pass a solid palette colour and the fade is applied here, so nobody spells an alpha by
  // hand — an accent with a two-digit alpha stapled on is how a palette grows a colour nobody chose,
  // and the audit found nine of them. The line
  // is faded so it sits behind the data; the label stays solid, because 9px type at half opacity is
  // unreadable.
  const { color = SECOND_INK, label } = options;
  const y = plot.y(value);

  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = withAlpha(color, 0.55);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(plot.left, y);
  ctx.lineTo(plot.left + plot.width, y);
  ctx.stroke();
  ctx.setLineDash([]);

  if (label) {
    ctx.font = FONT_DATA(9);
    ctx.fillStyle = color;
    ctx.textAlign = 'right';
    ctx.fillText(label, plot.left + plot.width - 2, y - 4);
  }
}

/** Runs `fn` with drawing clipped to the plot box, so out-of-range data leaves the frame. */
export function withClip(ctx: CanvasRenderingContext2D, plot: Plot, fn: () => void) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(plot.left, plot.top, plot.width, plot.height);
  ctx.clip();
  fn();
  ctx.restore();
}

/** A figure title, so it takes the serif voice rather than bold body text. */
export function drawTitle(ctx: CanvasRenderingContext2D, text: string, x = 15, y = 22) {
  ctx.font = FONT_VOICE(14);
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.fillText(text, x, y);
}

export function drawAxisTitles(
  ctx: CanvasRenderingContext2D,
  size: CanvasSize,
  xLabel: string,
  yLabel: string
) {
  // Axis labels are machine-side, so mono rather than the body face.
  ctx.font = FONT_DATA(10);
  ctx.fillStyle = SECOND_INK;
  ctx.textAlign = 'center';
  ctx.fillText(xLabel, size.width / 2, size.height - 8);

  ctx.save();
  ctx.translate(12, size.height / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText(yLabel, 0, 0);
  ctx.restore();
}

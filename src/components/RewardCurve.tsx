import { CornerTicks } from './PrintFurniture';

/**
 * Figure 2 — mean return per episode.
 *
 * Live-driven, per Ruling 6 in the design spec: every point on this curve is a walk the reader
 * actually sent the agent on, and the return plotted is `gamma^steps` — the same number Figure 1
 * printed on that chapter's tile before the agent set off. The two figures are therefore the same
 * quantity seen twice, once as a field and once as a series, which is the loop the ruling was after.
 *
 * Nothing is persisted. Reload and the session starts over, because a learning curve that survives
 * the page claims a continuity the agent does not have.
 *
 * Two polylines and two axis rules, drawn by hand. A chart library to draw four shapes would be
 * larger than the entire gridworld.
 */

/** The spec's viewBox. Fixed, with `width: 100%`, so the curve scales without reflowing anything. */
const VIEW = { width: 624, height: 152 };
const PAD = { left: 8, right: 10, top: 10, bottom: 14 };

/** How many raw points the figure shows. Older episodes scroll off the left. */
const RAW_POINTS = 30;
/** How many buckets the smoothed line averages into. */
const SMOOTH_POINTS = 8;

/**
 * The mean of each of `count` equal buckets. Not a sliding window: with a handful of episodes a
 * window either does nothing or eats the whole series, where bucketing degrades gracefully from one
 * episode to thirty.
 */
function bucketMeans(values: number[], count: number): number[] {
  if (values.length === 0) return [];

  const buckets = Math.min(count, values.length);
  const out: number[] = [];
  for (let i = 0; i < buckets; i++) {
    const from = Math.floor((i * values.length) / buckets);
    const to = Math.max(from + 1, Math.floor(((i + 1) * values.length) / buckets));
    const slice = values.slice(from, to);
    out.push(slice.reduce((sum, value) => sum + value, 0) / slice.length);
  }
  return out;
}

interface Props {
  /** One return per completed walk, oldest first. */
  episodes: number[];
}

export default function RewardCurve({ episodes }: Props) {
  const raw = episodes.slice(-RAW_POINTS);

  /**
   * The mean appears only once it is one. With eight episodes and eight buckets every bucket holds a
   * single sample, so the "smoothed" line is the raw line drawn twice — thicker, on top, hiding it.
   * Halving the bucket count until each holds at least two samples means the two series always say
   * different things, and the figure reaches the spec's eight buckets from sixteen episodes on.
   */
  const buckets = Math.min(SMOOTH_POINTS, Math.floor(raw.length / 2));
  const smoothed = buckets >= 2 ? bucketMeans(raw, buckets) : [];

  const plotWidth = VIEW.width - PAD.left - PAD.right;
  const plotHeight = VIEW.height - PAD.top - PAD.bottom;

  /**
   * The return is `gamma^steps`, so it lives in (0, 1] whatever the reader does. Pinning the axis to
   * that range rather than to the data keeps every episode comparable with every other — an
   * auto-scaled axis would redraw the same walk at a different height depending on its neighbours.
   */
  const place = (values: number[]) =>
    values
      .map((value, index) => {
        const x =
          PAD.left + (values.length < 2 ? plotWidth : (index / (values.length - 1)) * plotWidth);
        return `${x.toFixed(1)},${(PAD.top + (1 - value) * plotHeight).toFixed(1)}`;
      })
      .join(' ');

  /** The head of whichever series is the bolder one present, so the latest episode is always marked. */
  const last = smoothed.length > 0 ? smoothed[smoothed.length - 1] : (raw[raw.length - 1] ?? null);

  return (
    <figure className="fig-frame mt-11">
      <CornerTicks />
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1 border-b border-rule pb-3 mb-5">
        <span className="t-caption">fig. 2 — mean return per episode, first run</span>
        <span className="t-caption">
          {episodes.length === 0
            ? 'no episodes yet'
            : `return on arrival, 0 to 1 · ${episodes.length === 1 ? '1 episode' : `${episodes.length} episodes`}`}
        </span>
      </figcaption>

      <svg
        viewBox={`0 0 ${VIEW.width} ${VIEW.height}`}
        width="100%"
        /* No preserveAspectRatio override, unlike the trail: the height follows the viewBox's ratio
           so the strokes scale evenly rather than being stretched horizontally. */
        className="gw-curve"
        role="img"
        aria-label={
          episodes.length === 0
            ? 'Mean return per episode. No episodes walked yet.'
            : `Mean return per episode over ${episodes.length} walks, most recently ${last!.toFixed(2)}.`
        }
      >
        {/* L-shaped axes, one hairline each. No ticks, no grid: the two ends are labelled below and
            the range is fixed, so anything more would be furniture. */}
        <path
          d={`M ${PAD.left} ${PAD.top} V ${PAD.top + plotHeight} H ${PAD.left + plotWidth}`}
          className="gw-curve-axis"
        />

        {raw.length > 1 && <polyline points={place(raw)} className="gw-curve-raw" />}
        {smoothed.length > 1 && <polyline points={place(smoothed)} className="gw-curve-mean" />}
        {last !== null && (
          <circle
            /* Both series end at the latest episode, so the head sits on the right edge whichever
               one it is marking. */
            cx={PAD.left + plotWidth}
            cy={PAD.top + (1 - last) * plotHeight}
            r={3.5}
            className="gw-curve-head"
          />
        )}
      </svg>

      {/**
       * Aligned to the ends of the axis, not to the edges of the SVG.
       *
       * The plot is inset inside its own viewBox — 8 units at the left, 10 at the right — so labels
       * flush to the figure sit a few pixels outside the line they are labelling. The inset is a
       * percentage of the viewBox rather than a pixel value, because the SVG scales and a fixed
       * padding would drift out of register as the column widens.
       */}
      <div
        className="mt-2 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1"
        style={{
          paddingLeft: `${((PAD.left / VIEW.width) * 100).toFixed(3)}%`,
          paddingRight: `${((PAD.right / VIEW.width) * 100).toFixed(3)}%`,
        }}
      >
        <span className="t-caption">episode 0</span>
        {/* Direction rather than an apology: the figure is empty because the reader has not walked
            anywhere yet, and saying so is more use than a placeholder curve. */}
        <span className="t-caption">
          {episodes.length === 0
            ? 'click a chapter to send the agent, and its return lands here'
            : `episode ${episodes.length}`}
        </span>
      </div>
    </figure>
  );
}

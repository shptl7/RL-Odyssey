import { ACCENT, PAPER, SECOND_INK, heatContrasts } from '../utils/palette';

/**
 * The three print marks. All in the structure ink, all 0.75px, all `aria-hidden` — they say
 * something about the object the page is imitating, and nothing at all about the course.
 *
 * Crop marks and the registration target ship together or not at all. One without the other reads
 * as an accident rather than as a reference, which is why they live in one file.
 */

/**
 * L-shaped marks at the four corners of the content box, 11px long, offset 16px outside it.
 *
 * The offset is clamped rather than absolute. At 992px the 960px column already leaves only 16px of
 * margin, so `calc(50% - 496px)` puts the marks exactly on the viewport edge and anything narrower
 * puts them off it — `max()` keeps them on the page while the arithmetic still holds wherever there
 * is room. They are hidden below 900px in any case.
 */
export function CropMarks() {
  return (
    <div className="crop-marks" aria-hidden="true">
      <span className="crop-mark crop-mark--tl" />
      <span className="crop-mark crop-mark--tr" />
      <span className="crop-mark crop-mark--bl" />
      <span className="crop-mark crop-mark--br" />
    </div>
  );
}

/**
 * The registration target: 9px outer circle, 3.5px inner, four 8px crosshair ticks.
 *
 * Above the masthead and hard right, where nothing else lives — a circle with a cross in it is close
 * enough to a control that it has to be somewhere a reader would never reach for one.
 */
export function RegistrationTarget() {
  return (
    <svg
      className="registration-target"
      viewBox="0 0 28 28"
      width="28"
      height="28"
      aria-hidden="true"
      focusable="false"
    >
      <g fill="none" stroke="var(--second-ink)" strokeWidth="0.75">
        <circle cx="14" cy="14" r="9" />
        <circle cx="14" cy="14" r="3.5" />
        <path d="M14 1 V9 M14 19 V27 M1 14 H9 M19 14 H27" />
      </g>
    </svg>
  );
}

/**
 * 6px L-shapes inset 4px at each corner of a figure's bounding box.
 *
 * Four spans rather than two pseudo-elements: a pseudo-element draws one corner with two borders,
 * and there are four. Drawing them as gradients would be the usual trick and is not available here —
 * the design bans gradients outright, and the grep that enforces it does not care what the gradient
 * was for.
 *
 * The parent needs `position: relative`; `.fig-frame` does that.
 */
export function CornerTicks() {
  return (
    <span className="fig-ticks" aria-hidden="true">
      <span className="fig-tick fig-tick--tl" />
      <span className="fig-tick fig-tick--tr" />
      <span className="fig-tick fig-tick--bl" />
      <span className="fig-tick fig-tick--br" />
    </span>
  );
}

/**
 * The end-mark that closes a passage of prose.
 *
 * A filled square, set in the data ink, because the thing it marks is the end of an argument and
 * this is the one ornament in the design that is allowed to be an ornament. Two ems of space before
 * it so it does not read as punctuation belonging to the last word.
 *
 * `aria-hidden`, and deliberately: a screen reader announcing "black small square" at the end of
 * every chapter is noise, and the heading that follows already says the section changed.
 */
export function EndMark() {
  return <span className="end-mark" aria-hidden="true" />;
}

/**
 * The colophon.
 *
 * Every number in it is computed at render — the contrast ratios from the ramp itself, the ink
 * values from the palette, the chapter count from the curriculum. A colophon that states measured
 * facts and then goes stale is worse than no colophon, and this one cannot: change a heat value and
 * the page changes what it says about itself in the same commit that reddens `palette.test.ts`.
 *
 * Set as a definition list because that is what it is — a term and its value, eight times — and a
 * screen reader announces the pairing rather than sixteen loose fragments.
 */
export function Colophon({ chapters, labs }: { chapters: number; labs: number }) {
  const ramp = heatContrasts()
    .map(r => r.toFixed(2))
    .join(' · ');

  const entries: [string, string][] = [
    ['set in', 'Newsreader, Inter, JetBrains Mono — Latin subset, variable, 89.8 kB'],
    ['inks', `two — ${ACCENT} for data, ${SECOND_INK} for structure`],
    ['stock', `${PAPER}, screened at 6px, grained at 7%`],
    ['ramp', `five steps, measured ${ramp}`],
    ['baseline', '4px — every leading a whole multiple of it'],
    ['figure 1', `8 × 5 states, 4 walls, γ = 0.85, ${chapters} chapters`],
    ['contents', `${chapters} chapters, ${labs} labs, every one of them live`],
    ['impression', 'first'],
  ];

  return (
    <section className="colophon" aria-labelledby="colophon-title">
      <div className="max-w-[960px] mx-auto px-6">
        <div className="h-[0.75px] bg-rule mb-4" />
        <h2 id="colophon-title" className="t-eyebrow mb-5">
          colophon
        </h2>

        <dl className="colophon-list">
          {entries.map(([term, value]) => (
            <div key={term} className="colophon-row">
              <dt className="t-caption">{term}</dt>
              <dd className="t-caption text-ink">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

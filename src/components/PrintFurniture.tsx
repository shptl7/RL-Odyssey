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

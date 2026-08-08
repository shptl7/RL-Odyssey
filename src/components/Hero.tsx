/**
 * Two columns, baseline-aligned at the bottom: the headline on the left, a short deck on the right.
 * Nothing else — no image, no gradient, no stats row, no buttons.
 *
 * What used to be here was a full-height section with a 35-node particle canvas animating random
 * coloured dots behind an 8xl gradient wordmark. The canvas computed nothing and was `aria-hidden`,
 * which made it the one piece of drawing on a site whose whole claim is that every lab runs a real
 * algorithm. It is deleted rather than re-coloured: the honest version of that idea is Figure 1, an
 * actual agent walking the syllabus, which arrives in Phases 3-5.
 */
export default function Hero() {
  return (
    <section className="px-6 pt-16 pb-24">
      <div className="max-w-[960px] mx-auto grid grid-cols-1 lg:grid-cols-[1fr_240px] gap-8 lg:gap-11 items-end">
        <div>
          <p className="t-eyebrow mb-5">sutton &amp; barto, second edition</p>
          {/* The wordmark lives in the header, so this — the page's actual subject — takes the h1. */}
          <h1 className="t-hero">
            Reinforcement learning,
            <br />
            one chapter at a time
          </h1>
        </div>

        <p className="t-deck lg:pb-2">
          Ten chapters, each deriving the theory in place with live labs beside it. Every lab runs a
          real algorithm in the browser — nothing here is pre-recorded.
        </p>
      </div>
    </section>
  );
}

/**
 * Two columns at roughly 2:1, and the deck deliberately does not line up with the headline.
 *
 * Its first baseline sits below the headline's cap line rather than level with it. That offset is
 * the whole difference between a hero that looks art-directed and one that looks like a template —
 * two columns aligned at the top read as a grid someone filled in, and this reads as a decision.
 *
 * The deck opens with the site's only versal. One is a flourish; one per chapter is a tic.
 *
 * What used to be here was a full-height section with a 35-node particle canvas animating random
 * coloured dots behind an 8xl gradient wordmark. The canvas computed nothing and was `aria-hidden`,
 * which made it the one piece of drawing on a site whose whole claim is that every lab runs a real
 * algorithm. It is deleted rather than re-coloured: the honest version of that idea is Figure 1.
 */
export default function Hero() {
  return (
    <section className="px-6 pt-16 pb-24">
      <div className="max-w-[960px] mx-auto grid grid-cols-1 min-[900px]:grid-cols-[2fr_1fr] gap-8 min-[900px]:gap-16 items-start">
        <div>
          <p className="t-eyebrow mb-5">Sutton &amp; Barto, second edition</p>
          {/* The wordmark lives in the masthead, so this — the page's actual subject — takes the h1. */}
          <h1 className="t-hero">
            Reinforcement learning,
            <br />
            one chapter at a time
          </h1>
        </div>

        <p className="t-deck min-[900px]:mt-5">
          {/* Styled, not hidden and re-stated. The letter is still the first character of the text
              node sequence, so a screen reader reads "Ten chapters" — an aria-hidden versal plus an
              sr-only copy says the same thing while risking a word break between the two. */}
          <span className="versal">T</span>en chapters, each deriving the theory in place with live
          labs beside it. Every lab runs a real algorithm in the browser — nothing here is
          pre-recorded.
        </p>
      </div>
    </section>
  );
}

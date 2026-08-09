import { useEffect, useState, type RefObject } from 'react';

/**
 * The running head: where you are, on every screen of a chapter that has no pages.
 *
 * A printed book repeats this on every spread — chapter on one side, section on the other — because
 * the reader left the title page a long time ago and the top of the page is where they look to be
 * reminded. This site's chapters are five thousand words of continuous scroll with no page breaks
 * at all, so a reader gets that reminder exactly once and then never again.
 *
 * `App.tsx` says a masthead that follows you down the page is a toolbar wearing a masthead's
 * clothes, and that is right about a masthead: it carries the publication's identity and the way in,
 * and both belong at the top once. A running head carries neither. It is a locator, it names only
 * what is already on screen, and nothing in it can be clicked.
 *
 * Hidden from assistive technology on purpose. The h2 and h3 structure already answers "where am I"
 * for a screen reader, precisely and on demand, and better than this does — a strip that silently
 * rewrites itself as the page moves is a visual answer to a visual problem.
 */

export interface RunningHeadEntry {
  /** The id on the element this entry names. */
  readonly domId: string;
  /** The reference, set in mono: `§5.3`, `fig. 5.2`. */
  readonly ref: string;
  /** What that part is called. */
  readonly title: string;
}

interface Props {
  /**
   * The scrolling element the entries live in — the chapter dialog, not the window.
   *
   * The ref itself rather than the element, because the element does not exist until the dialog has
   * mounted and copying it into state would be a `setState` inside an effect. A ref is stable, and
   * this component only ever reads it from an effect, which is after the dialog is there.
   */
  scroller: RefObject<HTMLElement | null>;
  chapter: number;
  chapterTitle: string;
  /** Every numbered part of the chapter currently rendered, in document order. */
  entries: readonly RunningHeadEntry[];
}

/** How far below the strip a part's top must pass before the strip claims to be inside it. */
const CLAIM_AT = 96;

export default function RunningHead({ scroller, chapter, chapterTitle, entries }: Props) {
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    const element = scroller.current;
    if (!element || entries.length === 0) return;

    /**
     * Measured on scroll rather than watched with an IntersectionObserver.
     *
     * An observer answers "is this on screen", and the question here is "which of these did I pass
     * most recently", which an observer only answers indirectly and gets wrong when a fast scroll
     * clears the whole band between two callbacks. Sixteen `getBoundingClientRect` reads inside one
     * animation frame is well under a tenth of a millisecond, and nothing writes to the DOM between
     * them, so this cannot thrash layout the way a read-write-read loop would.
     */
    let frame = 0;
    const measure = () => {
      frame = 0;
      let found = -1;
      for (let i = 0; i < entries.length; i++) {
        const element = document.getElementById(entries[i].domId);
        if (element && element.getBoundingClientRect().top <= CLAIM_AT) found = i;
      }
      setActiveIndex(found);
    };

    const onScroll = () => {
      if (frame === 0) frame = requestAnimationFrame(measure);
    };

    measure();
    element.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (frame !== 0) cancelAnimationFrame(frame);
      element.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [scroller, entries]);

  const active = activeIndex >= 0 ? entries[activeIndex] : null;

  return (
    <div
      aria-hidden="true"
      data-running-head
      /* Sticky against the dialog, which is the scrolling element here — the window never moves
         while a chapter is open. Opaque, because the prose passes underneath it. */
      className="running-head"
      data-active={active ? 'true' : 'false'}
    >
      <div className="max-w-[960px] mx-auto px-6 flex items-baseline justify-between gap-x-8">
        {/* The chapter's name is the expendable half on a narrow measure. A reader chose this
            chapter and its title is still in the tab; where they are inside it is the thing they
            cannot get any other way, so that is what keeps the width. */}
        <span className="t-caption whitespace-nowrap">
          ch. {String(chapter).padStart(2, '0')}
          <span className="hidden sm:inline"> · {chapterTitle}</span>
        </span>
        {/**
         * On a phone the reference goes alone.
         *
         * "§5.4 Learning about a policy you do not follow" is 49px too wide at 375px and was being
         * ellipsised — a locator that trails off is worse than a shorter one, and the ellipsis was
         * landing mid-word on exactly the longest headings, which are the ones a reader is most
         * likely to be lost inside. Showing less is the answer, the same one the chapter's own name
         * gets one level up. The heading itself is never far away on a narrow measure.
         */}
        {active && (
          <span className="t-caption text-ink whitespace-nowrap">
            {active.ref}
            <span className="hidden sm:inline"> {active.title}</span>
          </span>
        )}
      </div>
    </div>
  );
}

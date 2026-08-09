import { useEffect, useRef } from 'react';

interface MathBlockProps {
  latex: string;
  display?: boolean;
  className?: string;
}

/**
 * KaTeX is ~260 kB, so it is imported dynamically rather than bundled into the entry chunk.
 * The import is cached by the module system, so only the first MathBlock pays for it and
 * every later one renders synchronously from the resolved module.
 *
 * Splitting the chunk was not on its own enough. Every block asked for it on mount, and the landing
 * page mounts twelve of them in a section nobody has scrolled to yet — so the chunk, plus the five
 * KaTeX font files rendering it pulls, landed on the critical path anyway: 153 kB and most of a
 * 336 ms blocking time, for equations sitting two screens down. The load now waits until a block is
 * approached, which on the landing page is a scroll and in a chapter is immediate, because there the
 * formulas are on screen when the dialog opens.
 */
const NEAR = '400px';
let katexModule: typeof import('katex') | null = null;
let katexPromise: Promise<typeof import('katex')> | null = null;

function loadKatex() {
  if (katexModule) return katexModule;
  katexPromise ??= import('katex').then(mod => {
    katexModule = mod;
    return mod;
  });
  return katexPromise;
}

export default function MathBlock({ latex, display = false, className = '' }: MathBlockProps) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let cancelled = false;

    const render = (katex: typeof import('katex')) => {
      const el = ref.current;
      if (cancelled || !el) return;
      try {
        katex.default.render(latex, el, {
          displayMode: display,
          throwOnError: false,
          strict: false,
        });
      } catch {
        // Fall back to the raw source rather than rendering nothing.
        el.textContent = latex;
      }
      /**
       * The equation inks in rather than replacing the source in one frame.
       *
       * This is the site's most visible arrival: the chunk is 254 kB and deferred, so every formula
       * spends a moment as raw TeX and then becomes an equation between two frames. Fading the
       * swap is what the ink vocabulary is for — the mark was always going to be here, and it
       * darkens into place instead of being cut in.
       *
       * Added here rather than in the className, because this component spends most of its life
       * unrendered and an arrival animation that played on the placeholder would be announcing the
       * wrong event.
       */
      el.classList.add('ink-in');
    };

    const start = () => {
      const loaded = loadKatex();
      if (loaded instanceof Promise) {
        // Show the source while the chunk is in flight, so layout doesn't jump to empty.
        if (ref.current) ref.current.textContent = latex;
        loaded.then(render);
      } else {
        render(loaded);
      }
    };

    /**
     * What is deferred is the 254 kB chunk, not the render. Once the module is in memory — or even
     * merely on its way, because someone else asked for it — every block renders at once, however
     * far down the page it is. Deferring the render as well was the first cut and it was wrong: a
     * formula inside an open chapter dialog sits below that dialog's own fold, never intersects the
     * viewport, and so stayed as raw TeX until the reader scrolled to it.
     */
    if (katexModule) {
      start();
      return () => {
        cancelled = true;
      };
    }

    if (katexPromise) {
      katexPromise.then(render);
      return () => {
        cancelled = true;
      };
    }

    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) {
      start();
      return () => {
        cancelled = true;
      };
    }

    const observer = new IntersectionObserver(
      entries => {
        if (!entries.some(e => e.isIntersecting)) return;
        observer.disconnect();
        start();
      },
      { rootMargin: NEAR }
    );
    observer.observe(el);

    /**
     * There is deliberately no idle-time backstop. One was tried: fetch anyway once the browser is
     * idle, so a formula that is never approached still ends up rendered. It fired inside the load
     * window and took blocking time from 266 ms to 1872 ms, because "fetch KaTeX and render twelve
     * display equations" is not a small piece of idle work. Nothing needs it — a formula nobody has
     * scrolled to is a formula nobody is looking at, and the 400px margin means it is always ready
     * before it is.
     */
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [latex, display]);

  /**
   * A display block reserves its height before anything is in it. Deferring the render would
   * otherwise trade blocking time for a layout shift — the span is empty until the reader
   * approaches, and an empty span is zero tall, so the whole page below would step upward and then
   * back. 2.5rem is one rendered display line, which is what all but two of these are.
   */
  return (
    <span
      ref={ref}
      /* `math-block` is a handle, not a style: it is how a test can find a formula that has not
         rendered yet, which is exactly the state this component now spends most of its life in. */
      className={`math-block text-ink ${className}`}
      style={display ? { display: 'block', minHeight: '2.5rem' } : undefined}
    />
  );
}

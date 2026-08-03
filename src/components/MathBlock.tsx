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
 */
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
    };

    const loaded = loadKatex();
    if (loaded instanceof Promise) {
      // Show the source while the chunk is in flight, so layout doesn't jump to empty.
      if (ref.current) ref.current.textContent = latex;
      loaded.then(render);
    } else {
      render(loaded);
    }

    return () => {
      cancelled = true;
    };
  }, [latex, display]);

  return <span ref={ref} className={`text-slate-200 ${className}`} />;
}

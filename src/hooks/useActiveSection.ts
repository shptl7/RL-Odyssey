import { useEffect, useState } from 'react';

/**
 * Reports which section is currently under the top of the viewport, so nav highlighting
 * reflects where the reader actually is rather than only what they last clicked.
 *
 * `ids` must be in document order.
 */
export function useActiveSection(ids: readonly string[]): string | null {
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    const visible = new Set<string>();

    const observer = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id);
          else visible.delete(entry.target.id);
        }
        // When a section boundary sits inside the band, two sections intersect at once. The
        // later one is the one whose heading just reached the top, so it's what the reader
        // is arriving at — take the last match in document order, not the first.
        let next: string | null = null;
        for (const id of ids) {
          if (visible.has(id)) next = id;
        }
        setActiveId(next);
      },
      // Band sits just below the fixed nav. The top inset is deliberately a little larger
      // than the sections' scroll-margin-top (80px) so that after an anchor jump the
      // previous section has fully cleared the band.
      { rootMargin: '-88px 0px -70% 0px', threshold: 0 }
    );

    const elements = ids
      .map(id => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);
    elements.forEach(el => observer.observe(el));

    return () => observer.disconnect();
  }, [ids]);

  return activeId;
}

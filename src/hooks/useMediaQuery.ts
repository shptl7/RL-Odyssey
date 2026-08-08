import { useCallback, useSyncExternalStore } from 'react';

/**
 * Whether a media query currently matches, as React state.
 *
 * `useSyncExternalStore` rather than `useState` plus an effect, because the first paint has to be
 * right: Figure 1 is either an interactive 8x5 grid or a vertical list depending on this, and a
 * mount that guesses wrong renders the wrong one and then swaps it, which is a layout shift on the
 * tallest thing on the page. Reading the store during render means there is nothing to swap.
 *
 * The queries this is called with are duplicated as media queries in `index.css`, and deliberately:
 * the ones there restyle the grid, the one here decides whether the grid exists at all. They have to
 * agree on the number, so the number is written the same way in both places.
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    [query]
  );

  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    // The build has no server, but a snapshot is still required; the grid is the desktop default.
    () => false
  );
}

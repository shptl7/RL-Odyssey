import { useCallback, useEffect, useRef, useState } from 'react';

const PREFIX = '#/module/';

interface Route {
  /** A chapter that exists, or null. */
  id: string | null;
  /** A chapter that does not, so the page can say so instead of rendering nothing. */
  unknownId: string | null;
}

function parseHash(validIds: readonly string[]): Route {
  const hash = window.location.hash;
  if (!hash.startsWith(PREFIX)) return { id: null, unknownId: null };

  const id = decodeURIComponent(hash.slice(PREFIX.length));
  if (validIds.includes(id)) return { id, unknownId: null };
  // Truncated because it comes out of the address bar and ends up on the page.
  return { id: null, unknownId: id.slice(0, 40) };
}

/**
 * Keeps the open module in the URL hash so modules are deep-linkable and the browser Back
 * button closes the modal instead of leaving the site.
 *
 * Uses the hash rather than the History API on purpose: the production build is a single
 * HTML file, so there is no server to rewrite real paths, and `pushState` is unavailable
 * under the `file://` protocol.
 */
export function useModuleRoute(validIds: readonly string[]) {
  const [route, setRoute] = useState<Route>(() => parseHash(validIds));

  // Whether the current module entry was reached from inside the page, so closing can just go Back
  // and leave no dangling history entries. False when the user arrived via a deep link.
  const pushedRef = useRef(false);

  useEffect(() => {
    const onHashChange = () => {
      const next = parseHash(validIds);
      setRoute(next);
      // A hashchange only fires on a navigation made while the page was already open, so reaching a
      // module this way always leaves an entry to go back to. That includes Figure 1's tiles, which
      // are real anchors and never call openModule — before this, closing one of those pushed a
      // second entry instead of unwinding the first.
      pushedRef.current = next.id !== null;
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [validIds]);

  const openModule = useCallback((id: string) => {
    pushedRef.current = true;
    window.location.hash = `${PREFIX}${encodeURIComponent(id)}`;
  }, []);

  const closeModule = useCallback(() => {
    if (pushedRef.current) {
      pushedRef.current = false;
      window.history.back();
    } else {
      window.location.hash = '#/';
    }
  }, []);

  return { moduleId: route.id, unknownId: route.unknownId, openModule, closeModule };
}

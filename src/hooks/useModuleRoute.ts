import { useCallback, useEffect, useRef, useState } from 'react';

const PREFIX = '#/module/';

function parseHash(validIds: readonly string[]): string | null {
  const hash = window.location.hash;
  if (!hash.startsWith(PREFIX)) return null;
  const id = decodeURIComponent(hash.slice(PREFIX.length));
  return validIds.includes(id) ? id : null;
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
  const [moduleId, setModuleId] = useState<string | null>(() => parseHash(validIds));

  // Whether the current module entry is one we pushed, so closing can just go Back and
  // leave no dangling history entries. False when the user arrived via a deep link.
  const pushedRef = useRef(false);

  useEffect(() => {
    const onHashChange = () => {
      const next = parseHash(validIds);
      setModuleId(next);
      if (next === null) pushedRef.current = false;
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

  return { moduleId, openModule, closeModule };
}

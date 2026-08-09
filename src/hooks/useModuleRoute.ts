import { useCallback, useEffect, useRef, useState } from 'react';

const PREFIX = '#/module/';

interface Route {
  /** A chapter that exists, or null. */
  id: string | null;
  /** A chapter that does not, so the page can say so instead of rendering nothing. */
  unknownId: string | null;
  /**
   * A figure within that chapter, 1-based, from `#/module/<id>/fig/<n>`.
   *
   * Null for a plain chapter link, which is the difference that matters: null means "open the
   * chapter and leave it where it opens", a number means "open it at that plate". Only a figure
   * link carries one, so following a chapter link never drags a reader past the theory.
   */
  figure: number | null;
  /**
   * A section of that chapter's narrative, 1-based, from `#/module/<id>/sec/<n>`.
   *
   * The index at the back of the issue points here. A term defined in §5.1 is not usefully answered
   * by opening chapter 5 at the top and leaving the reader to find it, which is what an index that
   * could only name chapters would be doing.
   */
  section: number | null;
}

const NONE: Route = { id: null, unknownId: null, figure: null, section: null };

/**
 * The href a chapter, figure or section link points at, so the route format has a single author.
 *
 * Plain functions rather than something the hook hands out: the margin notes that link to a plate
 * are rendered deep inside the narrative, and threading a callback down to them would make every
 * component in between know about routing in order to pass it along.
 */
export function figureHref(id: string, figure?: number): string {
  return `${PREFIX}${encodeURIComponent(id)}${figure ? `/fig/${figure}` : ''}`;
}

export function sectionHref(id: string, section?: number): string {
  return `${PREFIX}${encodeURIComponent(id)}${section ? `/sec/${section}` : ''}`;
}

function parseHash(validIds: readonly string[]): Route {
  const hash = window.location.hash;
  if (!hash.startsWith(PREFIX)) return NONE;

  // `<id>`, `<id>/fig/<n>` or `<id>/sec/<n>`. The id is decoded on its own so a chapter whose id
  // ever contained an encoded slash could not smuggle a segment separator through decoding.
  const [rawId, ...rest] = hash.slice(PREFIX.length).split('/');
  const id = decodeURIComponent(rawId);

  const numbered = /^\d+$/.test(rest[1] ?? '') ? Number(rest[1]) : null;
  const figure = rest[0] === 'fig' ? numbered : null;
  const section = rest[0] === 'sec' ? numbered : null;

  if (validIds.includes(id)) return { id, unknownId: null, figure, section };
  // Truncated because it comes out of the address bar and ends up on the page.
  return { id: null, unknownId: id.slice(0, 40), figure: null, section: null };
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

  return {
    moduleId: route.id,
    unknownId: route.unknownId,
    figure: route.figure,
    section: route.section,
    openModule,
    closeModule,
  };
}

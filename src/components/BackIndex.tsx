import { useMemo, useState } from 'react';
import { backIndex, referenceLabel, type IndexEntry } from '../data/backIndex';
import { sectionHref } from '../hooks/useModuleRoute';

/**
 * The index at the back of the volume.
 *
 * Every way into this site was a chapter. A reader who half-remembers something about importance
 * sampling, and does not know which chapter has it, had to open chapters until they found it — the
 * problem a printed book solves at the back, and the reason the back of a book is where a reader
 * who knows what they want goes first.
 *
 * Set as an index is set: two columns, alphabetised, the term against its references with a leader
 * between them. A reference is a chapter, or a chapter and a section where the site can point that
 * precisely — a term the narrative glosses in the margin has a section that defines it, and that is
 * the reference worth having.
 *
 * The filter is not a search box. It narrows the index in place, which is the same motion as running
 * a finger down the column, and the whole list stays on the page behind it.
 */

function Entry({ entry }: { entry: IndexEntry }) {
  return (
    <li className="fig-list-row break-inside-avoid py-1">
      <span className="t-body">{entry.term}</span>
      <span className="fig-list-leader" aria-hidden="true" />
      <span className="t-caption whitespace-nowrap">
        {entry.references.map((reference, i) => (
          <span key={referenceLabel(reference)}>
            {i > 0 && <span aria-hidden="true">, </span>}
            <a
              href={sectionHref(reference.moduleId, reference.section ?? undefined)}
              className="hover:text-accent-deep transition-colors"
            >
              {referenceLabel(reference)}
              <span className="sr-only">
                {reference.section === undefined
                  ? ` — chapter ${reference.chapter}`
                  : ` — chapter ${reference.chapter}, section ${reference.section}`}
              </span>
            </a>
          </span>
        ))}
      </span>
    </li>
  );
}

export default function BackIndex() {
  const [filter, setFilter] = useState('');

  const shown = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    if (needle === '') return backIndex;
    return backIndex.filter(entry => entry.sortKey.includes(needle) || entry.term.toLowerCase().includes(needle));
  }, [filter]);

  return (
    <section className="defer-layout px-6 pb-24 scroll-mt-8" id="index">
      <div className="max-w-[960px] mx-auto">
        <div className="border-b border-rule pb-3 mb-8 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1">
          <h2 className="t-caption">index</h2>
          <p className="t-caption">
            {shown.length === backIndex.length
              ? `${backIndex.length} entries · a figure is a chapter, a pair is a chapter and a section`
              : `${shown.length} of ${backIndex.length} entries`}
          </p>
        </div>

        <div className="mb-11 max-w-[360px]">
          <label htmlFor="index-filter" className="t-caption block mb-2">
            run a finger down the column
          </label>
          <input
            id="index-filter"
            type="search"
            value={filter}
            onChange={event => setFilter(event.target.value)}
            placeholder="importance sampling"
            /* The rule under the field darkens on focus, and the ring stays. The first version of
               this had `outline-none` with the darkened rule as the replacement, which the house
               check rejected — and rightly, because a 1px rule going from grey to black is not a
               focus indicator, it is a hint that one might be nearby. */
            className="w-full t-body bg-transparent border-b border-rule pb-2 focus-visible:border-ink"
          />
        </div>

        {shown.length === 0 ? (
          <p className="t-body">
            Nothing under that. The index is built from what the chapters declare they cover, so a
            term the book uses and this site does not will not be here.
          </p>
        ) : (
          /**
           * Two columns, as an index is set: `columns` rather than a grid, because an index reads
           * down one column and then down the next and a grid would read across.
           *
           * Not `.fig-list`, which is what the list of figures uses and which is `display: grid` —
           * a grid container ignores CSS columns outright, so borrowing it set the whole index in
           * one column at every width and looked deliberate while doing it.
           */
          <ul className="list-none md:columns-2 md:gap-x-16">
            {shown.map(entry => (
              <Entry key={entry.sortKey} entry={entry} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

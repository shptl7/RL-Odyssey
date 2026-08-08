import { Suspense, useState, useEffect } from 'react';
import { modules } from '../data/curriculum';
import { theoryFor } from '../data/theory';
import { CHAPTER_TILES, chapterNumber, tileCoords } from '../data/grid';
import GridMiniMap from './GridMiniMap';
import { CornerTicks } from './PrintFurniture';
import MathBlock from './MathBlock';
import TheoryNarrative from './TheoryNarrative';
import { useProgress } from '../hooks/progressContext';
import { useDialog } from '../hooks/useDialog';
import { extraVisualizations, visualizationMap } from './labRegistry';

/**
 * One chapter, as a document.
 *
 * Ruling 2 in the design spec puts the brief's chapter-page template here rather than on a page,
 * because this site has one route and a chapter is a dialog at `#/module/<id>`. So this carries what
 * that template asks for: a mono breadcrumb naming the chapter's position on the map, a serif title,
 * prose set at 720px, every lab wrapped in a figure frame, and a mini-map with the current tile
 * ringed.
 *
 * The labs themselves are untouched. They are wrapped, numbered and captioned; not one of them was
 * rebuilt on the way past.
 */

function LabFallback() {
  return (
    <div className="h-48 flex items-center justify-center" role="status">
      <span className="t-caption">Loading lab…</span>
    </div>
  );
}

interface Props {
  moduleId: string;
  onClose: () => void;
}

const TILE_BY_ID = new Map(CHAPTER_TILES.map(chapter => [chapter.id, chapter.tile]));

export default function ModuleDetail({ moduleId, onClose }: Props) {
  const mod = modules.find(m => m.id === moduleId);
  const [activeTab, setActiveTab] = useState<'learn' | 'practice'>('learn');
  const { isModuleComplete, toggleModuleComplete, setLastVisited } = useProgress();
  const dialogRef = useDialog<HTMLDivElement>(onClose);
  // Chapters ship one at a time; a module with no narrative registered renders as it always did.
  const theorySections = theoryFor(moduleId);

  // Mark as visited - must be in useEffect to avoid render loop
  useEffect(() => {
    if (moduleId) {
      setLastVisited(moduleId);
    }
  }, [moduleId, setLastVisited]);

  if (!mod) return null;

  const VisualizationComponent = visualizationMap[mod.id];
  const hasInteractive = !!VisualizationComponent;
  const extraViz = extraVisualizations[mod.id] || [];
  const labCount = (hasInteractive ? 1 : 0) + extraViz.length;
  const isComplete = isModuleComplete(moduleId);

  const number = chapterNumber(mod.id);
  const tile = TILE_BY_ID.get(mod.id);
  const position = tile ? tileCoords(tile) : null;

  /** Figures inside a chapter are numbered from it, so `fig. 3.2` cannot be mistaken for `fig. 1`. */
  const figureNumber = (index: number) => `fig. ${number}.${index}`;

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="module-detail-title"
      tabIndex={-1}
      className="fixed inset-0 z-50 overflow-auto bg-paper focus:outline-none"
    >
      <div className="max-w-[960px] mx-auto px-6 py-11">
        <div className="flex flex-col-reverse sm:flex-row sm:items-start justify-between gap-8 border-b border-rule pb-8 mb-16">
          <div className="measure">
            {/* The breadcrumb is where the chapter came from, in the map's own vocabulary. "fig. 1"
                is the way back, so it is the one segment that does anything. */}
            <p className="t-caption mb-5">
              <button
                onClick={onClose}
                className="tap hover:text-ink transition-colors cursor-pointer underline underline-offset-4 decoration-rule"
              >
                fig. 1
              </button>
              {position && ` · tile (${position.col}, ${position.row})`}
              {` · chapter ${String(number).padStart(2, '0')}`}
              {` · sutton & barto ${mod.chapter.toLowerCase()}`}
            </p>

            <h2 id="module-detail-title" className="t-h2">
              {mod.title}
            </h2>
            <p className="t-deck mt-3">{mod.subtitle}</p>
          </div>

          <div className="flex flex-col items-start sm:items-end gap-5 shrink-0">
            <div className="flex items-center gap-3">
              <button
                onClick={() => toggleModuleComplete(moduleId)}
                aria-pressed={isComplete}
                className={`tap t-label px-4 py-2 rounded-[20px] border transition-colors cursor-pointer ${
                  isComplete
                    ? 'bg-ink text-paper border-ink'
                    : 'border-rule text-ink-soft hover:text-ink'
                }`}
              >
                {isComplete ? 'Completed' : 'Mark complete'}
              </button>
              <button
                onClick={onClose}
                aria-label="Close module"
                className="tap t-label px-4 py-2 rounded-[20px] border border-rule text-ink-soft hover:text-ink transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>

            {tile && (
              <GridMiniMap
                ringed={tile}
                label={`Chapter ${number} sits on tile ${position?.col}, ${position?.row} of the course map.`}
                className="w-[260px] max-w-full"
              />
            )}
          </div>
        </div>

        {/* Underlined tabs on one hairline, rather than a pill group. */}
        <div
          role="tablist"
          aria-label="Module sections"
          className="flex items-baseline gap-8 border-b border-rule mb-16"
        >
          {(
            [
              { id: 'learn', label: 'Theory & math' },
              { id: 'practice', label: `Interactive labs (${labCount})` },
            ] as const
          ).map(tab => (
            <button
              key={tab.id}
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`tap t-label pb-3 -mb-px border-b transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === tab.id
                  ? 'border-ink text-ink'
                  : 'border-transparent text-ink-soft hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'learn' && (
          <>
            {/* The chapter in one sentence, set as a pull quote — the serif carries the voice. */}
            <figure className="measure mb-16">
              <figcaption className="t-caption border-b border-rule pb-3 mb-5">
                The idea in one sentence
              </figcaption>
              <blockquote className="t-h3">{mod.keyInsight}</blockquote>
            </figure>

            {theorySections && <TheoryNarrative sections={theorySections} />}

            <section className="measure mb-16">
              <h3 className="t-caption border-b border-rule pb-3 mb-5">Core concepts</h3>
              <ol className="list-none">
                {mod.concepts.map((concept, i) => (
                  <li
                    key={i}
                    className="flex items-baseline gap-4 py-2.5 border-b border-rule last:border-b-0"
                  >
                    <span className="t-caption shrink-0">{String(i + 1).padStart(2, '0')}</span>
                    <span className="t-body">{concept}</span>
                  </li>
                ))}
              </ol>
            </section>

            <section className="measure mb-16">
              <h3 className="t-caption border-b border-rule pb-3 mb-5">Algorithms</h3>
              <ul className="flex flex-wrap gap-2 list-none">
                {mod.algorithms.map((algo, i) => (
                  <li
                    key={i}
                    className="t-caption text-ink border border-rule rounded-[4px] px-2.5 py-1.5"
                  >
                    {algo}
                  </li>
                ))}
              </ul>
            </section>

            <section className="mb-16">
              <h3 className="t-caption border-b border-rule pb-3 mb-5">
                Key mathematical formulations
              </h3>
              {/* Formulas are figures, so they break out of the prose column. */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {mod.formulas.map((formula, i) => (
                  <figure key={i}>
                    <figcaption className="t-caption mb-3">
                      eq. {number}.{i + 1} — {formula.name}
                    </figcaption>
                    <div className="bg-paper-sunk rounded-lg p-5 overflow-x-auto" tabIndex={0}>
                      <div className="min-w-0">
                        <MathBlock latex={formula.latex} display />
                      </div>
                    </div>
                  </figure>
                ))}
              </div>
            </section>

            <section className="measure mb-16">
              <h3 className="t-caption border-b border-rule pb-3 mb-5">Curated references</h3>
              <ul className="list-none">
                {mod.resources.map((res, i) => (
                  <li key={i} className="border-b border-rule last:border-b-0">
                    <a
                      href={res.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-3 group"
                    >
                      <span className="t-caption w-16 shrink-0">{res.type}</span>
                      <span className="t-body group-hover:text-accent-deep transition-colors">
                        {res.title}
                        {/* These leave the site, and a link that does that without saying so is a
                            surprise for anyone who cannot see the tab change. */}
                        <span className="sr-only"> (opens in a new tab)</span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}

        {activeTab === 'practice' && (
          <div>
            {/**
             * The figure frame: mono number above, serif title, the lab exactly as it was, mono
             * caption below, one hairline under the caption. The frame is what makes twenty-two
             * separately-built labs read as one document — none of them was touched to achieve it.
             */}
            {hasInteractive && VisualizationComponent && (
              <figure className="lab-figure fig-frame mb-16">
                <CornerTicks />
                <p className="t-caption mb-3">{figureNumber(1)} — primary simulation</p>
                <h3 className="t-h3 mb-6">Interactive Lab: {mod.title}</h3>
                <Suspense fallback={<LabFallback />}>
                  <VisualizationComponent />
                </Suspense>
                <figcaption className="t-caption mt-6 border-b border-rule pb-3">
                  {mod.vizDescription}
                </figcaption>
              </figure>
            )}

            {extraViz.map((viz, i) => (
              <figure key={i} className="lab-figure mb-16">
                <p className="t-caption mb-3">{figureNumber(i + 2)}</p>
                <h3 className="t-h3 mb-6">{viz.title}</h3>
                <Suspense fallback={<LabFallback />}>
                  <viz.component />
                </Suspense>
                {/* Not the title again — that is the serif line above it. The extra labs carry no
                    description of their own, so the caption says where the figure sits instead. */}
                <figcaption className="t-caption mt-6 border-b border-rule pb-3">
                  lab {i + 2} of {labCount} in chapter {String(number).padStart(2, '0')}
                </figcaption>
              </figure>
            ))}
          </div>
        )}

        <div className="pt-4 pb-8">
          <button
            onClick={onClose}
            className="tap t-label text-accent-deep underline underline-offset-4 decoration-rule hover:decoration-current transition-colors cursor-pointer"
          >
            ← back to the map
          </button>
        </div>
      </div>
    </div>
  );
}

import { Suspense, useCallback, useMemo, useState, useEffect } from 'react';
import { modules } from '../data/curriculum';
import { sectionForFormula, theoryFor } from '../data/theory';
import { CHAPTER_TILES, chapterNumber, tileCoords } from '../data/grid';
import GridMiniMap from './GridMiniMap';
import { CornerTicks } from './PrintFurniture';
import ChapterPlate from './ChapterPlate';
import MathBlock from './MathBlock';
import TheoryNarrative from './TheoryNarrative';
import RunningHead from './RunningHead';
import { figureDomId, sectionDomId } from '../utils/anchors';
import { sectionHref } from '../hooks/useModuleRoute';
import { useProgress } from '../hooks/progressContext';
import { useDialog } from '../hooks/useDialog';
import { extraVisualizations, visualizationMap } from './labRegistry';
import { scrollToId } from '../utils/scroll';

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
  /** A plate to open at, from `#/module/<id>/fig/<n>`. Null opens the chapter at its beginning. */
  figure?: number | null;
  /** A section to open at, from `#/module/<id>/sec/<n>`. Where the back-of-book index points. */
  section?: number | null;
  onClose: () => void;
}

const TILE_BY_ID = new Map(CHAPTER_TILES.map(chapter => [chapter.id, chapter.tile]));

/**
 * What each plate is a picture of. These are captions, not decoration: the field is real output
 * from the chapter's own algorithm, and without a caption a reader has no way to know that.
 */
const PLATE_LABELS: Record<string, string> = {
  bandits: 'the posterior over an arm’s value, collapsing as the pulls compound',
  mdps: 'each state’s value arriving, one sweep per column, under the random policy',
  dp: 'the same board under a max: settled in three sweeps, where the mean took twenty-four',
  mc: 'the same values again, averaged from sampled episodes rather than swept',
  td: 'best action value per square, after 600 episodes of Q-learning on the cliff',
  planning: 'the maze’s optimal values, which is what having a model buys',
  fa: 'approximation error per pass, collapsing but never to nothing',
  triad: 'eight weights under off-policy semi-gradient TD, diverging',
  traces: 'eligibility traces decaying behind a walk',
  pg: 'the return surface a policy gradient climbs',
};

export default function ModuleDetail({
  moduleId,
  figure: routeFigure,
  section: routeSection,
  onClose,
}: Props) {
  const mod = modules.find(m => m.id === moduleId);
  const [activeTab, setActiveTab] = useState<'learn' | 'practice'>(
    // A figure link asks for a plate, and the plates are on the other tab.
    routeFigure ? 'practice' : 'learn'
  );
  const { isModuleComplete, toggleModuleComplete, setLastVisited } = useProgress();
  const dialogRef = useDialog<HTMLDivElement>(onClose);
  // Chapters ship one at a time; a module with no narrative registered renders as it always did.
  const theorySections = theoryFor(moduleId);
  const chapter = chapterNumber(moduleId);

  // Mark as visited - must be in useEffect to avoid render loop
  useEffect(() => {
    if (moduleId) {
      setLastVisited(moduleId);
    }
  }, [moduleId, setLastVisited]);

  /**
   * Scroll a plate into view. Two frames, not one: the labs tab has to render before the figure
   * exists to scroll to. The labs themselves are lazy, so this may scroll to the `Suspense`
   * fallback while the chunk is in flight — which is the right place, because the plate then loads
   * in underneath the reader rather than the reader arriving somewhere else and having to find it.
   */
  const scrollAfterPaint = useCallback((domId: string) => {
    requestAnimationFrame(() => requestAnimationFrame(() => scrollToId(domId)));
  }, []);

  /** Following a pointer to a plate in this chapter, where the hash may not change at all. */
  const showFigure = useCallback(
    (index: number) => {
      setActiveTab('practice');
      scrollAfterPaint(figureDomId(chapter, index));
    },
    [chapter, scrollAfterPaint]
  );

  /**
   * Arriving at a figure route: from another chapter's pointer, or from the address bar.
   *
   * The tab is adjusted during render rather than in an effect, which is React's own answer for
   * "a prop changed and some state has to follow it" — an effect would render the theory tab first
   * and then replace it, a visible flash on a link whose whole job is to land somewhere. The scroll
   * stays in an effect because it needs the DOM the render produces.
   */
  const [figureShown, setFigureShown] = useState(routeFigure ?? null);
  if (routeFigure !== figureShown) {
    setFigureShown(routeFigure ?? null);
    if (routeFigure) setActiveTab('practice');
  }

  useEffect(() => {
    if (routeFigure) scrollAfterPaint(figureDomId(chapter, routeFigure));
  }, [routeFigure, chapter, scrollAfterPaint]);

  /**
   * A section route, which is where the index at the back of the issue points.
   *
   * No tab to adjust — sections are on the tab a chapter opens with — so unlike the figure route
   * this needs nothing during render, only the scroll once the prose is laid out.
   */
  useEffect(() => {
    if (routeSection) scrollAfterPaint(sectionDomId(chapter, routeSection));
  }, [routeSection, chapter, scrollAfterPaint]);

  /**
   * What the running head can name: the narrative's numbered sections on one tab, the numbered
   * plates on the other. Whatever the reader is actually inside.
   *
   * Memoised, and computed up here before the early return, because `RunningHead` keys a scroll
   * listener on this array. A fresh array every render would tear the listener down and rebuild it
   * on every frame the strip itself caused.
   */
  const headEntries = useMemo(() => {
    if (!mod) return [];
    if (activeTab === 'learn') {
      return (theorySections ?? []).map((section, i) => ({
        domId: sectionDomId(chapter, i + 1),
        ref: `§${chapter}.${i + 1}`,
        title: section.heading,
      }));
    }
    const primary = visualizationMap[mod.id]
      ? [{ domId: figureDomId(chapter, 1), ref: `fig. ${chapter}.1`, title: mod.title }]
      : [];
    return [
      ...primary,
      ...(extraVisualizations[mod.id] ?? []).map((viz, i) => ({
        domId: figureDomId(chapter, i + 2),
        ref: `fig. ${chapter}.${i + 2}`,
        title: viz.title,
      })),
    ];
  }, [mod, activeTab, theorySections, chapter]);

  if (!mod) return null;

  const VisualizationComponent = visualizationMap[mod.id];
  const hasInteractive = !!VisualizationComponent;
  const extraViz = extraVisualizations[mod.id] || [];
  const labCount = (hasInteractive ? 1 : 0) + extraViz.length;
  const isComplete = isModuleComplete(moduleId);

  // Same value as `chapter` above, which had to be computed before the early return so the hooks
  // could use it. Kept under its old name because the layout below reads `{number}` in a dozen places.
  const number = chapter;
  const tile = TILE_BY_ID.get(mod.id);
  const position = tile ? tileCoords(tile) : null;

  /** Figures inside a chapter are numbered from it, so `fig. 3.2` cannot be mistaken for `fig. 1`. */
  const figureNumber = (index: number) => `fig. ${number}.${index}`;

  /**
   * Every plate in this chapter, in the order it is laid out: the primary simulation if there is
   * one, then the extra labs, then the map that closes the chapter. Derived from the same two
   * sources the frames render from, so the list cannot describe a figure that is not there.
   */
  const figures = [
    ...(hasInteractive ? [{ id: figureNumber(1), title: `Interactive Lab: ${mod.title}` }] : []),
    ...extraViz.map((viz, i) => ({ id: figureNumber(i + 2), title: viz.title })),
    { id: figureNumber(0), title: 'Where this chapter sits' },
  ];

  // The chapters either side in teaching order — the ones the mini-map at the end makes live.
  const before = number > 1 ? modules.find(m => m.id === CHAPTER_TILES[number - 2].id) : undefined;
  const after =
    number < CHAPTER_TILES.length
      ? modules.find(m => m.id === CHAPTER_TILES[number].id)
      : undefined;

  const neighbours = [
    before && { chapter: before, at: number - 1 },
    after && { chapter: after, at: number + 1 },
  ]
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
    .map(({ chapter, at }) => ({
      tile: CHAPTER_TILES[at - 1].tile,
      href: `#/module/${chapter.id}`,
      label: `Chapter ${String(at).padStart(2, '0')}, ${chapter.title}`,
    }));

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="module-detail-title"
      tabIndex={-1}
      className="fixed inset-0 z-50 overflow-auto bg-paper focus:outline-none"
    >
      <RunningHead
        scroller={dialogRef}
        chapter={number}
        chapterTitle={mod.title}
        entries={headEntries}
      />

      <div className="max-w-[960px] mx-auto px-6 pb-11">
        {/* The same masthead the landing page carries. A chapter is an issue of the same
            publication, not an overlay on top of one, and the wordmark is the way back to the map. */}
        <div className="h-[3px] bg-ink" />
        <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1 py-4">
          <button
            onClick={onClose}
            className="wordmark tap font-serif text-[29px] leading-9 text-ink whitespace-nowrap cursor-pointer hover:text-accent-deep transition-colors"
          >
            RL Odyssey
            <span className="sr-only"> — back to the map</span>
          </button>
          <p className="t-caption cap-align-folio">
            chapter {String(number).padStart(2, '0')} of {CHAPTER_TILES.length} · two inks
          </p>
        </div>
        <div className="h-[0.75px] bg-ink mb-11" />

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

            {/**
             * The frontispiece, under the deck rather than beside it: the header's right-hand side
             * already holds two controls, and a plate next to them would read as a third.
             *
             * Captioned, because a field with no caption is decoration — and this one is not
             * decoration, it is the chapter's own algorithm run and printed.
             */}
            <figure className="chapter-plate-figure">
              <ChapterPlate moduleId={mod.id} label={PLATE_LABELS[mod.id] ?? mod.title} />
              {PLATE_LABELS[mod.id] && (
                <figcaption className="t-caption mt-3">
                  plate {String(number).padStart(2, '0')} — {PLATE_LABELS[mod.id]}
                </figcaption>
              )}
            </figure>
          </div>

          <div className="flex items-center gap-3 shrink-0">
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

            {/**
             * The chapter's own contents, the way a book opens a long chapter.
             *
             * These run to five thousand words down one scroll, and until now the only ways to move
             * inside one were to scroll it or to read the running head after arriving somewhere. A
             * contents is what a book gives a reader at the top: the shape of the argument before
             * they start it, and a way to the middle of it afterwards.
             *
             * Set as a contents rather than as navigation — numbers, leaders, titles — and derived
             * from the same array the narrative renders, so it cannot list a section that is not
             * there or miss one that is.
             */}
            {theorySections && theorySections.length > 0 && (
              <nav className="measure mb-16" aria-labelledby="chapter-contents-title">
                <h3
                  id="chapter-contents-title"
                  className="t-caption border-b border-rule pb-3 mb-5"
                >
                  in this chapter
                </h3>
                <ol className="fig-list list-none">
                  {theorySections.map((section, i) => (
                    <li key={i} className="fig-list-row">
                      <a
                        href={sectionHref(mod.id, i + 1)}
                        onClick={event => {
                          if (event.metaKey || event.ctrlKey || event.shiftKey) return;
                          /* Handled rather than followed, for the same reason the equation
                             citations are: this site routes on the hash, so letting it navigate
                             would replace the chapter's route with one naming a section and lose
                             the chapter. */
                          event.preventDefault();
                          scrollAfterPaint(sectionDomId(number, i + 1));
                        }}
                        className="t-body hover:text-accent-deep transition-colors"
                      >
                        {section.heading}
                      </a>
                      <span className="fig-list-leader" aria-hidden="true" />
                      <span className="t-caption whitespace-nowrap">
                        §{number}.{i + 1}
                      </span>
                    </li>
                  ))}
                </ol>
              </nav>
            )}

            {theorySections && (
              <TheoryNarrative
                sections={theorySections}
                chapter={number}
                /* Only for a plate in this chapter. A pointer to another chapter's lab is a real
                   navigation, and the anchor's own href already does it. */
                onOpenFigure={(targetId, index) => {
                  if (targetId !== moduleId) return false;
                  showFigure(index);
                  return true;
                }}
              />
            )}

            {/**
             * The syllabus, which is what this list has always been and did not say.
             *
             * It reads at first like a summary of the essay above it, and it is not: of the
             * seventy-eight terms across the ten chapters, forty-three name something no section of
             * any narrative covers — gradient bandits, asynchronous DP, A3C. The list is a superset,
             * not a restatement, and calling it "core concepts" left a reader to work that out by
             * noticing which ones they had not just read about.
             */}
            <section className="measure mb-16">
              <h3 className="t-caption border-b border-rule pb-3 mb-5">
                What the book covers in this chapter
              </h3>
              <p className="t-body mb-5">
                The narrative above takes one path through this material. These are the topics the
                chapter contains, including the ones it does not stop at.
              </p>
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
              {/* Names, set as a credit line. They were bordered pills — the pressable shape, on
                  four to eight things that cannot be pressed. */}
              <ul className="run-in-list list-none">
                {mod.algorithms.map((algo, i) => (
                  <li key={i} className="t-caption text-ink">
                    {algo}
                  </li>
                ))}
              </ul>
            </section>

            {/**
             * The chapter's equations in one place — which is a summary, and now says so.
             *
             * Seventeen of these are the same equation the narrative already builds to, printed a
             * second time on the same tab with nothing connecting the two. Neither copy should go:
             * an argument needs its equation where it arrives at it, and a chapter is entitled to
             * list its equations together. What was missing was the link, so each caption now
             * carries the section that motivates it when there is one. The reference is computed
             * from the LaTeX rather than written down, so it cannot come loose from either side.
             */}
            <section className="mb-16">
              <h3 className="t-caption border-b border-rule pb-3 mb-5">
                Every equation in this chapter
              </h3>
              {/* Formulas are figures, so they break out of the prose column. */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {mod.formulas.map((formula, i) => {
                  const from = sectionForFormula(mod.id, formula.latex);
                  return (
                    <figure key={i} className="equation">
                      <figcaption className="t-caption mb-3 flex flex-wrap items-baseline gap-x-3">
                        <span>
                          eq. {number}.{i + 1} — {formula.name}
                        </span>
                        {/* A citation you can follow. The equation is here because a chapter
                            lists its equations together; the argument that arrives at it is up
                            there, and this is the way back to it. */}
                        {from !== undefined && (
                          <a
                            href={`#${sectionDomId(number, from)}`}
                            /* Not left to the browser. This site routes on the hash, so letting the
                               anchor navigate would replace `#/module/td` with `#sec-5-2` — a route
                               that names no chapter, which closes the chapter being read. */
                            onClick={event => {
                              event.preventDefault();
                              scrollAfterPaint(sectionDomId(number, from));
                            }}
                            className="text-second-ink underline underline-offset-4 decoration-rule hover:decoration-current transition-colors"
                          >
                            §{number}.{from}
                          </a>
                        )}
                      </figcaption>
                      <div className="equation-body" tabIndex={0}>
                        <div className="min-w-0">
                          <MathBlock latex={formula.latex} display />
                        </div>
                      </div>
                    </figure>
                  );
                })}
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
             * caption below, one hairline under the caption. The frame is what makes twenty-nine
             * separately-built labs read as one document — none of them was touched to achieve it.
             */}
            {hasInteractive && VisualizationComponent && (
              <figure id={figureDomId(number, 1)} className="lab-figure fig-frame mb-16 scroll-mt-6">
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
              <figure key={i} id={figureDomId(number, i + 2)} className="lab-figure mb-16 scroll-mt-6">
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

        {/**
         * The map, at the end, where a reader who has finished the chapter is deciding what to do
         * next. The current tile is ringed and the two chapters either side of it in teaching order
         * are live — which is what makes this a way out rather than a picture of one.
         *
         * "Adjacent" is adjacency in the syllabus, not on the grid: chapters are never orthogonally
         * adjacent to each other, by build-enforced invariant, so grid adjacency would be an empty
         * set every time.
         */}
        {/**
         * The list of figures, as a book carries one — every plate in this chapter, numbered, in the
         * order it appears. It is built from the same `figures` array the frames are, so a lab added
         * to a chapter appears here without anyone remembering to add it.
         *
         * On the labs tab only. On the theory tab the figures it lists are not rendered, and a
         * contents page for things that are not there is worse than no contents page.
         */}
        {activeTab === 'practice' && figures.length > 0 && (
          <nav className="measure mt-16" aria-labelledby="figures-title">
            <h3 id="figures-title" className="t-caption border-b border-rule pb-3 mb-5">
              figures in this chapter
            </h3>

            <ol className="fig-list">
              {figures.map(figure => (
                <li key={figure.id} className="fig-list-row">
                  <span className="t-caption whitespace-nowrap">{figure.id}</span>
                  <span className="fig-list-leader" aria-hidden="true" />
                  <span className="t-caption text-ink">{figure.title}</span>
                </li>
              ))}
            </ol>
          </nav>
        )}

        {tile && (
          <figure className="fig-frame mt-16">
            <CornerTicks />
            <figcaption className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1 border-b border-rule pb-3 mb-5">
              <span className="t-caption">fig. {number}.0 — where this chapter sits</span>
              <span className="t-caption">
                {neighbours.length > 0
                  ? `${neighbours.length === 1 ? 'the chapter' : 'the chapters'} either side are live`
                  : 'the whole course'}
              </span>
            </figcaption>

            <GridMiniMap
              ringed={tile}
              links={neighbours}
              label={`The course. Chapter ${number} is ringed, on tile ${position?.col}, ${position?.row}.`}
              className="w-[384px] max-w-full"
            />

            <p className="t-caption mt-5">
              {before ? `previous — ${before.title}` : 'this is the first chapter'}
              {' · '}
              {after ? `next — ${after.title}` : 'this is the last chapter'}
            </p>
          </figure>
        )}

        <div className="pt-11 pb-8">
          <button
            onClick={onClose}
            className="tap t-label text-accent-deep underline underline-offset-4 decoration-rule hover:decoration-current transition-colors cursor-pointer"
          >
            ← back to the map
          </button>
        </div>

        {/**
         * The drop folio, closing the chapter the way the landing page closes the issue.
         *
         * No running head above, deliberately: this chapter already opens with the masthead and a
         * breadcrumb naming its number and title, so a running head would be the third place on one
         * screen saying the same thing. A folio is the half of the pair that adds something — it
         * says where you are in the sequence, at the point where you have finished.
         */}
        <div className="h-[3px] bg-ink" />
        <p className="t-caption text-center pt-4 pb-8">
          — {number} of {CHAPTER_TILES.length} —
        </p>
      </div>
    </div>
  );
}

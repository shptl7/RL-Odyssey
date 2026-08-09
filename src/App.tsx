import { Suspense, lazy, useState } from 'react';
import Hero from './components/Hero';
import Gridworld from './components/Gridworld';
import ProgressDashboard from './components/ProgressDashboard';
import Resources from './components/Resources';

/**
 * Both of these are already rendered only when something asks for them; splitting the import is
 * what makes that saving real. `ModuleDetail` reaches every chapter's theory narrative, so a static
 * import put roughly 65 kB of prose — ten chapters of it — into the entry chunk, to be parsed and
 * evaluated on a page that shows none of it. Measured: the entry chunk went from 44.3 kB to 17.9 kB
 * and LCP from 1732 ms to 1536 ms on a 4x-throttled profile.
 */
const ModuleDetail = lazy(() => import('./components/ModuleDetail'));
const CheatSheetModal = lazy(() => import('./components/CheatSheetModal'));

/**
 * The index too, and for the same reason — found by measuring after it landed rather than by
 * thinking about it first.
 *
 * `backIndex.ts` reads the margin glosses to get its section references, so importing it imports
 * every chapter's narrative, which put the whole 65 kB of prose straight back into the entry chunk
 * the split above exists to keep it out of. Measured: 141.1 kB with the static import, 57.9 kB
 * without. The index sits at the foot of the issue behind `content-visibility: auto`, so nobody is
 * waiting on it.
 */
const BackIndex = lazy(() => import('./components/BackIndex'));
import MathBlock from './components/MathBlock';
import { Colophon, CropMarks, RegistrationTarget } from './components/PrintFurniture';
import { labCount } from './components/labRegistry';
import { useModuleRoute } from './hooks/useModuleRoute';
import { scrollToId, scrollToTop } from './utils/scroll';
import { modules } from './data/curriculum';
import { ACCENT } from './utils/palette';

/**
 * Three links, lowercase, in mono. The header is not sticky, which is also why nothing here tracks
 * the section in view any more: an active-item highlight on a header that has scrolled out of sight
 * marks nothing for anyone, so `useActiveSection` went with it.
 */
const NAV_ITEMS = [
  { id: 'curriculum', label: 'chapters' },
  { id: 'equations', label: 'figures' },
  { id: 'resources', label: 'about' },
] as const;

const MODULE_IDS = modules.map(m => m.id);

/* Summed from the registry rather than typed, for the same reason the folio counts chapters:
   the README already went stale on this number four times. */
const LAB_COUNT = MODULE_IDS.reduce((total, id) => total + labCount(id), 0);

const NUMBER_WORDS = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six',
  'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
];

/**
 * The masthead folio. Derived at build from the curriculum rather than typed, so it cannot end up
 * claiming eight chapters after a ninth lands — the same drift the README counts used to have.
 *
 * It is a folio, not a control: nothing here is clickable.
 */
const FOLIO = `no. 01 · ${NUMBER_WORDS[modules.length] ?? modules.length} chapters · two inks`;

const EQUATIONS = [
  { name: 'Bellman Expectation (v_π)', latex: 'v_\\pi(s) = \\sum_a \\pi(a|s) \\sum_{s\',r} p(s\',r|s,a)[r + \\gamma v_\\pi(s\')]', color: ACCENT, module: 'MDPs' },
  { name: 'Bellman Optimality (v*)', latex: 'v_*(s) = \\max_a \\sum_{s\',r} p(s\',r|s,a)[r + \\gamma v_*(s\')]', color: ACCENT, module: 'Dynamic Programming' },
  { name: 'Q-Learning Control Update', latex: 'Q(S_t,A_t) \\leftarrow Q(S_t,A_t) + \\alpha [R_{t+1} + \\gamma \\max_a Q(S_{t+1},a) - Q(S_t,A_t)]', color: ACCENT, module: 'TD Learning' },
  { name: 'SARSA (On-Policy Control)', latex: 'Q(S_t,A_t) \\leftarrow Q(S_t,A_t) + \\alpha [R_{t+1} + \\gamma Q(S_{t+1},A_{t+1}) - Q(S_t,A_t)]', color: ACCENT, module: 'TD Learning' },
  { name: 'Policy Gradient Theorem', latex: '\\nabla_\\theta J(\\theta) = \\mathbb{E}_\\pi \\left[ \\nabla_\\theta \\ln \\pi(A_t|S_t,\\theta) \\cdot Q_\\pi(S_t,A_t) \\right]', color: ACCENT, module: 'Policy Gradients' },
  { name: 'PPO Clipped Surrogate', latex: 'L^{CLIP}(\\theta) = \\hat{\\mathbb{E}}_t \\left[ \\min(r_t(\\theta)\\hat{A}_t, \\text{clip}(r_t(\\theta), 1-\\epsilon, 1+\\epsilon)\\hat{A}_t) \\right]', color: ACCENT, module: 'Modern DRL' },
];

export default function App() {
  const [showCheatSheet, setShowCheatSheet] = useState(false);
  const { moduleId, unknownId, figure, section, openModule, closeModule } = useModuleRoute(MODULE_IDS);

  return (
    <div className="min-h-screen bg-paper text-ink relative">
      {/* The trim marks, at the corners of the content box. They and the target ship together. */}
      <CropMarks />

      {/* Everything the landing page is, wrapped so the print stylesheet can set it aside when a
          chapter is open — an unfixed dialog is a sibling in the flow, and printing a chapter
          should not mean printing the whole issue in front of it. */}
      <div id="issue">

      <a
        href="#curriculum"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-3 focus:rounded-lg focus:bg-accent focus:text-ink focus:font-medium"
      >
        Skip to curriculum
      </a>

      {/**
       * The masthead: the classic thick/thin pair, wordmark against folio, then the nav below.
       *
       * Not sticky and no hamburger — there are three links, and a masthead that follows you down
       * the page is a toolbar wearing a masthead's clothes.
       */}
      <header>
        <div className="max-w-[960px] mx-auto px-6">
          {/* Above the masthead and hard right, where a reader would never reach for a control. */}
          <div className="pt-4 pb-3">
            <RegistrationTarget />
          </div>

          <div className="h-[3px] bg-ink" />

          {/* Wraps rather than squeezing. Below about 560px the wordmark and the folio cannot sit
              on one line, and shrinking the wordmark to fit broke it across two lines with the
              second one indented — so the folio drops beneath it instead. */}
          <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1 py-4">
            <button
              onClick={scrollToTop}
              className="wordmark font-serif text-[29px] leading-9 text-ink whitespace-nowrap cursor-pointer hover:text-accent-deep transition-colors"
            >
              RL Odyssey
              <span className="sr-only"> — back to top</span>
            </button>

            {/* Static, and derived. A folio states where you are; it does not take you anywhere. */}
            <p className="t-caption cap-align-folio">{FOLIO}</p>
          </div>

          <div className="h-[0.75px] bg-ink" />

          <nav className="flex items-baseline gap-5 py-3">
            {NAV_ITEMS.map(item => (
              <button
                key={item.id}
                onClick={() => scrollToId(item.id)}
                /* Mono, not an eyebrow. Eyebrows are uppercased in CSS, and Chrome computes an
                   accessible name from rendered text — so `t-eyebrow` here would rename these three
                   buttons to CHAPTERS, FIGURES and ABOUT for a screen reader and for the tests that
                   look for them. */
                className="tap t-caption hover:text-ink transition-colors cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <Hero />

      {/**
       * This site's 404. A hash naming a chapter that does not exist used to render the landing page
       * with no acknowledgement at all, which reads as a broken link rather than a wrong one. It
       * gives direction instead of an apology: the ten that do exist are immediately below it.
       */}
      {unknownId && (
        <section className="px-6 pb-11" role="status">
          <div className="panel-sunk max-w-[720px] mx-auto px-6 py-5">
            <p className="t-caption mb-2">no such chapter</p>
            <p className="t-body text-ink-soft">
              Nothing here is called <span className="font-mono text-ink">{unknownId}</span>. The ten
              chapters that do exist are on the map below, in the order they are meant to be read.
            </p>
          </div>
        </section>
      )}

      <Gridworld onOpenModule={openModule} />

      <ProgressDashboard onSelectModule={openModule} />

      {/* Each equation is a figure, so it takes a mono figure number and a mono caption. */}
      <section className="defer-layout py-24 px-6 scroll-mt-8" id="equations">
        <div className="max-w-[960px] mx-auto">
          <div className="mb-11 max-w-[720px]">
            <p className="t-eyebrow mb-4">the equations, rendered</p>
            <h2 className="t-h2 mb-4">The mathematical backbone</h2>
            <p className="t-deck">
              From the Bellman expectation equation to the clipped surrogate objective. Each one is
              derived in place in the chapter it belongs to.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {EQUATIONS.map((eq, i) => (
              <figure key={eq.name} className="border-t border-rule pt-4">
                <figcaption className="t-caption mb-3">
                  eq. {String(i + 1).padStart(2, '0')} — {eq.module.toLowerCase()}
                </figcaption>
                <h3 className="t-h3 mb-4">{eq.name}</h3>
                {/* A wide formula scrolls sideways, and a region that scrolls has to be reachable by keyboard — axe calls this scrollable-region-focusable, and it is the one violation the audit found. */}
                {/* Unboxed, like the chapters' equations: the fill and radius here were the last of
                    that idiom left on the site, missed because this section is on the landing page
                    and the sweep went through the chapter template. */}
                <div className="equation-body" tabIndex={0}>
                  <div className="min-w-0">
                    <MathBlock latex={eq.latex} display />
                  </div>
                </div>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* The cheat sheet moved here when the roadmap's card grid became Figure 1. It is a reference
          document, and this is the reference section — the header's "about" link. */}
      <Resources onOpenCheatSheet={() => setShowCheatSheet(true)} />

      {/* Closing action: one button, one line beside it. */}
      <section className="defer-layout px-6 pb-24">
        <div className="max-w-[960px] mx-auto flex flex-wrap items-center gap-5 border-t border-rule pt-11">
          <button
            onClick={() => openModule(modules[0].id)}
            className="px-6 py-3 rounded-[20px] bg-accent text-ink t-label cursor-pointer hover:bg-accent-deep hover:text-paper transition-colors"
          >
            open the first chapter
          </button>
          <p className="t-body text-ink-soft">
            No account, and no server — the whole curriculum runs in this tab.
          </p>
        </div>
      </section>

      {/* The index, where a volume puts one: after the last section and before the colophon. It is
          also the only way into this site that is not a chapter, which is the reason it is here and
          not the reason it is set the way it is. */}
      {/* No fallback: it is the last thing on the page, behind `content-visibility: auto`, and a
          spinner at the foot of an issue would be announcing a wait nobody is having. */}
      <Suspense fallback={null}>
        <BackIndex />
      </Suspense>

      {/* The masthead's rule pair, mirrored: thin first, then thick, so the page closes the way it
          opened. Still no source-repo or contact line: the deployed URL is a property of wherever
          this is published, and the one place that knows it is the build — so it goes into the
          metadata `absoluteSocialUrls()` writes, not into a footer that would be wrong on every
          fork and every local copy. */}
      {/* The full colophon now, above the closing rules — it is the last thing in the issue, which
          is where a printer puts it. The one-line version that used to sit in the footer said the
          three typefaces and nothing else; this one states the measured numbers and computes them. */}
      <Colophon chapters={modules.length} labs={LAB_COUNT} />

      <footer className="px-6 pb-11">
        <div className="max-w-[960px] mx-auto">
          <div className="h-[0.75px] bg-ink" />

          <div className="py-4 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1">
            <p className="t-caption">
              mit licence · after Sutton &amp; Barto, <cite className="not-italic">Reinforcement
              Learning: An Introduction</cite>, 2nd edition
            </p>
            <p className="t-caption">no. 01 · two inks · set in three faces</p>
          </div>

          <div className="h-[3px] bg-ink" />

          <p className="t-caption text-center pt-4">— 1 —</p>
        </div>
      </footer>

      {/**
       * No fallback: the chunk arrives in a few tens of milliseconds from cache and the map is still
       * on screen underneath, so a spinner would flash rather than inform. A deep link is the one
       * case where the wait is visible, and an empty frame there is better than a spinner that
       * replaces the page with a message about itself.
       */}
      </div>

      <Suspense fallback={null}>
        {/* Keyed by chapter, so each one mounts fresh. Without it React reuses the instance and
            a chapter opened from the previous one inherits its tab and its scroll position. */}
        {/* Keyed on the chapter alone, not on the figure: a figure link within a chapter must not
            remount it, or following one would tear down and rebuild every lab on the tab it is
            trying to scroll to. The figure arrives as a prop and is handled by an effect. */}
        {moduleId && (
          <ModuleDetail
            key={moduleId}
            moduleId={moduleId}
            figure={figure}
            section={section}
            onClose={closeModule}
          />
        )}

        {showCheatSheet && <CheatSheetModal onClose={() => setShowCheatSheet(false)} />}
      </Suspense>
    </div>
  );
}

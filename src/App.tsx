import { useState } from 'react';
import Hero from './components/Hero';
import CurriculumRoadmap from './components/CurriculumRoadmap';
import ProgressDashboard from './components/ProgressDashboard';
import ModuleDetail from './components/ModuleDetail';
import Resources from './components/Resources';
import CheatSheetModal from './components/CheatSheetModal';
import MathBlock from './components/MathBlock';
import { useProgress } from './hooks/progressContext';
import { useModuleRoute } from './hooks/useModuleRoute';
import { useActiveSection } from './hooks/useActiveSection';
import { scrollToId, scrollToTop } from './utils/scroll';
import { modules } from './data/curriculum';
import { ACCENT } from './utils/palette';

const NAV_ITEMS = [
  { id: 'curriculum', label: 'Curriculum', icon: '📚' },
  { id: 'progress', label: 'Progress', icon: '📊' },
  { id: 'equations', label: 'Equations', icon: '📐' },
  { id: 'resources', label: 'Resources', icon: '🔗' },
] as const;

const SECTION_IDS = NAV_ITEMS.map(item => item.id);

const MODULE_IDS = modules.map(m => m.id);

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
  const { moduleId, openModule, closeModule } = useModuleRoute(MODULE_IDS);
  const activeSection = useActiveSection(SECTION_IDS);
  const { completionPercentage } = useProgress();

  const completion = completionPercentage(modules.length);

  return (
    <div className="min-h-screen bg-paper text-ink">
      <a
        href="#curriculum"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-accent-cyan focus:text-dark-900 focus:font-bold"
      >
        Skip to curriculum
      </a>

      {/* Navigation */}
      <nav className="fixed top-0 left-0 right-0 z-40 glass-card border-b border-white/5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-2">
          <button
            onClick={scrollToTop}
            className="flex items-center gap-2 group cursor-pointer shrink-0"
            aria-label="RL Odyssey — back to top"
          >
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-accent-cyan to-accent-purple flex items-center justify-center text-dark-900 font-black text-sm relative">
              RL
              {completion > 0 && completion < 100 && (
                <div
                  className="absolute -bottom-0.5 left-0 h-0.5 bg-accent-teal rounded-full"
                  style={{ width: `${completion}%` }}
                />
              )}
            </div>
            <span className="text-sm font-bold text-white hidden sm:inline group-hover:text-accent-cyan transition-colors">
              RL Odyssey
            </span>
          </button>

          <div className="flex items-center gap-1 sm:gap-1.5">
            {NAV_ITEMS.map(item => (
              <button
                key={item.id}
                onClick={() => scrollToId(item.id)}
                aria-current={activeSection === item.id ? 'true' : undefined}
                className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  activeSection === item.id
                    ? 'bg-accent-cyan/10 text-accent-cyan'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <span className="sm:hidden" aria-hidden="true">{item.icon}</span>
                <span className="hidden sm:inline">{item.label}</span>
                <span className="sr-only sm:hidden">{item.label}</span>
              </button>
            ))}

            <button
              onClick={() => setShowCheatSheet(true)}
              className="ml-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-gradient-to-r from-accent-amber to-accent-orange text-dark-900 hover:scale-105 transition-transform cursor-pointer shadow-md flex items-center gap-1 shrink-0"
            >
              <span aria-hidden="true">⚡</span>
              <span className="hidden sm:inline">Cheat Sheet</span>
              <span className="sr-only sm:hidden">Open cheat sheet</span>
            </button>
          </div>
        </div>
      </nav>

      <Hero onExplore={() => scrollToId('curriculum')} />

      <CurriculumRoadmap
        onSelectModule={openModule}
        onOpenCheatSheet={() => setShowCheatSheet(true)}
      />

      <ProgressDashboard onSelectModule={openModule} />

      {/* Equation Gallery */}
      <section className="py-24 px-6 scroll-mt-20" id="equations">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-accent-purple/10 border border-accent-purple/20 text-accent-purple text-xs font-mono mb-4">
              Mathematical Foundations
            </div>
            <h2 className="text-4xl sm:text-5xl font-black mb-4">
              <span className="gradient-text">The RL Equation Gallery</span>
            </h2>
            <p className="text-slate-400 text-lg max-w-2xl mx-auto">
              The essential mathematical backbone of reinforcement learning — from Bellman expectation equations
              to clipped surrogate policy gradient objectives — rendered in KaTeX.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {EQUATIONS.map(eq => (
              <div key={eq.name} className="glass-card rounded-2xl p-6 hover:scale-[1.02] transition-transform border border-white/5">
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-2 h-2 rounded-full" style={{ backgroundColor: eq.color }} />
                  <span className="text-xs font-mono text-slate-500">{eq.module}</span>
                </div>
                <div className="text-sm font-bold text-white mb-3">{eq.name}</div>
                <div className="bg-dark-800 rounded-xl p-4 overflow-x-auto border border-white/5">
                  <div className="text-center min-w-0">
                    <MathBlock latex={eq.latex} display />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <Resources />

      {/* Footer */}
      <footer className="py-12 px-6 border-t border-white/5">
        <div className="max-w-7xl mx-auto text-center">
          <div className="text-2xl font-black gradient-text mb-2">RL Odyssey</div>
          <p className="text-sm text-slate-400 mb-2">
            An interactive visual master guide to Reinforcement Learning
          </p>
          <p className="text-xs text-slate-600 mb-6">
            Based on "Reinforcement Learning: An Introduction" by Richard S. Sutton and Andrew G. Barto (2nd Edition)
          </p>
          <div className="flex items-center justify-center gap-6 text-xs text-slate-500 flex-wrap">
            <span>React 19</span>
            <span aria-hidden="true">•</span>
            <span>TypeScript</span>
            <span aria-hidden="true">•</span>
            <span>Tailwind CSS 4</span>
            <span aria-hidden="true">•</span>
            <span>KaTeX Math</span>
            <span aria-hidden="true">•</span>
            <span>Canvas 2D Physics</span>
          </div>
        </div>
      </footer>

      {moduleId && <ModuleDetail moduleId={moduleId} onClose={closeModule} />}

      {showCheatSheet && <CheatSheetModal onClose={() => setShowCheatSheet(false)} />}
    </div>
  );
}

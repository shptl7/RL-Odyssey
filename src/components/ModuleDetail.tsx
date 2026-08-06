import { Suspense, lazy, useState, useEffect } from 'react';
import { modules } from '../data/curriculum';
import { theoryFor } from '../data/theory';
import MathBlock from './MathBlock';
import TheoryNarrative from './TheoryNarrative';
import { useProgress } from '../hooks/progressContext';
import { useDialog } from '../hooks/useDialog';

/**
 * Labs are code-split. Only the theory tab is needed to open a module, and the simulations
 * are by far the bulk of the bundle — loading all twenty-two lab components up front meant every
 * visitor paid for twenty-one labs they hadn't opened.
 */
const BanditSimulator = lazy(() => import('./BanditSimulator'));
const ExplorationShowdown = lazy(() => import('./ExplorationShowdown'));
const GridWorldDP = lazy(() => import('./GridWorldDP'));
const CliffWalking = lazy(() => import('./CliffWalking'));
const BlackjackMC = lazy(() => import('./BlackjackMC'));
const DynaMaze = lazy(() => import('./DynaMaze'));
const ModelIsWrong = lazy(() => import('./ModelIsWrong'));
const FunctionApprox = lazy(() => import('./FunctionApprox'));
const BairdCounterexample = lazy(() => import('./BairdCounterexample'));
const PolicyGradient = lazy(() => import('./PolicyGradient'));
const MDPVisualizer = lazy(() => import('./MDPVisualizer'));
const EligibilityTraces = lazy(() => import('./EligibilityTraces'));
const SarsaLambda = lazy(() => import('./SarsaLambda'));
const DQNVisualizer = lazy(() => import('./DQNVisualizer'));
const ActorCriticDiagram = lazy(() => import('./ActorCriticDiagram'));
const CartPole = lazy(() => import('./CartPole'));
const MountainCar = lazy(() => import('./MountainCar'));
const AlgorithmComparison = lazy(() => import('./AlgorithmComparison'));
const CodeSnippets = lazy(() => import('./CodeSnippets'));
const PPOVisualizer = lazy(() => import('./PPOVisualizer'));
const BackupTreeVisualizer = lazy(() => import('./BackupTreeVisualizer'));
const PolicyLandscape2D = lazy(() => import('./PolicyLandscape2D'));

function LabFallback() {
  return (
    <div className="h-48 flex items-center justify-center text-sm text-slate-500" role="status">
      <span className="animate-pulse">Loading lab…</span>
    </div>
  );
}

interface Props {
  moduleId: string;
  onClose: () => void;
}

const visualizationMap: Record<string, React.ComponentType> = {
  bandits: BanditSimulator,
  mdps: MDPVisualizer,
  dp: GridWorldDP,
  td: CliffWalking,
  mc: BlackjackMC,
  planning: DynaMaze,
  fa: FunctionApprox,
  triad: BairdCounterexample,
  traces: EligibilityTraces,
  pg: PolicyGradient,
};

// Extra visualizations per module
const extraVisualizations: Record<string, { title: string; component: React.ComponentType }[]> = {
  bandits: [
    { title: 'Exploration Race: ε-Greedy vs UCB1 vs Thompson Sampling vs Optimistic', component: ExplorationShowdown },
  ],
  mdps: [
    { title: 'Bellman Backup Trees Explorer', component: BackupTreeVisualizer },
  ],
  dp: [
    { title: 'Bellman Expectation & Optimality Backup Trees', component: BackupTreeVisualizer },
  ],
  td: [
    { title: 'Learning Curves Comparison', component: AlgorithmComparison },
    { title: 'Backup Tree Dynamics', component: BackupTreeVisualizer },
  ],
  planning: [
    { title: 'When the Model Is Wrong: Dyna-Q vs Dyna-Q+', component: ModelIsWrong },
  ],
  fa: [
    { title: 'Deep Q-Network (DQN) Forward Pass & Replay', component: DQNVisualizer },
    { title: 'CartPole-v1 Physics Environment', component: CartPole },
    { title: 'MountainCar-v0 Momentum Environment', component: MountainCar },
  ],
  traces: [
    { title: 'SARSA(λ) on Cliff Walking', component: SarsaLambda },
  ],
  pg: [
    { title: 'PPO Clipped Surrogate Objective Visualizer', component: PPOVisualizer },
    { title: '2D Non-Convex Policy Gradient Landscape & Vector Field', component: PolicyLandscape2D },
    { title: 'Actor-Critic (A2C) Data Flow Architecture', component: ActorCriticDiagram },
    { title: 'PyTorch / NumPy Reference Code Implementations', component: CodeSnippets },
  ],
};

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

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="module-detail-title"
      tabIndex={-1}
      className="fixed inset-0 z-50 overflow-auto bg-dark-900/95 backdrop-blur-sm focus:outline-none"
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-6">
          <div className="flex items-center gap-4">
            <span className="text-4xl sm:text-5xl" aria-hidden="true">{mod.icon}</span>
            <div>
              <div className="text-sm font-mono text-slate-500 mb-1">{mod.chapter}</div>
              <h2 id="module-detail-title" className="text-2xl sm:text-4xl font-black text-white">{mod.title}</h2>
              <p className="text-slate-400 italic mt-1">{mod.subtitle}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => toggleModuleComplete(moduleId)}
              aria-pressed={isComplete}
              className={`px-4 py-2 rounded-xl text-sm font-medium transition-all cursor-pointer ${
                isComplete
                  ? 'bg-accent-teal/20 text-accent-teal border border-accent-teal/30'
                  : 'glass-card text-slate-400 hover:text-white'
              }`}
            >
              {isComplete ? '✓ Completed' : 'Mark Complete'}
            </button>
            <button
              onClick={onClose}
              aria-label="Close module"
              className="p-3 rounded-xl glass-card text-slate-400 hover:text-white transition-colors text-xl cursor-pointer"
            >
              <span aria-hidden="true">✕</span>
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div role="tablist" aria-label="Module sections" className="flex items-center gap-1 mb-8 glass-card rounded-xl p-1 w-fit max-w-full">
          {([
            { id: 'learn', label: '📖 Theory & Math' },
            { id: 'practice', label: `🎮 Interactive Labs (${labCount})` },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-accent-cyan/20 text-accent-cyan'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Learn Tab */}
        {activeTab === 'learn' && (
          <>
            {/* Key Insight */}
            <div className="glass-card rounded-2xl p-6 mb-8 glow-border" style={{ ['--glow-color' as string]: mod.colorAccent }}>
              <div className="flex items-start gap-3">
                <span className="text-2xl">💡</span>
                <div>
                  <div className="text-sm font-bold text-slate-300 mb-1">Key Insight</div>
                  <p className="text-lg text-white/90 leading-relaxed">{mod.keyInsight}</p>
                </div>
              </div>
            </div>

            {theorySections && (
              <TheoryNarrative sections={theorySections} accent={mod.colorAccent} />
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
              {/* Concepts */}
              <div className="glass-card rounded-2xl p-6">
                <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: mod.colorAccent }} />
                  Core Concepts
                </h3>
                <div className="space-y-2">
                  {mod.concepts.map((concept, i) => (
                    <div key={i} className="flex items-center gap-3 text-sm">
                      <span className="text-xs font-mono w-5 text-slate-600">{String(i + 1).padStart(2, '0')}</span>
                      <span className="text-slate-300">{concept}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Algorithms & Resources */}
              <div className="glass-card rounded-2xl p-6">
                <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: mod.colorAccent }} />
                  Algorithms
                </h3>
                <div className="flex flex-wrap gap-2 mb-6">
                  {mod.algorithms.map((algo, i) => (
                    <span
                      key={i}
                      className="px-3 py-1.5 rounded-lg text-sm font-mono font-medium"
                      style={{ backgroundColor: mod.colorAccent + '15', color: mod.colorAccent }}
                    >
                      {algo}
                    </span>
                  ))}
                </div>

                <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: mod.colorAccent }} />
                  Curated References
                </h3>
                <div className="space-y-2">
                  {mod.resources.map((res, i) => (
                    <a
                      key={i}
                      href={res.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors group"
                    >
                      <span className="text-xs px-1.5 py-0.5 rounded bg-dark-600 text-slate-500 group-hover:text-slate-300">{res.type}</span>
                      <span className="group-hover:underline">{res.title}</span>
                      <span className="text-slate-600 ml-auto">↗</span>
                    </a>
                  ))}
                </div>
              </div>
            </div>

            {/* Formulas */}
            <div className="glass-card rounded-2xl p-6 mb-8">
              <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: mod.colorAccent }} />
                Key Mathematical Formulations
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {mod.formulas.map((formula, i) => (
                  <div key={i} className="bg-dark-800 rounded-xl p-4 border border-white/5">
                    <div className="text-xs font-mono text-slate-500 mb-2">{formula.name}</div>
                    <div className="text-center overflow-x-auto py-2">
                      <MathBlock latex={formula.latex} display />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {/* Practice Tab */}
        {activeTab === 'practice' && (
          <div className="space-y-8">
            {/* Primary Interactive Playground */}
            {hasInteractive && VisualizationComponent && (
              <div className="glass-card rounded-2xl p-6">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-lg font-bold text-white flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full animate-pulse" style={{ backgroundColor: mod.colorAccent }} />
                    Interactive Lab: {mod.title}
                  </h3>
                  <span className="text-xs font-mono text-slate-500">Primary Simulation</span>
                </div>
                <p className="text-sm text-slate-400 mb-6">{mod.vizDescription}</p>
                <Suspense fallback={<LabFallback />}>
                  <VisualizationComponent />
                </Suspense>
              </div>
            )}

            {/* Extra visualizations */}
            {extraViz.map((viz, i) => (
              <div key={i} className="glass-card rounded-2xl p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-bold text-white flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: mod.colorAccent }} />
                    {viz.title}
                  </h3>
                  <span className="text-xs font-mono text-accent-cyan">Lab #{i + 2}</span>
                </div>
                <Suspense fallback={<LabFallback />}>
                  <viz.component />
                </Suspense>
              </div>
            ))}
          </div>
        )}

        {/* Back button */}
        <div className="text-center pb-8 pt-4">
          <button
            onClick={onClose}
            className="px-6 py-3 rounded-xl glass-card text-slate-400 hover:text-white transition-colors font-medium cursor-pointer"
          >
            ← Back to Roadmap
          </button>
        </div>
      </div>
    </div>
  );
}

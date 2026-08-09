import { lazy, type ComponentType } from 'react';

/**
 * Which labs belong to which chapter.
 *
 * This used to live inside `ModuleDetail`, which was fine while the dialog was the only thing that
 * needed to know. Figure 1's tiles now announce "Chapter 03, Dynamic Programming, 2 labs", and a
 * hand-written count on the landing page would be the fifth thing in this project to drift from the
 * source it describes. So the registry moved out and both read it.
 *
 * Labs are code-split. Only the theory tab is needed to open a module, and the simulations are by
 * far the bulk of the bundle — loading all twenty-two lab components up front meant every visitor
 * paid for twenty-one labs they hadn't opened. Naming them here does not load them; `lazy` only
 * records the import.
 */

const BanditSimulator = lazy(() => import('./BanditSimulator'));
const ExplorationShowdown = lazy(() => import('./ExplorationShowdown'));
const GridWorldDP = lazy(() => import('./GridWorldDP'));
const CliffWalking = lazy(() => import('./CliffWalking'));
const NStepReturns = lazy(() => import('./NStepReturns'));
const BlackjackMC = lazy(() => import('./BlackjackMC'));
const DynaMaze = lazy(() => import('./DynaMaze'));
const ModelIsWrong = lazy(() => import('./ModelIsWrong'));
const PrioritisedSweeping = lazy(() => import('./PrioritisedSweeping'));
const ExpectedVsSample = lazy(() => import('./ExpectedVsSample'));
const TrajectorySampling = lazy(() => import('./TrajectorySampling'));
const MonteCarloTreeSearch = lazy(() => import('./MonteCarloTreeSearch'));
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

/** One primary lab per module. */
export const visualizationMap: Record<string, ComponentType> = {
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

/** Everything else a chapter ships, in the order it appears on the labs tab. */
export const extraVisualizations: Record<string, { title: string; component: ComponentType }[]> = {
  bandits: [
    { title: 'Four Ways to Decide What to Try Next', component: ExplorationShowdown },
  ],
  mdps: [
    { title: 'Bellman Backup Trees', component: BackupTreeVisualizer },
  ],
  dp: [
    { title: 'Expectation and Optimality Backups, as Trees', component: BackupTreeVisualizer },
  ],
  td: [
    { title: 'Learning Curves, Side by Side', component: AlgorithmComparison },
    { title: 'n-Step Returns on the 19-State Walk', component: NStepReturns },
    { title: 'Backup Trees for the One-Step Updates', component: BackupTreeVisualizer },
  ],
  planning: [
    { title: 'When the Model Is Wrong: Dyna-Q vs Dyna-Q+', component: ModelIsWrong },
    { title: 'Prioritised Sweeping vs Uniform Planning', component: PrioritisedSweeping },
    { title: 'Expected vs Sample Updates', component: ExpectedVsSample },
    { title: 'Trajectory Sampling vs Exhaustive Sweeps', component: TrajectorySampling },
    { title: 'Monte Carlo Tree Search at Decision Time', component: MonteCarloTreeSearch },
  ],
  fa: [
    { title: 'A Deep Q-Network: Forward Pass and Replay Buffer', component: DQNVisualizer },
    { title: 'CartPole, and the Physics Underneath It', component: CartPole },
    { title: 'MountainCar, Where the Goal Cannot Be Reached Directly', component: MountainCar },
  ],
  traces: [
    { title: 'SARSA(λ) on Cliff Walking', component: SarsaLambda },
  ],
  pg: [
    { title: 'The Clipped Surrogate Objective PPO Optimises', component: PPOVisualizer },
    { title: 'A Two-Parameter Policy Landscape, and the Gradient Across It', component: PolicyLandscape2D },
    { title: 'What Flows Where in an Actor-Critic', component: ActorCriticDiagram },
    { title: 'The Same Algorithms in PyTorch and NumPy', component: CodeSnippets },
  ],
};

/** How many lab slots a chapter has. Derived, so it cannot disagree with what the dialog renders. */
export function labCount(moduleId: string): number {
  return (visualizationMap[moduleId] ? 1 : 0) + (extraVisualizations[moduleId]?.length ?? 0);
}

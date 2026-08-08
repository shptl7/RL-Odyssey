import { useState } from 'react';
import MathBlock from './MathBlock';
import { ACCENT, ACCENT_DEEP, HEAT, INK, INK_SOFT, PAPER, PAPER_SUNK } from '../utils/palette';

interface BackupDiagramType {
  id: string;
  name: string;
  category: 'Dynamic Programming' | 'Temporal Difference' | 'Monte Carlo';
  latex: string;
  insight: string;
  nodes: { type: 'state' | 'action'; label: string; x: number; y: number; root?: boolean; leaf?: boolean }[];
  edges: { from: number; to: number; label?: string; isMax?: boolean }[];
}

const BACKUP_DIAGRAMS: BackupDiagramType[] = [
  {
    id: 'v_pi',
    name: 'State Value v_π(s) (DP)',
    category: 'Dynamic Programming',
    latex: 'v_\\pi(s) = \\sum_{a} \\pi(a|s) \\sum_{s\', r} p(s\',r|s,a)[r + \\gamma v_\\pi(s\')]',
    insight: 'Root state s averages over all actions π(a|s), then averages over all transition outcomes s\' and rewards r.',
    nodes: [
      { type: 'state', label: 's', x: 200, y: 40, root: true },
      { type: 'action', label: 'a₁', x: 120, y: 110 },
      { type: 'action', label: 'a₂', x: 280, y: 110 },
      { type: 'state', label: "s'₁", x: 80, y: 180, leaf: true },
      { type: 'state', label: "s'₂", x: 160, y: 180, leaf: true },
      { type: 'state', label: "s'₃", x: 240, y: 180, leaf: true },
      { type: 'state', label: "s'₄", x: 320, y: 180, leaf: true },
    ],
    edges: [
      { from: 0, to: 1, label: 'π(a₁|s)' },
      { from: 0, to: 2, label: 'π(a₂|s)' },
      { from: 1, to: 3, label: 'p, r₁' },
      { from: 1, to: 4, label: 'p, r₂' },
      { from: 2, to: 5, label: 'p, r₃' },
      { from: 2, to: 6, label: 'p, r₄' },
    ]
  },
  {
    id: 'v_star',
    name: 'Bellman Optimality v_*(s) (DP)',
    category: 'Dynamic Programming',
    latex: 'v_*(s) = \\max_{a} \\sum_{s\', r} p(s\',r|s,a)[r + \\gamma v_*(s\')]',
    insight: 'The value of the state is the maximum over all actions, followed by expected environment transitions.',
    nodes: [
      { type: 'state', label: 's', x: 200, y: 40, root: true },
      { type: 'action', label: 'a₁', x: 120, y: 110 },
      { type: 'action', label: 'a₂', x: 280, y: 110 },
      { type: 'state', label: "s'₁", x: 80, y: 180, leaf: true },
      { type: 'state', label: "s'₂", x: 160, y: 180, leaf: true },
      { type: 'state', label: "s'₃", x: 240, y: 180, leaf: true },
      { type: 'state', label: "s'₄", x: 320, y: 180, leaf: true },
    ],
    edges: [
      { from: 0, to: 1, label: 'max', isMax: true },
      { from: 0, to: 2, label: 'max', isMax: true },
      { from: 1, to: 3, label: 'p' },
      { from: 1, to: 4, label: 'p' },
      { from: 2, to: 5, label: 'p' },
      { from: 2, to: 6, label: 'p' },
    ]
  },
  {
    id: 'td0',
    name: 'TD(0) Prediction (Sample Backup)',
    category: 'Temporal Difference',
    latex: 'V(S_t) \\leftarrow V(S_t) + \\alpha [R_{t+1} + \\gamma V(S_{t+1}) - V(S_t)]',
    insight: 'Samples a SINGLE transition outcome (Sₜ → Aₜ → Sₜ₊₁) and bootstraps immediately from V(Sₜ₊₁).',
    nodes: [
      { type: 'state', label: 'Sₜ', x: 200, y: 40, root: true },
      { type: 'action', label: 'Aₜ', x: 200, y: 110 },
      { type: 'state', label: 'Sₜ₊₁', x: 200, y: 180, leaf: true },
    ],
    edges: [
      { from: 0, to: 1, label: 'sample' },
      { from: 1, to: 2, label: 'Rₜ₊₁' },
    ]
  },
  {
    id: 'sarsa',
    name: 'SARSA (On-Policy TD Control)',
    category: 'Temporal Difference',
    latex: 'Q(S_t,A_t) \\leftarrow Q(S_t,A_t) + \\alpha [R_{t+1} + \\gamma Q(S_{t+1},A_{t+1}) - Q(S_t,A_t)]',
    insight: 'Updates action-value Q(Sₜ, Aₜ) using the action Aₜ₊₁ actually selected by the current policy π.',
    nodes: [
      { type: 'action', label: 'Sₜ, Aₜ', x: 200, y: 40, root: true },
      { type: 'state', label: 'Sₜ₊₁', x: 200, y: 110 },
      { type: 'action', label: 'Aₜ₊₁', x: 200, y: 180, leaf: true },
    ],
    edges: [
      { from: 0, to: 1, label: 'Rₜ₊₁' },
      { from: 1, to: 2, label: 'π(Aₜ₊₁|Sₜ₊₁)' },
    ]
  },
  {
    id: 'q_learning',
    name: 'Q-Learning (Off-Policy TD Control)',
    category: 'Temporal Difference',
    latex: 'Q(S_t,A_t) \\leftarrow Q(S_t,A_t) + \\alpha [R_{t+1} + \\gamma \\max_a Q(S_{t+1},a) - Q(S_t,A_t)]',
    insight: 'Takes action Aₜ, lands in Sₜ₊₁, and updates toward the maximum over ALL possible actions max_a Q(Sₜ₊₁, a).',
    nodes: [
      { type: 'action', label: 'Sₜ, Aₜ', x: 200, y: 40, root: true },
      { type: 'state', label: 'Sₜ₊₁', x: 200, y: 110 },
      { type: 'action', label: 'a₁', x: 130, y: 180, leaf: true },
      { type: 'action', label: 'a₂', x: 200, y: 180, leaf: true },
      { type: 'action', label: 'a₃', x: 270, y: 180, leaf: true },
    ],
    edges: [
      { from: 0, to: 1, label: 'Rₜ₊₁' },
      { from: 1, to: 2, label: 'max', isMax: true },
      { from: 1, to: 3, label: 'max', isMax: true },
      { from: 1, to: 4, label: 'max', isMax: true },
    ]
  },
  {
    id: 'mc',
    name: 'Monte Carlo (Full Episode Trajectory)',
    category: 'Monte Carlo',
    latex: 'V(S_t) \\leftarrow V(S_t) + \\alpha [G_t - V(S_t)] \\quad \\text{where } G_t = \\sum_{k=0}^{T-t-1} \\gamma^k R_{t+k+1}',
    insight: 'Follows an entire sample path all the way to the terminal state before performing any backup.',
    nodes: [
      { type: 'state', label: 'Sₜ', x: 200, y: 30, root: true },
      { type: 'action', label: 'Aₜ', x: 200, y: 70 },
      { type: 'state', label: 'Sₜ₊₁', x: 200, y: 110 },
      { type: 'action', label: 'Aₜ₊₁', x: 200, y: 150 },
      { type: 'state', label: 'Sᴛ (terminal)', x: 200, y: 195, leaf: true },
    ],
    edges: [
      { from: 0, to: 1, label: 'Rₜ₊₁' },
      { from: 1, to: 2 },
      { from: 2, to: 3, label: 'Rₜ₊₂' },
      { from: 3, to: 4, label: 'Rᴛ' },
    ]
  }
];

export default function BackupTreeVisualizer() {
  const [selectedId, setSelectedId] = useState<string>('v_pi');
  const current = BACKUP_DIAGRAMS.find(b => b.id === selectedId)!;

  return (
    <div className="space-y-6">
      {/* Category selector pills */}
      <div role="group" aria-label="Backup diagram" className="flex flex-wrap gap-2">
        {BACKUP_DIAGRAMS.map((item) => (
          <button
            key={item.id}
            onClick={() => setSelectedId(item.id)}
            aria-pressed={selectedId === item.id}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
              selectedId === item.id
                ? 'bg-accent-cyan/20 text-accent-cyan border border-accent-cyan/40 shadow-sm'
                : 'glass-card text-slate-400 hover:text-white'
            }`}
          >
            {item.name}
          </button>
        ))}
      </div>

      {/* Main visual panel */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
        {/* SVG Diagram Canvas */}
        <div className="md:col-span-6 glass-card rounded-2xl p-6 flex flex-col items-center justify-center min-h-[280px] relative overflow-hidden bg-paper">
          <div className="absolute top-3 left-4 text-xs font-mono text-slate-500">
            {current.category}
          </div>

          <svg viewBox="0 0 400 240" className="w-full max-w-[360px] h-auto">
            {/* Draw Edges */}
            {current.edges.map((edge, idx) => {
              const from = current.nodes[edge.from];
              const to = current.nodes[edge.to];
              return (
                <g key={idx}>
                  <line
                    x1={from.x}
                    y1={from.y}
                    x2={to.x}
                    y2={to.y}
                    stroke={edge.isMax ? ACCENT_DEEP : INK_SOFT}
                    strokeWidth={edge.isMax ? 2.5 : 1.5}
                    strokeDasharray={edge.isMax ? '3 3' : undefined}
                  />
                  {edge.label && (
                    <text
                      x={(from.x + to.x) / 2 + 8}
                      y={(from.y + to.y) / 2}
                      fill={INK_SOFT}
                      fontSize="9"
                      fontFamily="JetBrains Mono"
                    >
                      {edge.label}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Draw Nodes */}
            {current.nodes.map((node, idx) => {
              const isState = node.type === 'state';
              return (
                <g key={idx} className="cursor-pointer group">
                  {isState ? (
                    // State Node: Open Circle
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={node.root ? 16 : 13}
                      fill={node.root ? PAPER : node.leaf ? PAPER_SUNK : PAPER}
                      stroke={node.root ? ACCENT : node.leaf ? INK : INK_SOFT}
                      strokeWidth={node.root ? 2.5 : 2}
                    />
                  ) : (
                    // Action Node: Solid Black Circle
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={node.root ? 10 : 8}
                      fill={HEAT[3]}
                      stroke={PAPER}
                      strokeWidth={1.5}
                    />
                  )}

                  <text
                    x={node.x}
                    y={node.y + 3.5}
                    textAnchor="middle"
                    fill={ACCENT_DEEP}
                    fontSize={node.root ? '10' : '9'}
                    fontFamily="JetBrains Mono"
                    fontWeight="bold"
                  >
                    {isState ? node.label : ''}
                  </text>

                  {!isState && (
                    <text
                      x={node.x + 14}
                      y={node.y + 3}
                      fill={HEAT[3]}
                      fontSize="9"
                      fontFamily="JetBrains Mono"
                    >
                      {node.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>

          {/* Diagram Legend */}
          <div className="flex items-center gap-4 text-[10px] text-slate-400 mt-2">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full border-2 border-accent-cyan inline-block bg-paper" />
              <span>State (s)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-accent-pink inline-block" />
              <span>Action (a)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full border-2 border-accent-teal inline-block bg-dark-800" />
              <span>Bootstrapped / Next State</span>
            </div>
          </div>
        </div>

        {/* Mathematical formulation & Insight */}
        <div className="md:col-span-6 space-y-4">
          <div className="glass-card rounded-2xl p-5 border border-white/5">
            <div className="text-xs font-mono text-slate-500 mb-2">Update Equation</div>
            <div className="py-2 overflow-x-auto text-center">
              <MathBlock latex={current.latex} display />
            </div>
          </div>

          <div className="glass-card rounded-2xl p-5 border-l-4 border-accent-cyan">
            <div className="text-xs font-medium text-accent-cyan mb-1 uppercase tracking-wider">
              Backup Tree Dynamics
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">{current.insight}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

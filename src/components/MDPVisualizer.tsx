import { useState, useCallback } from 'react';

import { useRunLoop } from '../hooks/useRunLoop';
import { useCanvas } from '../hooks/useCanvas';
interface State {
  id: string;
  x: number;
  y: number;
  value: number;
  isTerminal: boolean;
  reward: number;
}

interface Transition {
  from: string;
  to: string;
  action: string;
  probability: number;
}

/** Node radius in CSS pixels; doubles as the inset keeping nodes fully on-canvas. */
const NODE_RADIUS = 30;

/**
 * Positions are normalised to [0,1] and projected at draw time. They used to be absolute
 * pixels reaching x=500, so on any viewport narrower than that the graph was simply cut off.
 */
const INITIAL_STATES: State[] = [
  { id: 'S0', x: 0.04, y: 0.5, value: 0, isTerminal: false, reward: 0 },
  { id: 'S1', x: 0.5, y: 0.06, value: 0, isTerminal: false, reward: 0 },
  { id: 'S2', x: 0.5, y: 0.94, value: 0, isTerminal: false, reward: -1 },
  { id: 'S3', x: 0.96, y: 0.5, value: 0, isTerminal: true, reward: 10 },
];

/** Normalised position -> canvas pixels. */
function project(node: State, w: number, h: number): State {
  return {
    ...node,
    x: NODE_RADIUS + node.x * (w - NODE_RADIUS * 2),
    y: NODE_RADIUS + node.y * (h - NODE_RADIUS * 2),
  };
}

const INITIAL_TRANSITIONS: Transition[] = [
  { from: 'S0', to: 'S1', action: 'a', probability: 0.8 },
  { from: 'S0', to: 'S2', action: 'a', probability: 0.2 },
  { from: 'S0', to: 'S2', action: 'b', probability: 1.0 },
  { from: 'S1', to: 'S3', action: 'a', probability: 1.0 },
  { from: 'S1', to: 'S0', action: 'b', probability: 1.0 },
  { from: 'S2', to: 'S3', action: 'a', probability: 0.5 },
  { from: 'S2', to: 'S0', action: 'a', probability: 0.5 },
  { from: 'S2', to: 'S1', action: 'b', probability: 1.0 },
];

const GAMMA = 0.9;

export default function MDPVisualizer() {
  const [states, setStates] = useState<State[]>(INITIAL_STATES);
  const [transitions] = useState<Transition[]>(INITIAL_TRANSITIONS);
  const [selectedState, setSelectedState] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [iteration, setIteration] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [showBellman, setShowBellman] = useState(true);

  const valueIterationStep = useCallback(() => {
    setStates(prev => {
      const next = prev.map(s => ({ ...s }));
      
      for (const state of next) {
        if (state.isTerminal) continue;
        
        // Get all actions available from this state
        const actionsFromState = [...new Set(transitions.filter(t => t.from === state.id).map(t => t.action))];
        
        if (actionsFromState.length === 0) continue;
        
        let maxValue = -Infinity;
        
        for (const action of actionsFromState) {
          const actionTransitions = transitions.filter(t => t.from === state.id && t.action === action);
          let actionValue = 0;
          
          for (const t of actionTransitions) {
            const nextState = prev.find(s => s.id === t.to);
            if (nextState) {
              actionValue += t.probability * (nextState.reward + GAMMA * nextState.value);
            }
          }
          
          maxValue = Math.max(maxValue, actionValue);
        }
        
        state.value = maxValue;
      }
      
      return next;
    });
    setIteration(i => i + 1);
  }, [transitions]);

  useRunLoop(isRunning, 500, valueIterationStep);

  // Draw the MDP graph
  const canvasRef = useCanvas((ctx, { width: w, height: h }) => {
    // Background
    ctx.fillStyle = '#0d0d15';
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 12);
    ctx.fill();

    // Draw grid
    ctx.strokeStyle = '#1a1a2e';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 50) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += 50) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const nodes = states.map(n => project(n, w, h));

    // Draw transitions (edges)
    const actionColors: Record<string, string> = { 'a': '#00d4ff', 'b': '#f472b6' };
    
    for (const t of transitions) {
      const from = nodes.find(s => s.id === t.from);
      const to = nodes.find(s => s.id === t.to);
      if (!from || !to) continue;

      // Calculate control point for curved arrows
      const midX = (from.x + to.x) / 2;
      const midY = (from.y + to.y) / 2;
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const len = Math.sqrt(dx * dx + dy * dy);
      
      // Offset perpendicular to line for same-node transitions
      const offset = t.action === 'a' ? -20 : 20;
      const perpX = -dy / len * offset;
      const perpY = dx / len * offset;
      
      const ctrlX = midX + perpX;
      const ctrlY = midY + perpY;

      // Draw curve
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.quadraticCurveTo(ctrlX, ctrlY, to.x, to.y);
      ctx.strokeStyle = actionColors[t.action] || '#64748b';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Draw arrowhead
      const angle = Math.atan2(to.y - ctrlY, to.x - ctrlX);
      const arrowLen = 10;
      const arrowX = to.x - Math.cos(angle) * 25;
      const arrowY = to.y - Math.sin(angle) * 25;
      
      ctx.beginPath();
      ctx.moveTo(arrowX, arrowY);
      ctx.lineTo(arrowX - arrowLen * Math.cos(angle - 0.4), arrowY - arrowLen * Math.sin(angle - 0.4));
      ctx.lineTo(arrowX - arrowLen * Math.cos(angle + 0.4), arrowY - arrowLen * Math.sin(angle + 0.4));
      ctx.closePath();
      ctx.fillStyle = actionColors[t.action] || '#64748b';
      ctx.fill();

      // Draw probability label
      ctx.font = '10px JetBrains Mono';
      ctx.fillStyle = '#64748b';
      ctx.fillText(`${t.probability}`, ctrlX - 10, ctrlY - 5);
    }

    // Draw states (nodes)
    for (const state of nodes) {
      const isSelected = selectedState === state.id;
      const radius = NODE_RADIUS;
      
      // Glow effect based on value
      const valueIntensity = Math.min(1, Math.max(0, (state.value + 5) / 15));
      const glowRadius = radius + 10;
      const gradient = ctx.createRadialGradient(state.x, state.y, radius, state.x, state.y, glowRadius);
      gradient.addColorStop(0, `rgba(52, 211, 153, ${valueIntensity * 0.3})`);
      gradient.addColorStop(1, 'rgba(52, 211, 153, 0)');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(state.x, state.y, glowRadius, 0, Math.PI * 2);
      ctx.fill();

      // Node circle
      ctx.beginPath();
      ctx.arc(state.x, state.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = state.isTerminal ? '#1a3a2a' : '#1a1a2e';
      ctx.fill();
      ctx.strokeStyle = isSelected ? '#fbbf24' : state.isTerminal ? '#34d399' : '#3b82f6';
      ctx.lineWidth = isSelected ? 3 : 2;
      ctx.stroke();

      // State label
      ctx.font = 'bold 14px Inter';
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.fillText(state.id, state.x, state.y - 5);

      // Value
      ctx.font = '11px JetBrains Mono';
      ctx.fillStyle = state.value >= 0 ? '#34d399' : '#fb7185';
      ctx.fillText(`v=${state.value.toFixed(1)}`, state.x, state.y + 12);

      // Reward badge
      if (state.reward !== 0) {
        ctx.font = '9px JetBrains Mono';
        ctx.fillStyle = state.reward > 0 ? '#34d399' : '#fb7185';
        ctx.fillText(`r=${state.reward}`, state.x, state.y + 45);
      }

      // Terminal indicator
      if (state.isTerminal) {
        ctx.beginPath();
        ctx.arc(state.x, state.y, radius - 5, 0, Math.PI * 2);
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // Legend
    ctx.font = '11px Inter';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#00d4ff';
    ctx.fillText('● action a', 20, 25);
    ctx.fillStyle = '#f472b6';
    ctx.fillText('● action b', 100, 25);
    ctx.fillStyle = '#64748b';
    ctx.fillText(`γ = ${GAMMA}`, w - 60, 25);
  });

  /** Canvas pixels -> normalised [0,1], clamped so a node can't be dragged off-screen. */
  const toNormalised = (canvas: HTMLCanvasElement, clientX: number, clientY: number) => {
    const rect = canvas.getBoundingClientRect();
    const spanX = Math.max(1, canvas.clientWidth - NODE_RADIUS * 2);
    const spanY = Math.max(1, canvas.clientHeight - NODE_RADIUS * 2);
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left - NODE_RADIUS) / spanX)),
      y: Math.max(0, Math.min(1, (clientY - rect.top - NODE_RADIUS) / spanY)),
    };
  };

  // Pointer events, so dragging works with a finger as well as a mouse.
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    e.currentTarget.focus();

    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    for (const node of states.map(n => project(n, canvas.clientWidth, canvas.clientHeight))) {
      if (Math.hypot(px - node.x, py - node.y) < NODE_RADIUS) {
        setSelectedState(node.id);
        setDragging(node.id);
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    }
    setSelectedState(null);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragging) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { x, y } = toNormalised(canvas, e.clientX, e.clientY);
    setStates(prev => prev.map(s => (s.id === dragging ? { ...s, x, y } : s)));
  };

  const handlePointerUp = () => setDragging(null);

  /** Arrows nudge the selected node, so rearranging isn't pointer-only. */
  const handleCanvasKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    if (!selectedState) return;
    const stride = e.shiftKey ? 0.1 : 0.02;
    const deltas: Record<string, [number, number]> = {
      ArrowLeft: [-stride, 0],
      ArrowRight: [stride, 0],
      ArrowUp: [0, -stride],
      ArrowDown: [0, stride],
    };
    const delta = deltas[e.key];
    if (!delta) return;
    e.preventDefault();
    setStates(prev =>
      prev.map(s =>
        s.id === selectedState
          ? {
              ...s,
              x: Math.max(0, Math.min(1, s.x + delta[0])),
              y: Math.max(0, Math.min(1, s.y + delta[1])),
            }
          : s
      )
    );
  };

  const reset = () => {
    setIsRunning(false);
    setStates(INITIAL_STATES.map(s => ({ ...s, value: 0 })));
    setIteration(0);
  };

  const selectedStateData = states.find(s => s.id === selectedState);

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex items-center gap-4 flex-wrap">
        <button
          onClick={() => setIsRunning(!isRunning)}
          className="px-4 py-2 rounded-xl text-sm font-bold bg-gradient-to-r from-accent-purple to-accent-indigo text-dark-900 hover:scale-105 transition-transform"
        >
          {isRunning ? '⏸ Pause' : '▶ Run VI'}
        </button>
        <button
          onClick={valueIterationStep}
          disabled={isRunning}
          className="px-4 py-2 rounded-xl text-sm font-medium glass-card text-slate-300 hover:text-white transition-colors disabled:opacity-40"
        >
          Step →
        </button>
        <button onClick={reset} className="px-4 py-2 rounded-xl text-sm font-medium glass-card text-slate-300 hover:text-white transition-colors">
          ↻ Reset
        </button>
        <button
          onClick={() => setShowBellman(!showBellman)}
          aria-pressed={showBellman}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
            showBellman ? 'bg-accent-amber/20 text-accent-amber' : 'text-slate-400 glass-card'
          }`}
        >
          {showBellman ? '✓ Show Bellman' : '○ Bellman'}
        </button>
        <div className="text-sm text-slate-500 font-mono ml-auto">
          iter = {iteration}
        </div>
      </div>

      {/* Canvas */}
      <canvas
        ref={canvasRef}
        className="w-full h-80 rounded-xl cursor-grab active:cursor-grabbing touch-none focus:outline-2 focus:outline-accent-cyan"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={handleCanvasKeyDown}
        tabIndex={0}
        role="img"
        aria-label={`MDP with ${states.length} states after ${iteration} value-iteration sweeps. ${states.map(s => `${s.id} value ${s.value.toFixed(2)}`).join(', ')}.`}
      />

      <div className="text-xs text-slate-600 text-center">
        Drag or tap a state to select it • arrow keys nudge the selected state • numbers on edges are transition probabilities
      </div>

      {/* Bellman Equation Display */}
      {showBellman && selectedStateData && !selectedStateData.isTerminal && (
        <div className="glass-card rounded-xl p-4">
          <div className="text-xs font-mono text-slate-500 mb-2">Bellman Optimality Equation for {selectedState}</div>
          <div className="font-mono text-sm overflow-x-auto">
            <span className="text-accent-teal">v({selectedState})</span>
            <span className="text-slate-500"> = max</span>
            <span className="text-slate-400">₍ₐ₎</span>
            <span className="text-slate-500"> Σ </span>
            <span className="text-accent-cyan">p(s'|s,a)</span>
            <span className="text-slate-500">[</span>
            <span className="text-accent-amber">r</span>
            <span className="text-slate-500"> + γ·</span>
            <span className="text-accent-teal">v(s')</span>
            <span className="text-slate-500">]</span>
          </div>
          <div className="mt-3 text-xs text-slate-400 space-y-1">
            {['a', 'b'].map(action => {
              const actionTrans = transitions.filter(t => t.from === selectedState && t.action === action);
              if (actionTrans.length === 0) return null;
              
              let actionValue = 0;
              const terms: string[] = [];
              
              for (const t of actionTrans) {
                const nextState = states.find(s => s.id === t.to);
                if (nextState) {
                  const termValue = t.probability * (nextState.reward + GAMMA * nextState.value);
                  actionValue += termValue;
                  terms.push(`${t.probability}×(${nextState.reward} + ${GAMMA}×${nextState.value.toFixed(1)})`);
                }
              }
              
              return (
                <div key={action} className={action === 'a' ? 'text-accent-cyan' : 'text-accent-pink'}>
                  Q({selectedState}, {action}) = {terms.join(' + ')} = <span className="text-white font-bold">{actionValue.toFixed(2)}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Insight */}
      <div className="glass-card rounded-xl p-4 text-sm">
        <div className="flex items-start gap-3">
          <span className="text-lg">💡</span>
          <div className="text-slate-400">
            <strong className="text-white">MDP Visualization:</strong> This is a simple MDP with 4 states. 
            S3 is the terminal state with reward +10. Watch how value iteration propagates the value 
            backwards through the state space. The Bellman equation shows exactly how each state's value is computed.
          </div>
        </div>
      </div>
    </div>
  );
}

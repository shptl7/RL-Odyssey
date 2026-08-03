import { useState, useCallback } from 'react';

import { useRunLoop } from '../hooks/useRunLoop';
import { useCanvas } from '../hooks/useCanvas';
// Visualize eligibility traces and n-step TD
// Simple linear chain environment: S0 -> S1 -> S2 -> S3 -> S4 (terminal)

const NUM_STATES = 6;
const TERMINAL = NUM_STATES - 1;
const GAMMA = 0.95;

interface TraceState {
  values: number[];
  eligibility: number[];
  position: number;
  step: number;
  history: { state: number; reward: number; tdError: number }[];
}

export default function EligibilityTraces() {
  const [mode, setMode] = useState<'td0' | 'tdlambda' | 'nstep'>('tdlambda');
  const [lambda, setLambda] = useState(0.8);
  const [nSteps, setNSteps] = useState(3);
  const [alpha, setAlpha] = useState(0.3);
  
  const [state, setState] = useState<TraceState>(() => ({
    values: Array(NUM_STATES).fill(0),
    eligibility: Array(NUM_STATES).fill(0),
    position: 0,
    step: 0,
    history: [],
  }));
  
  const [isRunning, setIsRunning] = useState(false);
  const [speed, setSpeed] = useState(50);

  const getReward = (s: number): number => {
    if (s === TERMINAL) return 10;
    return -0.1; // Small negative reward to encourage reaching goal
  };

  const step = useCallback(() => {
    setState(prev => {
      if (prev.position >= TERMINAL) {
        // Episode done, reset
        return {
          ...prev,
          position: 0,
          eligibility: Array(NUM_STATES).fill(0),
          history: [],
        };
      }

      const currentState = prev.position;
      const nextState = currentState + 1; // Always move right
      const reward = getReward(nextState);
      
      const newValues = [...prev.values];
      let newEligibility = [...prev.eligibility];
      let tdError = 0;

      if (mode === 'td0') {
        // TD(0): Only update current state
        tdError = reward + GAMMA * prev.values[nextState] - prev.values[currentState];
        newValues[currentState] += alpha * tdError;
        newEligibility = Array(NUM_STATES).fill(0);
        newEligibility[currentState] = 1;
      } 
      else if (mode === 'tdlambda') {
        // TD(λ): Update all states according to eligibility
        tdError = reward + GAMMA * prev.values[nextState] - prev.values[currentState];
        
        // Accumulating traces
        newEligibility = prev.eligibility.map((e, i) => {
          const decayed = GAMMA * lambda * e;
          return i === currentState ? decayed + 1 : decayed;
        });
        
        // Update all states
        for (let i = 0; i < NUM_STATES; i++) {
          newValues[i] += alpha * tdError * newEligibility[i];
        }
      }
      else if (mode === 'nstep') {
        // n-step TD: Use n-step return
        const history = [...prev.history, { state: currentState, reward, tdError: 0 }];
        
        if (history.length >= nSteps || nextState === TERMINAL) {
          // Calculate n-step return
          let G = nextState === TERMINAL ? 0 : prev.values[nextState];
          for (let i = history.length - 1; i >= 0; i--) {
            G = history[i].reward + GAMMA * G;
          }
          
          const updateState = history[0].state;
          tdError = G - prev.values[updateState];
          newValues[updateState] += alpha * tdError;
          
          // Visualize which states contribute
          newEligibility = Array(NUM_STATES).fill(0);
          for (let i = 0; i < history.length; i++) {
            newEligibility[history[i].state] = Math.pow(GAMMA, i);
          }
          
          return {
            values: newValues,
            eligibility: newEligibility,
            position: nextState,
            step: prev.step + 1,
            history: history.slice(1), // Remove oldest
          };
        }
        
        return {
          ...prev,
          position: nextState,
          step: prev.step + 1,
          history,
          eligibility: Array(NUM_STATES).fill(0),
        };
      }

      return {
        values: newValues,
        eligibility: newEligibility,
        position: nextState,
        step: prev.step + 1,
        history: [...prev.history, { state: currentState, reward, tdError }].slice(-10),
      };
    });
  }, [mode, lambda, nSteps, alpha]);

  useRunLoop(isRunning, 300 - speed * 2.5, step);

  // Draw visualization
  const canvasRef = useCanvas((ctx, { width: w, height: h }) => {
    ctx.fillStyle = '#0d0d15';
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 12);
    ctx.fill();

    // Scale the node radius with the available width so six circles never overlap on a
    // narrow screen (they were a fixed 25px, which collided below about 500px).
    const stateWidth = (w - 40) / NUM_STATES;
    const radius = Math.max(10, Math.min(25, stateWidth / 2 - 6));
    const stateY = h / 2 - 20;

    // Draw states
    for (let i = 0; i < NUM_STATES; i++) {
      const x = 20 + i * stateWidth + stateWidth / 2;
      const isTerminal = i === TERMINAL;
      const isAgent = i === state.position;
      const eligibility = state.eligibility[i];
      
      // Eligibility glow
      if (eligibility > 0.01) {
        const glowRadius = 30 + eligibility * 20;
        const gradient = ctx.createRadialGradient(x, stateY, 20, x, stateY, glowRadius);
        gradient.addColorStop(0, `rgba(251, 191, 36, ${eligibility * 0.5})`);
        gradient.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(x, stateY, glowRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      // State circle
      ctx.beginPath();
      ctx.arc(x, stateY, radius, 0, Math.PI * 2);
      ctx.fillStyle = isTerminal ? '#1a3a2a' : '#1a1a2e';
      ctx.fill();
      ctx.strokeStyle = isAgent ? '#fbbf24' : isTerminal ? '#34d399' : '#3b82f6';
      ctx.lineWidth = isAgent ? 3 : 2;
      ctx.stroke();

      // Agent
      if (isAgent) {
        ctx.font = '20px sans-serif';
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.fillText('🤖', x, stateY + 7);
      } else {
        // State label
        ctx.font = 'bold 12px Inter';
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.fillText(`S${i}`, x, stateY + 4);
      }

      // Value
      ctx.font = '10px JetBrains Mono';
      ctx.fillStyle = state.values[i] >= 0 ? '#34d399' : '#fb7185';
      ctx.fillText(`v=${state.values[i].toFixed(2)}`, x, stateY + 50);

      // Eligibility bar
      const barHeight = eligibility * 40;
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(x - 8, stateY - 45 - barHeight, 16, barHeight);
      ctx.strokeStyle = '#fbbf2440';
      ctx.strokeRect(x - 8, stateY - 85, 16, 40);

      if (eligibility > 0.01) {
        ctx.font = '8px JetBrains Mono';
        ctx.fillStyle = '#fbbf24';
        ctx.fillText(`e=${eligibility.toFixed(2)}`, x, stateY - 90);
      }

      // Arrow to next state
      if (i < NUM_STATES - 1) {
        const nextX = 20 + (i + 1) * stateWidth + stateWidth / 2;
        ctx.beginPath();
        ctx.moveTo(x + radius + 5, stateY);
        ctx.lineTo(nextX - radius - 5, stateY);
        ctx.strokeStyle = '#3b82f650';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Arrowhead
        ctx.beginPath();
        ctx.moveTo(nextX - radius - 10, stateY - 5);
        ctx.lineTo(nextX - radius - 5, stateY);
        ctx.lineTo(nextX - radius - 10, stateY + 5);
        ctx.strokeStyle = '#3b82f650';
        ctx.stroke();
      }

      // Terminal star
      if (isTerminal) {
        ctx.font = '14px sans-serif';
        ctx.fillText('⭐', x, stateY - 35);
        ctx.font = '9px JetBrains Mono';
        ctx.fillStyle = '#34d399';
        ctx.fillText('r=+10', x, stateY + 65);
      }
    }

    // Title
    ctx.font = '11px Inter';
    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'left';
    ctx.fillText('Eligibility Traces (height = trace value)', 20, 20);
  });

  const reset = () => {
    setIsRunning(false);
    setState({
      values: Array(NUM_STATES).fill(0),
      eligibility: Array(NUM_STATES).fill(0),
      position: 0,
      step: 0,
      history: [],
    });
  };

  return (
    <div className="space-y-6">
      {/* Mode selector */}
      <div className="flex items-center gap-4 flex-wrap">
        <div role="group" aria-label="Credit-assignment method" className="flex items-center gap-1 glass-card rounded-xl overflow-hidden">
          {[
            { id: 'td0', label: 'TD(0)' },
            { id: 'tdlambda', label: 'TD(λ)' },
            { id: 'nstep', label: 'n-step' },
          ].map((m) => (
            <button
              key={m.id}
              onClick={() => { setMode(m.id as typeof mode); reset(); }}
              aria-pressed={mode === m.id}
              className={`px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
                mode === m.id ? 'bg-accent-amber/20 text-accent-amber' : 'text-slate-400'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {mode === 'tdlambda' && (
          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-500 font-mono" htmlFor="et-lambda">λ</label>
            <input
              id="et-lambda"
              type="range"
              min="0"
              max="1"
              step="0.1"
              value={lambda}
              onChange={(e) => setLambda(parseFloat(e.target.value))}
              className="w-20 accent-amber-400"
            />
            <span className="text-xs font-mono text-accent-amber w-8">{lambda.toFixed(1)}</span>
          </div>
        )}

        {mode === 'nstep' && (
          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-500 font-mono" htmlFor="et-n">n</label>
            <input
              id="et-n"
              type="range"
              min="1"
              max="5"
              value={nSteps}
              onChange={(e) => setNSteps(parseInt(e.target.value))}
              className="w-20 accent-amber-400"
            />
            <span className="text-xs font-mono text-accent-amber w-4">{nSteps}</span>
          </div>
        )}

        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-500 font-mono" htmlFor="et-alpha">α</label>
          <input
            id="et-alpha"
            type="range"
            min="0.1"
            max="0.9"
            step="0.1"
            value={alpha}
            onChange={(e) => setAlpha(parseFloat(e.target.value))}
            className="w-16 accent-cyan-400"
          />
          <span className="text-xs font-mono text-accent-cyan w-8">{alpha.toFixed(1)}</span>
        </div>
      </div>

      {/* Run controls */}
      <div className="flex items-center gap-4">
        <button
          onClick={() => setIsRunning(!isRunning)}
          className="px-4 py-2 rounded-xl text-sm font-bold bg-gradient-to-r from-accent-amber to-accent-orange text-dark-900 hover:scale-105 transition-transform"
        >
          {isRunning ? '⏸ Pause' : '▶ Run'}
        </button>
        <button
          onClick={step}
          disabled={isRunning}
          className="px-4 py-2 rounded-xl text-sm font-medium glass-card text-slate-300 hover:text-white transition-colors disabled:opacity-40"
        >
          Step →
        </button>
        <button onClick={reset} className="px-4 py-2 rounded-xl text-sm font-medium glass-card text-slate-300 hover:text-white transition-colors">
          ↻ Reset
        </button>
        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-500" htmlFor="et-speed">speed</label>
          <input
            id="et-speed"
            type="range"
            min="1"
            max="100"
            value={speed}
            onChange={(e) => setSpeed(parseInt(e.target.value))}
            className="w-16 accent-slate-400"
          />
        </div>
        <div className="text-sm text-slate-500 font-mono ml-auto">
          step = {state.step}
        </div>
      </div>

      {/* Main visualization */}
      <canvas
        ref={canvasRef}
        className="w-full h-52 rounded-xl"
        role="img"
        aria-label={`Six-state chain. Agent at S${state.position}. Values ${state.values.map(v => v.toFixed(2)).join(", ")}. Eligibility traces ${state.eligibility.map(e => e.toFixed(2)).join(", ")}.`}
      />

      {/* Explanation */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className={`glass-card rounded-xl p-4 ${mode === 'td0' ? 'ring-1 ring-accent-amber/30' : ''}`}>
          <div className="text-sm font-bold text-white mb-2">TD(0)</div>
          <div className="text-xs text-slate-400">
            Updates only the <em>current</em> state. No eligibility traces — 
            credit is assigned one step at a time.
          </div>
        </div>
        <div className={`glass-card rounded-xl p-4 ${mode === 'tdlambda' ? 'ring-1 ring-accent-amber/30' : ''}`}>
          <div className="text-sm font-bold text-white mb-2">TD(λ)</div>
          <div className="text-xs text-slate-400">
            Maintains <em>eligibility traces</em> that decay by γλ. All visited 
            states get updated, weighted by their trace. λ=0 → TD(0), λ=1 → MC.
          </div>
        </div>
        <div className={`glass-card rounded-xl p-4 ${mode === 'nstep' ? 'ring-1 ring-accent-amber/30' : ''}`}>
          <div className="text-sm font-bold text-white mb-2">n-step TD</div>
          <div className="text-xs text-slate-400">
            Waits n steps before updating, using the n-step return. 
            Bridges the gap between TD(0) (n=1) and Monte Carlo (n=∞).
          </div>
        </div>
      </div>

      {/* Insight */}
      <div className="glass-card rounded-xl p-4 text-sm">
        <div className="flex items-start gap-3">
          <span className="text-lg">💡</span>
          <div className="text-slate-400">
            <strong className="text-white">Credit Assignment:</strong> Watch the yellow bars — they show 
            how much "credit" each state gets when a TD error occurs. With TD(λ), past states 
            retain some eligibility and get updated too. This is the key to faster learning!
          </div>
        </div>
      </div>
    </div>
  );
}

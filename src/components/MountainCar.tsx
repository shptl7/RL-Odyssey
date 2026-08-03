import { useState, useEffect, useRef, useCallback } from 'react';

import HoldButton from './HoldButton';
import { useRunLoop } from '../hooks/useRunLoop';
import { useCanvas } from '../hooks/useCanvas';
// Mountain Car physics
const MIN_POS = -1.2;
const MAX_POS = 0.6;
const GOAL_POS = 0.5;
const MIN_VEL = -0.07;
const MAX_VEL = 0.07;
const FORCE = 0.001;
const GRAVITY = 0.0025;

interface MountainCarState {
  position: number;
  velocity: number;
}

function initState(): MountainCarState {
  return {
    position: -0.5 + (Math.random() - 0.5) * 0.2,
    velocity: 0,
  };
}

function height(x: number): number {
  return Math.sin(3 * x) * 0.45 + 0.55;
}

function step(state: MountainCarState, action: number): { nextState: MountainCarState; reward: number; done: boolean } {
  // action: 0 = left, 1 = none, 2 = right
  const force = action === 0 ? -FORCE : action === 2 ? FORCE : 0;
  
  let velocity = state.velocity + force - GRAVITY * Math.cos(3 * state.position);
  velocity = Math.max(MIN_VEL, Math.min(MAX_VEL, velocity));
  
  let position = state.position + velocity;
  position = Math.max(MIN_POS, Math.min(MAX_POS, position));
  
  if (position <= MIN_POS && velocity < 0) {
    velocity = 0;
  }
  
  const done = position >= GOAL_POS;
  const reward = done ? 0 : -1;
  
  return { nextState: { position, velocity }, reward, done };
}

// Momentum-based policy: build up energy
function momentumPolicy(state: MountainCarState): number {
  // Go right when moving right, left when moving left (build momentum)
  if (state.velocity > 0.01) return 2; // Push right
  if (state.velocity < -0.01) return 0; // Push left
  // When slow, push towards the side that's higher
  return state.position < -0.5 ? 0 : 2;
}

const MAX_EPISODE_STEPS = 500;
const GOAL_PAUSE_MS = 1000;

export default function MountainCar() {
  const [state, setState] = useState<MountainCarState>(initState);
  const [isRunning, setIsRunning] = useState(false);
  const [stepCount, setStepCount] = useState(0);
  const [totalReward, setTotalReward] = useState(0);
  const [episode, setEpisode] = useState(0);
  const [solved, setSolved] = useState(false);
  const [policy, setPolicy] = useState<'momentum' | 'random' | 'manual'>('momentum');
  const [manualAction, setManualAction] = useState<number>(1);
  const [bestSteps, setBestSteps] = useState<number | null>(null);

  const restartTimeoutRef = useRef<number | null>(null);

  const clearRestart = useCallback(() => {
    if (restartTimeoutRef.current !== null) {
      clearTimeout(restartTimeoutRef.current);
      restartTimeoutRef.current = null;
    }
  }, []);

  // A queued restart must not outlive the component (or a manual reset), or it fires later
  // and clobbers whatever state the user has set up in the meantime.
  useEffect(() => clearRestart, [clearRestart]);

  const startNextEpisode = useCallback(() => {
    setEpisode(e => e + 1);
    setState(initState());
    setStepCount(0);
    setTotalReward(0);
    setSolved(false);
  }, []);

  const runStep = useCallback(() => {
    let action: number;
    if (policy === 'manual') {
      action = manualAction;
    } else if (policy === 'momentum') {
      action = momentumPolicy(state);
    } else {
      action = Math.floor(Math.random() * 3);
    }

    const { nextState, reward, done } = step(state, action);

    setTotalReward(r => r + reward);
    setStepCount(s => s + 1);

    if (done) {
      // stepCount is the count *before* this step, so the finished episode took one more.
      const episodeLength = stepCount + 1;
      setSolved(true);
      setState(nextState);
      if (bestSteps === null || episodeLength < bestSteps) setBestSteps(episodeLength);

      clearRestart();
      restartTimeoutRef.current = window.setTimeout(() => {
        restartTimeoutRef.current = null;
        startNextEpisode();
      }, GOAL_PAUSE_MS);
    } else if (stepCount + 1 >= MAX_EPISODE_STEPS) {
      startNextEpisode();
    } else {
      setState(nextState);
    }
  }, [state, policy, manualAction, stepCount, bestSteps, clearRestart, startNextEpisode]);

  useRunLoop(isRunning && !solved, 30, runStep);

  // Keyboard controls
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (policy !== 'manual') return;
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      // Otherwise the arrow keys scroll the page out from under the simulation.
      e.preventDefault();
      setManualAction(e.key === 'ArrowLeft' ? 0 : 2);
    };
    const handleKeyUp = () => setManualAction(1);

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [policy]);

  // Render
  const canvasRef = useCanvas((ctx, { width: w, height: h }) => {
    // Background
    ctx.fillStyle = '#0d0d15';
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 12);
    ctx.fill();

    const xScale = w / (MAX_POS - MIN_POS);
    const yScale = h * 0.5;
    const baseY = h * 0.75;

    const toScreenX = (x: number) => (x - MIN_POS) * xScale;
    const toScreenY = (y: number) => baseY - y * yScale;

    // Draw mountain
    ctx.beginPath();
    for (let x = MIN_POS; x <= MAX_POS; x += 0.01) {
      const sx = toScreenX(x);
      const sy = toScreenY(height(x));
      if (x === MIN_POS) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    
    const gradient = ctx.createLinearGradient(0, baseY - yScale, 0, baseY);
    gradient.addColorStop(0, '#2e2e52');
    gradient.addColorStop(1, '#1a1a2e');
    ctx.fillStyle = gradient;
    ctx.fill();
    
    ctx.beginPath();
    for (let x = MIN_POS; x <= MAX_POS; x += 0.01) {
      const sx = toScreenX(x);
      const sy = toScreenY(height(x));
      if (x === MIN_POS) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.strokeStyle = '#4a4a7a';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Goal flag
    const goalX = toScreenX(GOAL_POS);
    const goalY = toScreenY(height(GOAL_POS));
    ctx.beginPath();
    ctx.moveTo(goalX, goalY);
    ctx.lineTo(goalX, goalY - 30);
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2;
    ctx.stroke();
    
    ctx.beginPath();
    ctx.moveTo(goalX, goalY - 30);
    ctx.lineTo(goalX + 15, goalY - 25);
    ctx.lineTo(goalX, goalY - 20);
    ctx.fillStyle = '#34d399';
    ctx.fill();

    // Car
    const carX = toScreenX(state.position);
    const carY = toScreenY(height(state.position));
    const carAngle = Math.atan(3 * Math.cos(3 * state.position) * 0.45);
    
    ctx.save();
    ctx.translate(carX, carY);
    ctx.rotate(-carAngle);
    
    // Car body
    ctx.fillStyle = solved ? '#34d399' : '#f472b6';
    ctx.beginPath();
    ctx.roundRect(-15, -12, 30, 12, 3);
    ctx.fill();
    
    // Wheels
    ctx.fillStyle = '#1a1a2e';
    ctx.beginPath();
    ctx.arc(-8, 0, 5, 0, Math.PI * 2);
    ctx.arc(8, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.restore();

    // Velocity indicator
    const velBarWidth = state.velocity * 1000;
    ctx.fillStyle = state.velocity > 0 ? '#34d399' : '#fb7185';
    ctx.fillRect(w / 2, h - 30, velBarWidth, 8);
    ctx.strokeStyle = '#2e2e52';
    ctx.strokeRect(w / 2 - 50, h - 30, 100, 8);

    // Title and stats
    ctx.font = 'bold 12px Inter';
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'left';
    ctx.fillText('MountainCar-v0', 15, 25);
    
    ctx.font = '10px JetBrains Mono, monospace';
    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'right';
    ctx.fillText(`Step: ${stepCount}/${MAX_EPISODE_STEPS}`, w - 15, 20);
    ctx.fillText(`Return: ${totalReward}`, w - 15, 35);
    ctx.fillText(`Episode: ${episode}`, w - 15, 50);
    if (bestSteps !== null) {
      ctx.fillStyle = '#34d399';
      ctx.fillText(`Best: ${bestSteps}`, w - 15, 65);
    }

    // Solved message
    if (solved) {
      ctx.font = 'bold 24px Inter';
      ctx.fillStyle = '#34d399';
      ctx.textAlign = 'center';
      ctx.fillText('🎉 GOAL!', w / 2, h / 2);
    }
  });

  const reset = () => {
    clearRestart();
    setIsRunning(false);
    setState(initState());
    setStepCount(0);
    setTotalReward(0);
    setSolved(false);
    setEpisode(0);
    setBestSteps(null);
  };

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex items-center gap-4 flex-wrap">
        <div role="group" aria-label="Policy" className="flex items-center gap-1 glass-card rounded-xl overflow-hidden">
          {(['momentum', 'random', 'manual'] as const).map((p) => (
            <button
              key={p}
              onClick={() => setPolicy(p)}
              aria-pressed={policy === p}
              className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                policy === p ? 'bg-accent-pink/20 text-accent-pink' : 'text-slate-400'
              }`}
            >
              {p === 'momentum' ? 'Momentum AI' : p === 'random' ? 'Random' : 'Manual'}
            </button>
          ))}
        </div>
        <button
          onClick={() => setIsRunning(!isRunning)}
          className="px-4 py-2 rounded-xl text-sm font-bold bg-gradient-to-r from-accent-pink to-accent-purple text-dark-900 hover:scale-105 transition-transform"
        >
          {isRunning ? '⏸ Pause' : '▶ Run'}
        </button>
        <button onClick={reset} className="px-4 py-2 rounded-xl text-sm font-medium glass-card text-slate-300 hover:text-white transition-colors">
          ↻ Reset
        </button>
        {policy === 'manual' && (
          <span className="text-xs text-slate-500 hidden sm:inline">Use ← → arrow keys</span>
        )}
      </div>

      {/* Touch controls */}
      {policy === 'manual' && (
        <div className="flex items-center justify-center gap-4">
          <HoldButton
            label="Push car left"
            active={manualAction === 0}
            onPress={() => setManualAction(0)}
            onRelease={() => setManualAction(1)}
          >
            ← Left
          </HoldButton>
          <HoldButton
            label="Push car right"
            active={manualAction === 2}
            onPress={() => setManualAction(2)}
            onRelease={() => setManualAction(1)}
          >
            Right →
          </HoldButton>
        </div>
      )}

      {/* Canvas */}
      <canvas
        ref={canvasRef}
        className="w-full h-64 rounded-xl"
        role="img"
        aria-label={`Mountain car at position ${state.position.toFixed(2)}, velocity ${state.velocity.toFixed(3)}. Step ${stepCount} of episode ${episode}.${solved ? " Goal reached." : ""}`}
      />

      {/* State display */}
      <div className="grid grid-cols-2 gap-4">
        <div className="glass-card rounded-xl p-4 text-center">
          <div className="text-xs text-slate-500 mb-1">Position</div>
          <div className="text-lg font-mono text-white">{state.position.toFixed(3)}</div>
          <div className="mt-2 h-2 bg-dark-700 rounded-full overflow-hidden">
            <div 
              className="h-full bg-accent-pink transition-all"
              style={{ width: `${((state.position - MIN_POS) / (MAX_POS - MIN_POS)) * 100}%` }}
            />
          </div>
        </div>
        <div className="glass-card rounded-xl p-4 text-center">
          <div className="text-xs text-slate-500 mb-1">Velocity</div>
          <div className="text-lg font-mono text-white">{state.velocity.toFixed(4)}</div>
          <div className="mt-2 h-2 bg-dark-700 rounded-full overflow-hidden flex">
            <div className="w-1/2 flex justify-end">
              {state.velocity < 0 && (
                <div 
                  className="h-full bg-accent-rose"
                  style={{ width: `${Math.abs(state.velocity / MIN_VEL) * 100}%` }}
                />
              )}
            </div>
            <div className="w-1/2">
              {state.velocity > 0 && (
                <div 
                  className="h-full bg-accent-teal"
                  style={{ width: `${(state.velocity / MAX_VEL) * 100}%` }}
                />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Info */}
      <div className="glass-card rounded-xl p-4 text-sm">
        <div className="flex items-start gap-3">
          <span className="text-lg">⛰️</span>
          <div className="text-slate-400">
            <strong className="text-white">Mountain Car:</strong> The car is too weak to climb directly. 
            You must build momentum by swinging back and forth. The momentum policy pushes in the direction 
            of current velocity to build energy. Reward is -1 per step until reaching the goal.
          </div>
        </div>
      </div>
    </div>
  );
}

import { useState, useEffect, useRef, useCallback } from 'react';
import HoldButton from './HoldButton';
import { useRunLoop } from '../hooks/useRunLoop';
import { useCanvas } from '../hooks/useCanvas';
import {
  POLE_LENGTH,
  THETA_THRESHOLD,
  X_THRESHOLD,
  initCartPole as initState,
  stepCartPole as step,
  type CartPoleState,
} from '../rl/cartpole';
import { ACCENT_DEEP, FONT_BODY, FONT_DATA, INK, INK_FAINT, INK_SOFT, PAPER, PAPER_SUNK, RULE, withAlpha } from '../utils/palette';

/**
 * Bang-bang controller: push the cart *under* the pole. If the pole leans right (θ > 0) the
 * cart moves right, which rotates the pole back toward upright.
 */
function simplePolicy(state: CartPoleState): number {
  return state.theta > 0 ? 1 : 0;
}

// Random policy
function randomPolicy(): number {
  return Math.random() > 0.5 ? 1 : 0;
}

export default function CartPole() {
  const [state, setState] = useState<CartPoleState>(initState);
  const [isRunning, setIsRunning] = useState(false);
  const [episode, setEpisode] = useState(0);
  const [stepCount, setStepCount] = useState(0);
  const [policy, setPolicy] = useState<'simple' | 'random' | 'manual'>('simple');
  const [manualAction, setManualAction] = useState<number | null>(null);
  const [highScore, setHighScore] = useState(0);
  const [episodeHistory, setEpisodeHistory] = useState<number[]>([]);
  
  const intervalRef = useRef<number | null>(null);

  const runStep = useCallback(() => {
    let action: number;
    if (policy === 'manual' && manualAction !== null) {
      action = manualAction;
    } else if (policy === 'simple') {
      action = simplePolicy(state);
    } else {
      action = randomPolicy();
    }
    
    const { nextState, done } = step(state, action);
    
    if (done) {
      setEpisodeHistory(prev => [...prev.slice(-19), stepCount]);
      if (stepCount > highScore) setHighScore(stepCount);
      setEpisode(e => e + 1);
      setStepCount(0);
      setState(initState());
    } else {
      setState(nextState);
      setStepCount(s => s + 1);
    }
  }, [state, policy, manualAction, stepCount, highScore]);

  useRunLoop(isRunning, 30, runStep);

  // Keyboard controls for manual mode
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (policy !== 'manual') return;
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      // Otherwise the arrow keys scroll the page out from under the simulation.
      e.preventDefault();
      setManualAction(e.key === 'ArrowLeft' ? 0 : 1);
    };
    const handleKeyUp = () => setManualAction(null);
    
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
    ctx.fillStyle = PAPER;
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 12);
    ctx.fill();

    const scale = w / (X_THRESHOLD * 2.5);
    const groundY = h * 0.7;
    const centerX = w / 2;

    // Ground
    ctx.strokeStyle = RULE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(w, groundY);
    ctx.stroke();

    // Boundary markers
    ctx.strokeStyle = withAlpha(INK_SOFT, 0.38);
    ctx.setLineDash([5, 5]);
    const leftBound = centerX - X_THRESHOLD * scale;
    const rightBound = centerX + X_THRESHOLD * scale;
    ctx.beginPath();
    ctx.moveTo(leftBound, groundY - 60);
    ctx.lineTo(leftBound, groundY);
    ctx.moveTo(rightBound, groundY - 60);
    ctx.lineTo(rightBound, groundY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Cart
    const cartX = centerX + state.x * scale;
    const cartWidth = 50;
    const cartHeight = 25;
    
    ctx.fillStyle = RULE;
    ctx.beginPath();
    ctx.roundRect(cartX - cartWidth / 2, groundY - cartHeight, cartWidth, cartHeight, 4);
    ctx.fill();

    // Wheels
    ctx.fillStyle = PAPER_SUNK;
    ctx.beginPath();
    ctx.arc(cartX - 15, groundY, 6, 0, Math.PI * 2);
    ctx.arc(cartX + 15, groundY, 6, 0, Math.PI * 2);
    ctx.fill();

    // Pole
    const poleLength = POLE_LENGTH * scale * 2;
    const poleEndX = cartX + Math.sin(state.theta) * poleLength;
    const poleEndY = groundY - cartHeight - Math.cos(state.theta) * poleLength;
    
    // Pole glow based on angle
    const angleRatio = Math.abs(state.theta) / THETA_THRESHOLD;
    const poleColor = angleRatio > 0.8 ? INK_SOFT : angleRatio > 0.5 ? ACCENT_DEEP : INK;
    
    ctx.beginPath();
    ctx.moveTo(cartX, groundY - cartHeight);
    ctx.lineTo(poleEndX, poleEndY);
    ctx.strokeStyle = poleColor;
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Pole tip
    ctx.beginPath();
    ctx.arc(poleEndX, poleEndY, 6, 0, Math.PI * 2);
    ctx.fillStyle = poleColor;
    ctx.fill();

    // Angle indicator
    ctx.font = FONT_DATA(10);
    ctx.fillStyle = poleColor;
    ctx.textAlign = 'center';
    ctx.fillText(`${(state.theta * 180 / Math.PI).toFixed(1)}°`, cartX, groundY + 25);

    // Title and stats
    ctx.font = FONT_BODY(12, 500);
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.fillText('CartPole-v1', 15, 25);
    
    ctx.font = FONT_DATA(10);
    ctx.fillStyle = INK_FAINT;
    ctx.textAlign = 'right';
    ctx.fillText(`Step: ${stepCount}`, w - 15, 20);
    ctx.fillText(`Episode: ${episode}`, w - 15, 35);
    ctx.fillStyle = INK;
    ctx.fillText(`Best: ${highScore}`, w - 15, 50);
  });

  const reset = () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    setIsRunning(false);
    setState(initState());
    setStepCount(0);
  };

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex items-center gap-4 flex-wrap">
        <div role="group" aria-label="Policy" className="flex items-center gap-1 glass-card rounded-xl overflow-hidden">
          {(['simple', 'random', 'manual'] as const).map((p) => (
            <button
              key={p}
              onClick={() => setPolicy(p)}
              aria-pressed={policy === p}
              className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                policy === p ? 'bg-accent-blue/20 text-accent-blue' : 'text-slate-400'
              }`}
            >
              {p === 'simple' ? 'Simple AI' : p === 'random' ? 'Random' : 'Manual'}
            </button>
          ))}
        </div>
        <button
          onClick={() => setIsRunning(!isRunning)}
          className="px-4 py-2 rounded-xl text-sm font-bold bg-accent text-dark-900 hover:scale-105 transition-transform"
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

      {/* Touch controls — the arrow-key bindings alone left this unusable on a phone. */}
      {policy === 'manual' && (
        <div className="flex items-center justify-center gap-4">
          <HoldButton
            label="Push cart left"
            active={manualAction === 0}
            onPress={() => setManualAction(0)}
            onRelease={() => setManualAction(null)}
          >
            ← Left
          </HoldButton>
          <HoldButton
            label="Push cart right"
            active={manualAction === 1}
            onPress={() => setManualAction(1)}
            onRelease={() => setManualAction(null)}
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
        aria-label={`CartPole. Cart at ${state.x.toFixed(2)} m, pole at ${((state.theta * 180) / Math.PI).toFixed(1)} degrees. Step ${stepCount} of episode ${episode}. Best ${highScore} steps.`}
      />

      {/* State display */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Position (x)', value: state.x, unit: 'm' },
          { label: 'Velocity (ẋ)', value: state.xDot, unit: 'm/s' },
          { label: 'Angle (θ)', value: state.theta * 180 / Math.PI, unit: '°' },
          { label: 'Angular Vel (θ̇)', value: state.thetaDot, unit: 'rad/s' },
        ].map((s, i) => (
          <div key={i} className="glass-card rounded-xl p-3 text-center">
            <div className="text-xs text-slate-500 mb-1">{s.label}</div>
            <div className="text-sm font-mono text-white">
              {s.value.toFixed(3)} <span className="text-slate-600">{s.unit}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Episode history */}
      {episodeHistory.length > 0 && (
        <div className="glass-card rounded-xl p-4">
          <div className="text-xs font-mono text-slate-500 mb-2">Episode Lengths (last 20)</div>
          <div className="flex items-end gap-1 h-16">
            {episodeHistory.map((len, i) => (
              <div
                key={i}
                className="flex-1 rounded-t transition-all"
                style={{
                  height: `${Math.min(100, len / 2)}%`,
                  backgroundColor: len > 100 ? INK : len > 50 ? ACCENT_DEEP : INK_SOFT,
                }}
                title={`Episode ${episode - episodeHistory.length + i + 1}: ${len} steps`}
              />
            ))}
          </div>
        </div>
      )}

      {/* Info */}
      <div className="glass-card rounded-xl p-4 text-sm">
        <div className="flex items-start gap-3">
          <span className="text-lg">🎮</span>
          <div className="text-slate-400">
            <strong className="text-white">CartPole:</strong> Balance the pole by moving the cart left or right.
            Episode ends if the pole falls past ±12° or the cart moves beyond ±2.4m.
            The simple AI pushes the cart <em>toward</em> the lean — moving the pivot under the pole
            is what rotates it back upright. It ignores velocity entirely, so it eventually
            over-corrects. Can you do better?
          </div>
        </div>
      </div>
    </div>
  );
}

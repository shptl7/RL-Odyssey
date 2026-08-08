import { useCallback, useMemo, useState } from 'react';
import { useProgressAnimation } from '../hooks/useRunLoop';
import { useCanvas } from '../hooks/useCanvas';
import { createMlp, forward } from '../rl/mlp';
import { fromVector, initCartPole, stepCartPole, toVector } from '../rl/cartpole';
import { argmax } from '../rl/random';
import {
  ACCENT,
  FONT_BODY,
  FONT_DATA,
  HEAT,
  HEAT_TEXT,
  INK,
  INK_FAINT,
  INK_SOFT,
  PAPER,
  PAPER_SUNK,
  heatStep,
  withAlpha,
} from '../utils/palette';

const SIZES = [4, 8, 8, 4];
const LAYER_LABELS = ['State', 'Hidden 1 (ReLU)', 'Hidden 2 (ReLU)', 'Q-Values'];
const SEED = 20240517;

/** CartPole's observation, so the four inputs mean something concrete. */
const INPUT_LABELS = ['x', 'ẋ', 'θ', 'θ̇'];
const ACTION_LABELS = ['push left', 'push right', 'hold*', 'hold*'];

interface Experience {
  s: number[];
  a: number;
  r: number;
  s2: number[];
  done: boolean;
}

export default function DQNVisualizer() {
  const [state, setState] = useState<number[]>(() => toVector(initCartPole()));
  const [revealed, setRevealed] = useState(0);
  const [isAnimating, setIsAnimating] = useState(false);
  const [showExperienceReplay, setShowExperienceReplay] = useState(false);
  const [experiences, setExperiences] = useState<Experience[]>([]);

  const animation = useProgressAnimation(900);

  // Fixed, seeded weights — the same network every visit, so the numbers are reproducible.
  const net = useMemo(() => createMlp(SIZES, SEED), []);

  // Real forward pass. Every activation drawn below comes from this.
  const activations = useMemo(() => forward(net, state), [net, state]);
  const qValues = activations[activations.length - 1];
  const bestAction = argmax(qValues);

  const runForwardPass = useCallback(() => {
    setIsAnimating(true);
    setRevealed(0);

    animation.start(setRevealed, () => {
      setIsAnimating(false);

      // Take the greedy action in the real environment and store the real transition.
      const chosen = argmax(forward(net, state)[SIZES.length - 1]);
      const { nextState, reward, done } = stepCartPole(fromVector(state), chosen === 1 ? 1 : 0);
      setExperiences(prev => [
        ...prev.slice(-5),
        { s: [...state], a: chosen, r: reward, s2: toVector(nextState), done },
      ]);
    });
  }, [animation, net, state]);

  // Draw network
  const canvasRef = useCanvas((ctx, { width: w, height: h }) => {
    ctx.fillStyle = PAPER;
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 12);
    ctx.fill();

    const layerSpacing = w / (SIZES.length + 1);

    // Largest magnitude per layer, for scaling the glow to real activation strength.
    const layerMax = activations.map(layer => Math.max(1e-6, ...layer.map(Math.abs)));

    const positions = SIZES.map((size, li) => {
      const x = layerSpacing * (li + 1);
      const spacing = (h - 90) / (size + 1);
      return Array.from({ length: size }, (_, ni) => ({ x, y: 45 + spacing * (ni + 1) }));
    });

    // Reveal layer by layer as the animation progresses.
    const layerReveal = (li: number) =>
      Math.max(0, Math.min(1, (revealed - li * 0.22) * 4));

    // Connections, thickness and colour from the actual weight sign and magnitude.
    for (let li = 0; li < positions.length - 1; li++) {
      const reveal = layerReveal(li);
      if (reveal <= 0) continue;
      const layer = net.layers[li];
      const maxW = Math.max(...layer.weights.flat().map(Math.abs), 1e-6);

      positions[li].forEach((from, fi) => {
        positions[li + 1].forEach((to, ti) => {
          const weight = layer.weights[ti][fi];
          const strength = Math.abs(weight) / maxW;
          // Only the connections carrying signal light up: activation x |weight|.
          const signal = (Math.abs(activations[li][fi]) / layerMax[li]) * strength;
          const alpha = 0.04 + signal * 0.5 * reveal;

          ctx.beginPath();
          ctx.moveTo(from.x, from.y);
          ctx.lineTo(to.x, to.y);
          ctx.strokeStyle =
            weight >= 0 ? withAlpha(ACCENT, alpha) : withAlpha(HEAT[3], alpha);
          ctx.lineWidth = 0.4 + strength * 1.4;
          ctx.stroke();
        });
      });
    }

    // Neurons
    positions.forEach((layer, li) => {
      const reveal = layerReveal(li - 1 < 0 ? 0 : li - 1);
      const isOutput = li === SIZES.length - 1;

      ctx.font = FONT_BODY(10);
      ctx.fillStyle = INK_FAINT;
      ctx.textAlign = 'center';
      ctx.fillText(LAYER_LABELS[li], layer[0].x, h - 14);
      ctx.fillStyle = INK_SOFT;
      ctx.font = FONT_DATA(9);
      ctx.fillText(`${SIZES[li]}`, layer[0].x, h - 28);

      layer.forEach((pos, ni) => {
        const value = activations[li][ni];
        const magnitude = Math.abs(value) / layerMax[li];
        const active = li === 0 ? 1 : reveal;
        const isSelected = isOutput && ni === bestAction && revealed >= 1;
        const radius = 15;

        if (magnitude > 0.02 && active > 0.05) {
          const color = isOutput ? (isSelected ? INK : HEAT[3]) : ACCENT;
          ctx.fillStyle = color + Math.round(magnitude * active * 90).toString(16).padStart(2, '0');
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, radius * 2, 0, Math.PI * 2);
          ctx.fill();
        }

        /**
         * The body carries the activation as a plate of the heat ramp. It used to be a near-black
         * disc lightened by a hair — 28,28,48 to 73,73,93 — which was a dark theme's subtle glow
         * and, on paper, an ink blot with black text printed on it.
         *
         * The ring is ink on every neuron rather than the layer's colour. The palette gives the
         * hottest plate the accent and gave hidden neurons an accent ring, so a strongly activated
         * hidden neuron drew its own outline in its own fill and lost it. Which layer a neuron is in
         * is already said twice, by the label under the layer and by the halo behind it.
         */
        const step = heatStep(magnitude * active);

        ctx.beginPath();
        ctx.arc(pos.x, pos.y, radius, 0, Math.PI * 2);
        ctx.fillStyle = isSelected ? PAPER_SUNK : HEAT[step];
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = isSelected ? 3 : 1;
        ctx.stroke();

        // Real activation value on every neuron, not just the ends.
        if (active > 0.4) {
          ctx.font = FONT_DATA(8);
          ctx.fillStyle = isSelected ? INK : HEAT_TEXT[step];
          ctx.textAlign = 'center';
          ctx.fillText(value.toFixed(2), pos.x, pos.y + 3);
        }

        if (li === 0) {
          ctx.font = FONT_DATA(9);
          ctx.fillStyle = INK_FAINT;
          ctx.fillText(INPUT_LABELS[ni], pos.x - radius - 12, pos.y + 3);
        }
        if (isOutput) {
          ctx.font = FONT_BODY(8);
          ctx.fillStyle = INK_FAINT;
          ctx.fillText(`a${ni}`, pos.x + radius + 12, pos.y + 3);
        }
      });
    });

    ctx.font = FONT_BODY(12, 500);
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.fillText('Deep Q-Network — 4→8→8→4, ReLU', 15, 25);

    if (revealed >= 1) {
      ctx.font = FONT_BODY(10);
      ctx.fillStyle = INK;
      ctx.textAlign = 'right';
      ctx.fillText(`argmax Q(s,a) = a${bestAction}`, w - 15, 25);
    }
  });

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex items-center gap-4 flex-wrap">
        <button
          onClick={runForwardPass}
          disabled={isAnimating}
          className="px-4 py-2 rounded-xl text-sm font-bold bg-accent text-dark-900 hover:scale-105 transition-transform disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
        >
          {isAnimating ? '⚡ Computing...' : '▶ Forward Pass + Step Env'}
        </button>
        <button
          onClick={() => {
            setState(toVector(initCartPole()));
            setRevealed(0);
          }}
          className="px-4 py-2 rounded-xl text-sm font-medium glass-card text-slate-300 hover:text-white transition-colors cursor-pointer"
        >
          🎲 Random State
        </button>
        <button
          onClick={() => setShowExperienceReplay(v => !v)}
          aria-pressed={showExperienceReplay}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
            showExperienceReplay ? 'bg-accent-amber/20 text-accent-amber' : 'text-slate-400 glass-card'
          }`}
        >
          {showExperienceReplay ? '✓ Experience Replay' : '○ Experience Replay'}
        </button>
      </div>

      {/* State input */}
      <div className="glass-card rounded-xl p-4">
        <div className="text-xs font-mono text-slate-500 mb-3">
          CartPole observation s = [x, ẋ, θ, θ̇]
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {state.map((v, i) => (
            <div key={i} className="flex flex-col items-center gap-1">
              <label className="text-xs font-mono text-slate-400" htmlFor={`dqn-input-${i}`}>
                {INPUT_LABELS[i]}
              </label>
              <input
                id={`dqn-input-${i}`}
                type="range"
                min="-1"
                max="1"
                step="0.05"
                value={v}
                onChange={e => {
                  const next = [...state];
                  next[i] = parseFloat(e.target.value);
                  setState(next);
                }}
                className="w-full accent-accent"
              />
              <span className="text-xs font-mono text-accent-cyan">{v.toFixed(2)}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Network visualization */}
      <canvas
        ref={canvasRef}
        className="w-full h-72 rounded-xl"
        role="img"
        aria-label={`Network activations. Q-values: ${qValues
          .map((q, i) => `a${i} ${q.toFixed(2)}`)
          .join(', ')}. Greedy action a${bestAction}.`}
      />

      {/* Q-values output */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {qValues.map((q, i) => (
          <div
            key={i}
            className={`glass-card rounded-xl p-4 text-center transition-all ${
              i === bestAction ? 'ring-2 ring-accent-teal bg-accent-teal/10' : ''
            }`}
          >
            <div className="text-xs text-slate-500 mb-1">Q(s, a{i})</div>
            <div className={`text-lg font-black ${i === bestAction ? 'text-accent-teal' : 'text-white'}`}>
              {q.toFixed(3)}
            </div>
            <div className="text-[10px] text-slate-600 mt-1">{ACTION_LABELS[i]}</div>
            {i === bestAction && <div className="text-xs text-accent-teal mt-1">← max</div>}
          </div>
        ))}
      </div>
      <p className="text-[11px] text-slate-500">
        * The network has four outputs to show a typical DQN head; CartPole itself only has two
        actions, so only a₀/a₁ are executed in the environment. Weights are fixed and seeded —
        this network is <em>untrained</em>, so the Q-values show real arithmetic, not skill.
      </p>

      {/* Experience Replay Buffer */}
      {showExperienceReplay && (
        <div className="glass-card rounded-xl p-4">
          <div className="text-xs font-mono text-slate-500 mb-3">
            Experience Replay Buffer (s, a, r, s′) — real CartPole transitions
          </div>
          {experiences.length === 0 ? (
            <p className="text-xs text-slate-600">
              Run a forward pass to take a greedy action and record a transition.
            </p>
          ) : (
            <div className="space-y-2 max-h-32 overflow-y-auto">
              {experiences.map((exp, i) => (
                <div key={i} className="flex items-center gap-2 text-xs font-mono flex-wrap">
                  <span className="text-slate-500">{i}:</span>
                  <span className="text-accent-cyan">[{exp.s.map(v => v.toFixed(2)).join(', ')}]</span>
                  <span className="text-slate-600">→</span>
                  <span className="text-accent-purple">a{exp.a}</span>
                  <span className="text-slate-600">→</span>
                  <span className="text-accent-teal">+{exp.r}</span>
                  <span className="text-slate-600">→</span>
                  <span className="text-accent-cyan">[{exp.s2.map(v => v.toFixed(2)).join(', ')}]</span>
                  {exp.done && <span className="text-accent-rose">terminal</span>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Key concepts */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
        <div className="glass-card rounded-xl p-4">
          <div className="text-accent-cyan font-bold mb-1">🧠 Neural Network</div>
          <div className="text-slate-400 text-xs">
            {/* There is no cyan and no pink any more. The sign is carried by how deep the edge is
                drawn, which is what the one-hue palette leaves to separate two series. */}
            Approximates Q(s,a) for all actions in one pass. Deep edges are positive weights and
            pale ones negative; how solid an edge is, is |activation × weight|.
          </div>
        </div>
        <div className="glass-card rounded-xl p-4">
          <div className="text-accent-amber font-bold mb-1">🔄 Experience Replay</div>
          <div className="text-slate-400 text-xs">
            Store transitions in a buffer, sample randomly to break the correlation between
            consecutive states.
          </div>
        </div>
        <div className="glass-card rounded-xl p-4">
          <div className="text-accent-pink font-bold mb-1">🎯 Target Network</div>
          <div className="text-slate-400 text-xs">
            A frozen copy supplies the bootstrap target, so the target doesn't move every
            gradient step.
          </div>
        </div>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { useProgressAnimation } from '../hooks/useRunLoop';

import { useCanvas } from '../hooks/useCanvas';
type Mode = 'ac' | 'a2c';

interface Box {
  id: string;
  x: number; // fraction of width
  y: number; // fraction of height
  w: number;
  h: number;
  color: string;
  label: string;
  sub?: string;
  /** Draw as a stack of offset cards, for the parallel-workers box. */
  stacked?: boolean;
}

interface Flow {
  from: string;
  to: string;
  label?: string;
  color: string;
  /** Animation slot; flows in the same slot travel together. */
  slot: number;
}

interface Scene {
  boxes: Box[];
  flows: Flow[];
  slots: number;
  stages: { label: string; desc: string; color: string }[];
}

/**
 * One-step actor-critic: a single environment, and the critic's TD error δ is the signal the
 * actor learns from.
 */
function basicScene(): Scene {
  return {
    boxes: [
      { id: 'env', x: 0.5, y: 0.12, w: 130, h: 38, color: '#34d399', label: 'Environment', sub: '1 env' },
      { id: 'state', x: 0.16, y: 0.42, w: 92, h: 34, color: '#00d4ff', label: 'State s' },
      { id: 'reward', x: 0.84, y: 0.42, w: 108, h: 34, color: '#fb7185', label: 'r, s′' },
      { id: 'actor', x: 0.28, y: 0.72, w: 118, h: 46, color: '#f472b6', label: 'Actor', sub: 'π(a|s,θ)' },
      { id: 'critic', x: 0.72, y: 0.72, w: 118, h: 46, color: '#818cf8', label: 'Critic', sub: 'V(s,w)' },
      { id: 'delta', x: 0.5, y: 0.93, w: 190, h: 36, color: '#fbbf24', label: 'TD error δ', sub: 'r + γV(s′) − V(s)' },
    ],
    flows: [
      { from: 'env', to: 'state', label: 's', color: '#00d4ff', slot: 0 },
      { from: 'state', to: 'actor', color: '#f472b6', slot: 1 },
      { from: 'state', to: 'critic', color: '#818cf8', slot: 1 },
      { from: 'actor', to: 'env', label: 'a ~ π', color: '#f472b6', slot: 2 },
      { from: 'env', to: 'reward', label: 'r', color: '#fb7185', slot: 3 },
      { from: 'reward', to: 'delta', color: '#fbbf24', slot: 4 },
      { from: 'critic', to: 'delta', label: 'V', color: '#818cf8', slot: 4 },
      { from: 'delta', to: 'actor', label: 'δ∇log π', color: '#fbbf24', slot: 5 },
      { from: 'delta', to: 'critic', label: 'δ∇V', color: '#fbbf24', slot: 5 },
    ],
    slots: 6,
    stages: [
      { label: 'Observe', desc: 'One environment emits a single state s', color: '#00d4ff' },
      { label: 'Act', desc: 'Actor samples a ~ π(a|s,θ); critic scores V(s)', color: '#f472b6' },
      { label: 'Step', desc: 'Environment returns r and s′ — one transition', color: '#fb7185' },
      { label: 'Update on δ', desc: 'Both heads learn from the one-step TD error', color: '#fbbf24' },
    ],
  };
}

/**
 * A2C: several synchronised workers fill an n-step rollout buffer, and the actor learns from
 * an n-step advantage estimate rather than a single-step TD error.
 */
function a2cScene(n: number, workers: number): Scene {
  return {
    boxes: [
      {
        id: 'envs',
        x: 0.5,
        y: 0.12,
        w: 150,
        h: 38,
        color: '#34d399',
        label: 'Parallel Envs',
        sub: `${workers} workers, synced`,
        stacked: true,
      },
      { id: 'rollout', x: 0.5, y: 0.4, w: 210, h: 40, color: '#00d4ff', label: 'Rollout buffer', sub: `${n} steps × ${workers}` },
      { id: 'actor', x: 0.24, y: 0.71, w: 118, h: 46, color: '#f472b6', label: 'Actor', sub: 'π(a|s,θ)' },
      { id: 'critic', x: 0.76, y: 0.71, w: 118, h: 46, color: '#818cf8', label: 'Critic', sub: 'V(s,w)' },
      {
        id: 'adv',
        x: 0.5,
        y: 0.93,
        w: 250,
        h: 36,
        color: '#a855f7',
        label: `${n}-step advantage Â`,
        // Kept fully symbolic: canvas text can't mix superscript digits cleanly.
        sub: 'Σγᵏrₖ + γⁿ·V(sₜ₊ₙ) − V(sₜ)',
      },
    ],
    flows: [
      { from: 'envs', to: 'rollout', label: `${n}×(s,a,r)`, color: '#34d399', slot: 0 },
      { from: 'rollout', to: 'critic', label: 'V(sₜ), V(sₜ₊ₙ)', color: '#818cf8', slot: 1 },
      { from: 'rollout', to: 'actor', label: 'log π batch', color: '#f472b6', slot: 1 },
      { from: 'critic', to: 'adv', color: '#818cf8', slot: 2 },
      { from: 'adv', to: 'actor', label: 'Â∇log π', color: '#a855f7', slot: 3 },
      { from: 'adv', to: 'critic', label: 'Â² loss', color: '#a855f7', slot: 3 },
      { from: 'actor', to: 'envs', label: 'batched a', color: '#f472b6', slot: 4 },
    ],
    slots: 5,
    stages: [
      { label: 'Collect', desc: `${workers} envs step in lockstep for ${n} steps`, color: '#34d399' },
      { label: 'Batch', desc: 'One forward pass over the whole rollout', color: '#00d4ff' },
      { label: 'Bootstrap', desc: `Â uses ${n} real rewards, then γ${'ⁿ'}V(s₊${n})`, color: '#818cf8' },
      { label: 'Update once', desc: 'A single synchronous gradient step on both heads', color: '#a855f7' },
    ],
  };
}

const DURATION_MS = 3200;

export default function ActorCriticDiagram() {
  const [mode, setMode] = useState<Mode>('ac');
  const [nSteps, setNSteps] = useState(5);
  const [workers, setWorkers] = useState(4);
  const [progress, setProgress] = useState(1); // 1 = fully drawn
  const [isAnimating, setIsAnimating] = useState(false);
  const animation = useProgressAnimation(DURATION_MS);

  const scene = mode === 'ac' ? basicScene() : a2cScene(nSteps, workers);

  const runAnimation = () => {
    setIsAnimating(true);
    animation.start(setProgress, () => setIsAnimating(false));
  };

  const canvasRef = useCanvas((ctx, { width: w, height: h }) => {
    ctx.fillStyle = '#0d0d15';
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 12);
    ctx.fill();

    const at = (b: Box) => ({ x: b.x * w, y: 30 + b.y * (h - 70) });
    const byId = new Map(scene.boxes.map(b => [b.id, b]));

    // Where an edge should leave/enter a box: pick the side facing the other box.
    const anchor = (b: Box, towards: Box) => {
      const p = at(b);
      const q = at(towards);
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      if (Math.abs(dy) * b.w > Math.abs(dx) * b.h) {
        return { x: p.x + (dx / Math.abs(dy || 1)) * (b.h / 2), y: p.y + Math.sign(dy) * (b.h / 2) };
      }
      return { x: p.x + Math.sign(dx) * (b.w / 2), y: p.y + (dy / Math.abs(dx || 1)) * (b.w / 2) };
    };

    const slotProgress = (slot: number) => {
      const span = 1 / scene.slots;
      return Math.max(0, Math.min(1, (progress - slot * span) / span));
    };

    // Flows
    for (const flow of scene.flows) {
      const from = byId.get(flow.from)!;
      const to = byId.get(flow.to)!;
      const p = slotProgress(flow.slot);
      if (p <= 0) continue;

      const a = anchor(from, to);
      const b = anchor(to, from);
      const endX = a.x + (b.x - a.x) * p;
      const endY = a.y + (b.y - a.y) * p;

      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(endX, endY);
      ctx.strokeStyle = flow.color + (p >= 1 ? 'cc' : '88');
      ctx.lineWidth = 2;
      ctx.stroke();

      if (p < 1) {
        ctx.beginPath();
        ctx.arc(endX, endY, 4, 0, Math.PI * 2);
        ctx.fillStyle = flow.color;
        ctx.fill();
      } else {
        const angle = Math.atan2(b.y - a.y, b.x - a.x);
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x - 8 * Math.cos(angle - 0.4), b.y - 8 * Math.sin(angle - 0.4));
        ctx.lineTo(b.x - 8 * Math.cos(angle + 0.4), b.y - 8 * Math.sin(angle + 0.4));
        ctx.closePath();
        ctx.fillStyle = flow.color;
        ctx.fill();

        if (flow.label) {
          ctx.font = '9px JetBrains Mono, monospace';
          ctx.fillStyle = flow.color;
          ctx.textAlign = 'center';
          ctx.fillText(flow.label, (a.x + b.x) / 2, (a.y + b.y) / 2 - 5);
        }
      }
    }

    // Boxes
    for (const box of scene.boxes) {
      const p = at(box);
      const left = p.x - box.w / 2;
      const top = p.y - box.h / 2;

      if (box.stacked) {
        for (let i = 3; i >= 1; i--) {
          ctx.beginPath();
          ctx.roundRect(left + i * 4, top - i * 4, box.w, box.h, 8);
          ctx.fillStyle = '#0d0d15';
          ctx.fill();
          ctx.strokeStyle = box.color + '55';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }

      ctx.beginPath();
      ctx.roundRect(left, top, box.w, box.h, 8);
      ctx.fillStyle = box.color + '20';
      ctx.fill();
      ctx.strokeStyle = box.color;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = 'bold 10px Inter, sans-serif';
      ctx.fillStyle = box.color;
      ctx.fillText(box.label, p.x, box.sub ? p.y - 1 : p.y + 4);

      if (box.sub) {
        ctx.font = '8px JetBrains Mono, monospace';
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(box.sub, p.x, p.y + 11);
      }
    }

    ctx.font = 'bold 12px Inter, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'left';
    ctx.fillText(
      mode === 'a2c' ? 'Advantage Actor-Critic (A2C)' : 'One-step Actor-Critic',
      15,
      20
    );
  });

  const activeStage = Math.min(
    scene.stages.length - 1,
    Math.floor(progress * scene.stages.length)
  );

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex items-center gap-4 flex-wrap">
        <div role="group" aria-label="Architecture" className="flex items-center gap-1 glass-card rounded-xl overflow-hidden">
          {([
            { id: 'ac', label: 'One-step AC' },
            { id: 'a2c', label: 'A2C' },
          ] as const).map(m => (
            <button
              key={m.id}
              onClick={() => {
                setMode(m.id);
                setProgress(1);
              }}
              aria-pressed={mode === m.id}
              className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                mode === m.id ? 'bg-accent-purple/20 text-accent-purple' : 'text-slate-400 hover:text-white'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <button
          onClick={runAnimation}
          disabled={isAnimating}
          className="px-4 py-2 rounded-xl text-sm font-bold bg-gradient-to-r from-accent-pink to-accent-purple text-dark-900 hover:scale-105 transition-transform disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
        >
          {isAnimating ? '⚡ Animating...' : '▶ Run Data Flow'}
        </button>

        {mode === 'a2c' && (
          <>
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-500 font-mono" htmlFor="a2c-n">n</label>
              <input
                id="a2c-n"
                type="range"
                min="1"
                max="20"
                value={nSteps}
                onChange={e => setNSteps(parseInt(e.target.value))}
                className="w-20 accent-purple-400"
              />
              <span className="text-xs font-mono text-accent-purple w-6">{nSteps}</span>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-500 font-mono" htmlFor="a2c-workers">workers</label>
              <input
                id="a2c-workers"
                type="range"
                min="1"
                max="16"
                value={workers}
                onChange={e => setWorkers(parseInt(e.target.value))}
                className="w-20 accent-emerald-400"
              />
              <span className="text-xs font-mono text-accent-emerald w-6">{workers}</span>
            </div>
          </>
        )}
      </div>

      {/* Diagram */}
      <canvas
        ref={canvasRef}
        className="w-full h-80 rounded-xl"
        role="img"
        aria-label={
          mode === 'a2c'
            ? `A2C architecture: ${workers} parallel environments fill a ${nSteps}-step rollout buffer, critic and actor update once from an n-step advantage.`
            : 'One-step actor-critic architecture: a single environment produces one transition; both actor and critic update from the TD error delta.'
        }
      />

      {/* Stages */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {scene.stages.map((s, i) => (
          <div
            key={s.label}
            className="glass-card rounded-xl p-3 transition-all"
            style={{
              boxShadow: i === activeStage && progress < 1 ? `0 0 0 2px ${s.color}` : undefined,
            }}
          >
            <div className="flex items-center gap-2 mb-1">
              <span
                className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold text-dark-900 shrink-0"
                style={{ backgroundColor: s.color }}
                aria-hidden="true"
              >
                {i + 1}
              </span>
              <span className="text-xs font-bold text-white">{s.label}</span>
            </div>
            <p className="text-xs text-slate-500">{s.desc}</p>
          </div>
        ))}
      </div>

      {/* What actually differs */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div
          className={`glass-card rounded-xl p-4 border-l-4 transition-opacity ${
            mode === 'ac' ? 'border-accent-amber' : 'border-white/10 opacity-50'
          }`}
        >
          <h4 className="text-sm font-bold text-accent-amber mb-2">One-step Actor-Critic</h4>
          <ul className="text-xs text-slate-400 space-y-1">
            <li>• Critic signal: δ = r + γV(s′) − V(s)</li>
            <li>• One transition per update — highest bias, lowest variance</li>
            <li>• Single environment, update after every step</li>
            <li>• θ ← θ + α·δ·∇log π(a|s,θ)</li>
          </ul>
        </div>
        <div
          className={`glass-card rounded-xl p-4 border-l-4 transition-opacity ${
            mode === 'a2c' ? 'border-accent-purple' : 'border-white/10 opacity-50'
          }`}
        >
          <h4 className="text-sm font-bold text-accent-purple mb-2">A2C</h4>
          <ul className="text-xs text-slate-400 space-y-1">
            <li>• Critic signal: Â = Σₖ γᵏrₖ + γⁿV(s₊ₙ) − V(s)</li>
            <li>• n = {nSteps} real rewards before bootstrapping — less bias</li>
            <li>• {workers} envs stepped in lockstep, then one batched update</li>
            <li>• θ ← θ + α·Â·∇log π(a|s,θ), averaged over the batch</li>
          </ul>
        </div>
      </div>

      <div className="glass-card rounded-xl p-4 text-sm">
        <div className="flex items-start gap-3">
          <span className="text-lg" aria-hidden="true">💡</span>
          <div className="text-slate-400">
            <strong className="text-white">Why Actor-Critic?</strong> The actor learns{' '}
            <em>what to do</em>, the critic learns <em>how good states are</em>, and the critic's
            estimate replaces the raw return in the actor's gradient — cutting variance.
            Switching to A2C changes two things concretely: the advantage looks n steps ahead
            instead of one, and many environments are batched into a single synchronous update.
            Slide n up and you move along the bias–variance spectrum toward Monte Carlo.
          </div>
        </div>
      </div>
    </div>
  );
}

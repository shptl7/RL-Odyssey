import { useState } from 'react';
import { useCanvas } from '../hooks/useCanvas';
import MathBlock from './MathBlock';

export default function PPOVisualizer() {
  const [advantage, setAdvantage] = useState<number>(1.0); // positive or negative advantage
  const [epsilon, setEpsilon] = useState<number>(0.2); // clipping parameter
  const [currentRatio, setCurrentRatio] = useState<number>(1.1); // current policy ratio r_t(theta)

  const canvasRef = useCanvas((ctx, { width: w, height: h }) => {
    // Dark canvas background
    ctx.fillStyle = '#0d0d15';
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 12);
    ctx.fill();

    const pad = { left: 60, right: 30, top: 40, bottom: 50 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;

    // Ratio range: r from 0.4 to 1.6
    const minR = 0.4;
    const maxR = 1.6;
    const rangeR = maxR - minR;

    // Output range for objective L^CLIP
    // unclipped = r * A
    // clipped = clip(r, 1-eps, 1+eps) * A
    // L_clip = min(unclipped, clipped)
    const minObj = advantage >= 0 ? 0.2 : -1.8;
    const maxObj = advantage >= 0 ? 1.8 : -0.2;
    const rangeObj = maxObj - minObj;

    const toX = (r: number) => pad.left + ((r - minR) / rangeR) * plotW;
    const toY = (obj: number) => pad.top + ((maxObj - obj) / rangeObj) * plotH;

    // Draw Grid Lines
    ctx.strokeStyle = '#1a1a2e';
    ctx.lineWidth = 1;
    for (let r = 0.6; r <= 1.5; r += 0.2) {
      const x = toX(r);
      ctx.beginPath();
      ctx.moveTo(x, pad.top);
      ctx.lineTo(x, h - pad.bottom);
      ctx.stroke();

      ctx.font = '10px JetBrains Mono';
      ctx.fillStyle = '#64748b';
      ctx.textAlign = 'center';
      ctx.fillText(r.toFixed(1), x, h - pad.bottom + 16);
    }

    // Horizontal 0 or center line
    const zeroY = toY(0);
    if (zeroY >= pad.top && zeroY <= h - pad.bottom) {
      ctx.strokeStyle = '#2e2e52';
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(pad.left, zeroY);
      ctx.lineTo(w - pad.right, zeroY);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Clip boundary lines (1 - epsilon, 1 + epsilon)
    const clipLeftX = toX(1 - epsilon);
    const clipRightX = toX(1 + epsilon);

    ctx.strokeStyle = 'rgba(251, 191, 36, 0.3)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(clipLeftX, pad.top);
    ctx.lineTo(clipLeftX, h - pad.bottom);
    ctx.moveTo(clipRightX, pad.top);
    ctx.lineTo(clipRightX, h - pad.bottom);
    ctx.stroke();
    ctx.setLineDash([]);

    // Clip boundary labels
    ctx.font = '9px JetBrains Mono';
    ctx.fillStyle = '#fbbf24';
    ctx.textAlign = 'center';
    ctx.fillText(`1-ε (${(1 - epsilon).toFixed(2)})`, clipLeftX, pad.top - 8);
    ctx.fillText(`1+ε (${(1 + epsilon).toFixed(2)})`, clipRightX, pad.top - 8);

    // 1. Draw Unclipped Objective: r * A (Dotted Rose)
    ctx.beginPath();
    for (let i = 0; i <= 100; i++) {
      const r = minR + (i / 100) * rangeR;
      const unclipped = r * advantage;
      const x = toX(r);
      const y = toY(unclipped);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(244, 114, 182, 0.4)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.setLineDash([]);

    // 2. Draw Clipped Function: clip(r, 1-eps, 1+eps) * A (Dotted Cyan)
    ctx.beginPath();
    for (let i = 0; i <= 100; i++) {
      const r = minR + (i / 100) * rangeR;
      const clippedR = Math.max(1 - epsilon, Math.min(1 + epsilon, r));
      const clipped = clippedR * advantage;
      const x = toX(r);
      const y = toY(clipped);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(0, 212, 255, 0.3)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 3. Draw Final PPO Objective: min(r*A, clip(r)*A) (Solid Bold Teal)
    ctx.beginPath();
    for (let i = 0; i <= 100; i++) {
      const r = minR + (i / 100) * rangeR;
      const unclipped = r * advantage;
      const clippedR = Math.max(1 - epsilon, Math.min(1 + epsilon, r));
      const clipped = clippedR * advantage;
      const ppoVal = Math.min(unclipped, clipped);
      const x = toX(r);
      const y = toY(ppoVal);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // 4. Current Point marker
    const curUnclipped = currentRatio * advantage;
    const curClippedR = Math.max(1 - epsilon, Math.min(1 + epsilon, currentRatio));
    const curClipped = curClippedR * advantage;
    const curPPO = Math.min(curUnclipped, curClipped);

    const ptX = toX(currentRatio);
    const ptY = toY(curPPO);

    // Glow on current point
    const glow = ctx.createRadialGradient(ptX, ptY, 0, ptX, ptY, 16);
    glow.addColorStop(0, 'rgba(52, 211, 153, 0.8)');
    glow.addColorStop(1, 'rgba(52, 211, 153, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(ptX, ptY, 16, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(ptX, ptY, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Axis titles
    ctx.font = '11px Inter';
    ctx.fillStyle = '#94a3b8';
    ctx.textAlign = 'center';
    ctx.fillText('Probability Ratio  r_t(θ) = π_θ(a|s) / π_old(a|s)', w / 2, h - 12);

    ctx.save();
    ctx.translate(16, h / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('Surrogate Objective L(θ)', 0, 0);
    ctx.restore();

    // Legend
    ctx.font = '10px Inter';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#34d399';
    ctx.fillText('● L^CLIP (PPO Objective)', pad.left + 10, pad.top + 15);
    ctx.fillStyle = '#f472b6';
    ctx.fillText('--- r_t(θ) · Â_t (Unclipped)', pad.left + 10, pad.top + 30);
  });

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Advantage Switcher */}
        <div className="glass-card rounded-xl p-4">
          <label className="text-xs font-mono text-slate-400 block mb-2">Advantage Signal Â_t</label>
          <div role="group" aria-label="Advantage sign" className="flex gap-2">
            <button
              onClick={() => setAdvantage(1.0)}
              aria-pressed={advantage > 0}
              className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                advantage > 0 ? 'bg-accent-teal/20 text-accent-teal border border-accent-teal/40 shadow-sm' : 'bg-dark-700 text-slate-400 hover:text-white'
              }`}
            >
              Positive (+1.0)
              <div className="text-[9px] font-normal opacity-75">Action was good</div>
            </button>
            <button
              onClick={() => setAdvantage(-1.0)}
              aria-pressed={advantage < 0}
              className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                advantage < 0 ? 'bg-accent-rose/20 text-accent-rose border border-accent-rose/40 shadow-sm' : 'bg-dark-700 text-slate-400 hover:text-white'
              }`}
            >
              Negative (-1.0)
              <div className="text-[9px] font-normal opacity-75">Action was bad</div>
            </button>
          </div>
        </div>

        {/* Epsilon Slider */}
        <div className="glass-card rounded-xl p-4">
          <div className="flex justify-between text-xs font-mono text-slate-400 mb-2">
            <label htmlFor="ppo-epsilon">Clipping Range (ε)</label>
            <span className="text-accent-amber font-bold">{epsilon.toFixed(2)}</span>
          </div>
          <input
            id="ppo-epsilon"
            type="range"
            min="0.05"
            max="0.4"
            step="0.05"
            value={epsilon}
            onChange={(e) => setEpsilon(parseFloat(e.target.value))}
            className="w-full accent-amber-400"
          />
          <div className="text-[10px] text-slate-500 mt-2">
            Clip interval: [{(1 - epsilon).toFixed(2)}, {(1 + epsilon).toFixed(2)}]
          </div>
        </div>

        {/* Current Ratio Slider */}
        <div className="glass-card rounded-xl p-4">
          <div className="flex justify-between text-xs font-mono text-slate-400 mb-2">
            <label htmlFor="ppo-ratio">Policy Ratio r_t(θ)</label>
            <span className="text-accent-cyan font-bold">{currentRatio.toFixed(2)}</span>
          </div>
          <input
            id="ppo-ratio"
            type="range"
            min="0.5"
            max="1.5"
            step="0.02"
            value={currentRatio}
            onChange={(e) => setCurrentRatio(parseFloat(e.target.value))}
            className="w-full accent-cyan-400"
          />
          <div className="text-[10px] text-slate-500 mt-2">
            {currentRatio > 1 ? 'Action is MORE likely under new policy' : 'Action is LESS likely under new policy'}
          </div>
        </div>
      </div>

      {/* Canvas Plot */}
      <canvas
        ref={canvasRef}
        className="w-full h-72 rounded-xl"
        role="img"
        aria-label={`Clipped surrogate objective for advantage ${advantage}, epsilon ${epsilon}. At ratio ${currentRatio.toFixed(2)} the objective is ${Math.min(currentRatio * advantage, Math.max(1 - epsilon, Math.min(1 + epsilon, currentRatio)) * advantage).toFixed(2)}.`}
      />

      {/* Math Formulation */}
      <div className="glass-card rounded-xl p-4 font-mono text-xs text-center border border-white/5 space-y-2">
        <div className="text-slate-400">
          <span className="text-accent-teal font-bold">L^CLIP(θ)</span> = <span className="text-white">𝔼̂_t [ min(</span>
          <span className="text-accent-pink">r_t(θ)·Â_t</span>,{' '}
          <span className="text-accent-amber">clip(r_t(θ), 1-ε, 1+ε)·Â_t</span>
          <span className="text-white">) ]</span>
        </div>
      </div>

      {/* Intuitive Explanation */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="glass-card rounded-xl p-4 border-l-4 border-accent-teal">
          <div className="font-bold text-white mb-1 flex items-center gap-1.5 flex-wrap">
            When <MathBlock latex="\hat{A}_t > 0" /> (good action):
          </div>
          <p className="text-slate-400">
            The gradient encourages increasing <MathBlock latex="r_t(\theta)" /> up to{' '}
            <MathBlock latex="1+\epsilon" />. Beyond that the objective is{' '}
            <strong className="text-accent-teal">clipped</strong>, so an overly greedy update earns
            no extra reward and training stays stable.
          </p>
        </div>
        <div className="glass-card rounded-xl p-4 border-l-4 border-accent-rose">
          <div className="font-bold text-white mb-1 flex items-center gap-1.5 flex-wrap">
            When <MathBlock latex="\hat{A}_t < 0" /> (bad action):
          </div>
          <p className="text-slate-400">
            The gradient decreases the action probability. Once{' '}
            <MathBlock latex="r_t(\theta) < 1-\epsilon" /> the objective plateaus, so the algorithm
            doesn't over-penalise a policy on the strength of noisy samples.
          </p>
        </div>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';

import { useRunLoop } from '../hooks/useRunLoop';
import { useCanvas } from '../hooks/useCanvas';
import { ACCENT_DEEP, FONT_BODY, FONT_DATA, HEAT, INK, INK_FAINT, INK_SOFT, PAPER, RULE, withAlpha } from '../utils/palette';
// Simple 1D continuous action policy gradient demo
// Task: Learn to output the optimal action (target value) given a state
// Policy: Gaussian with learnable mean and fixed std

const TARGET = 0.7; // Optimal action
const STD = 0.3;

function gaussianPDF(x: number, mean: number, std: number): number {
  const z = (x - mean) / std;
  return Math.exp(-0.5 * z * z) / (std * Math.sqrt(2 * Math.PI));
}

function sampleGaussian(mean: number, std: number): number {
  // Box-Muller transform
  const u1 = Math.random();
  const u2 = Math.random();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return mean + z * std;
}

function reward(action: number): number {
  // Reward is negative squared distance from target
  return -Math.pow(action - TARGET, 2);
}

interface EpisodeData {
  action: number;
  reward: number;
  logProb: number;
}

const THETA_MIN = -1;
const THETA_MAX = 2;

/** Expected return of the Gaussian policy: E[-(a-target)²] = -(θ-target)² - σ². */
function expectedReturn(t: number): number {
  return -Math.pow(t - TARGET, 2) - STD * STD;
}

interface TrainState {
  theta: number;
  avgReward: number;
  episodes: EpisodeData[];
  thetaHistory: number[];
  step: number;
}

const INITIAL_TRAIN: TrainState = {
  theta: 0,
  avgReward: 0,
  episodes: [],
  thetaHistory: [0],
  step: 0,
};

export default function PolicyGradient() {
  const [alpha, setAlpha] = useState(0.1);
  const [baseline, setBaseline] = useState(true);
  const [isRunning, setIsRunning] = useState(false);
  const [train, setTrain] = useState<TrainState>(INITIAL_TRAIN);


  const trainRef = useRef(train);
  // Mirrored after commit rather than during render, per React's ref rules.
  useEffect(() => {
    trainRef.current = train;
  });
  const configRef = useRef({ alpha, baseline });
  // Mirrored after commit rather than during render, per React's ref rules.
  useEffect(() => {
    configRef.current = { alpha, baseline };
  });

  const { theta, avgReward, episodes, thetaHistory, step } = train;

  const trainStep = useCallback(() => {
    const { alpha: a, baseline: useBaseline } = configRef.current;
    const prev = trainRef.current;

    const action = sampleGaussian(prev.theta, STD);
    const r = reward(action);

    // ∇_θ log π(a|θ) for a Gaussian with fixed σ is (a - μ)/σ².
    const logProbGrad = (action - prev.theta) / (STD * STD);
    const advantage = useBaseline ? r - prev.avgReward : r;

    // Record the clipped value, so the trajectory chart matches the θ actually in use.
    const theta = Math.max(THETA_MIN, Math.min(THETA_MAX, prev.theta + a * advantage * logProbGrad));

    const next: TrainState = {
      theta,
      avgReward: prev.avgReward * 0.95 + r * 0.05,
      episodes: [
        ...prev.episodes.slice(-49),
        { action, reward: r, logProb: Math.log(gaussianPDF(action, prev.theta, STD)) },
      ],
      thetaHistory: [...prev.thetaHistory.slice(-99), theta],
      step: prev.step + 1,
    };

    trainRef.current = next;
    setTrain(next);
  }, []);

  useRunLoop(isRunning, 100, trainStep);

  // Draw policy visualization
  const canvasRef = useCanvas((ctx, { width: w, height: h }) => {
    ctx.fillStyle = PAPER;
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 8);
    ctx.fill();

    const pad = 30;
    const plotW = w - pad * 2;
    const plotH = h - pad * 2;

    // Action range: -1 to 2
    const minA = -0.5;
    const maxA = 1.5;
    const range = maxA - minA;

    // Draw x-axis
    ctx.strokeStyle = RULE;
    ctx.lineWidth = 1;
    ctx.beginPath();
    const zeroY = pad + plotH;
    ctx.moveTo(pad, zeroY);
    ctx.lineTo(w - pad, zeroY);
    ctx.stroke();

    // Draw target line
    const targetX = pad + ((TARGET - minA) / range) * plotW;
    ctx.strokeStyle = withAlpha(INK, 0.38);
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(targetX, pad);
    ctx.lineTo(targetX, pad + plotH);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = INK;
    ctx.font = FONT_BODY(10);
    ctx.fillText('target', targetX - 15, pad - 5);

    // Draw policy (Gaussian)
    ctx.beginPath();
    const maxPDF = gaussianPDF(theta, theta, STD);
    for (let i = 0; i <= 100; i++) {
      const a = minA + (i / 100) * range;
      const pdf = gaussianPDF(a, theta, STD);
      const px = pad + (i / 100) * plotW;
      const py = pad + plotH - (pdf / maxPDF) * plotH * 0.8;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = HEAT[3];
    ctx.lineWidth = 2;
    ctx.stroke();

    // Fill under curve
    ctx.lineTo(w - pad, pad + plotH);
    ctx.lineTo(pad, pad + plotH);
    ctx.closePath();
    ctx.fillStyle = withAlpha(HEAT[3], 0.12);
    ctx.fill();

    // Draw policy mean
    const meanX = pad + ((theta - minA) / range) * plotW;
    ctx.beginPath();
    ctx.arc(meanX, pad + plotH - 0.8 * plotH, 6, 0, Math.PI * 2);
    ctx.fillStyle = HEAT[3];
    ctx.fill();

    // Draw recent samples
    for (let i = 0; i < Math.min(10, episodes.length); i++) {
      const ep = episodes[episodes.length - 1 - i];
      const ax = pad + ((ep.action - minA) / range) * plotW;
      const opacity = 0.2 + (1 - i / 10) * 0.6;
      ctx.fillStyle = ep.reward > -0.1 ? withAlpha(INK, opacity) : withAlpha(INK_SOFT, opacity);
      ctx.beginPath();
      ctx.arc(ax, pad + plotH - 10, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Labels
    ctx.fillStyle = INK_FAINT;
    ctx.font = FONT_DATA(10);
    ctx.fillText(minA.toFixed(1), pad - 5, pad + plotH + 15);
    ctx.fillText(maxA.toFixed(1), w - pad - 10, pad + plotH + 15);
    ctx.fillText('action', w / 2 - 15, pad + plotH + 15);

    ctx.fillStyle = HEAT[3];
    ctx.fillText(`μ = ${theta.toFixed(3)}`, w - 70, 20);
  });

  // Draw reward/loss landscape
  const lossCanvasRef = useCanvas((ctx, { width: w, height: h }) => {
    ctx.fillStyle = PAPER;
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 8);
    ctx.fill();

    const pad = 20;
    const plotW = w - pad * 2;
    const plotH = h - pad * 2;

    // Derive the y-range from the curve itself over the θ window actually drawn. The old
    // hardcoded (E[R] + 1.5)/1.5 mapping pushed the left half of the curve off-canvas.
    const thetaRange = THETA_MAX - THETA_MIN;
    const minR = expectedReturn(THETA_MIN); // furthest point from the target
    const maxR = expectedReturn(TARGET); // the peak
    const spanR = maxR - minR || 1;

    const toX = (t: number) => pad + ((t - THETA_MIN) / thetaRange) * plotW;
    const toY = (r: number) => pad + plotH - ((r - minR) / spanR) * plotH;

    ctx.beginPath();
    for (let i = 0; i <= 100; i++) {
      const t = THETA_MIN + (i / 100) * thetaRange;
      const px = toX(t);
      const py = toY(expectedReturn(t));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = INK_FAINT;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Peak marker
    ctx.beginPath();
    ctx.arc(toX(TARGET), toY(maxR), 3, 0, Math.PI * 2);
    ctx.fillStyle = INK;
    ctx.fill();

    // θ trajectory along the landscape
    if (thetaHistory.length > 1) {
      ctx.beginPath();
      thetaHistory.forEach((t, i) => {
        const px = toX(t);
        const py = toY(expectedReturn(t));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.strokeStyle = ACCENT_DEEP;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(toX(theta), toY(expectedReturn(theta)), 5, 0, Math.PI * 2);
    ctx.fillStyle = ACCENT_DEEP;
    ctx.fill();

    // Labels
    ctx.fillStyle = INK_FAINT;
    ctx.font = FONT_BODY(9);
    ctx.fillText('E[R]', 5, pad + plotH / 2);
    ctx.fillText('θ', w / 2, h - 3);

    ctx.fillStyle = INK_FAINT;
    ctx.fillText('● Expected Return', w - 95, 15);
    ctx.fillStyle = ACCENT_DEEP;
    ctx.fillText('● θ trajectory', w - 95, 28);
  });

  const reset = () => {
    setIsRunning(false);
    trainRef.current = INITIAL_TRAIN;
    setTrain(INITIAL_TRAIN);
  };

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex items-center gap-4 flex-wrap">
        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-500 font-mono" htmlFor="pg-alpha">α</label>
          <input
            id="pg-alpha"
            type="range"
            min="0.01"
            max="0.5"
            step="0.01"
            value={alpha}
            onChange={(e) => setAlpha(parseFloat(e.target.value))}
            className="w-24 accent-accent"
          />
          <span className="text-xs font-mono text-accent-pink w-10">{alpha.toFixed(2)}</span>
        </div>
        <button
          onClick={() => setBaseline(!baseline)}
          aria-pressed={baseline}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
            baseline ? 'bg-accent-teal/20 text-accent-teal' : 'text-slate-400 glass-card'
          }`}
        >
          {baseline ? '✓ Baseline' : '○ No Baseline'}
        </button>
        <button
          onClick={() => setIsRunning(!isRunning)}
          className="px-4 py-2 rounded-xl text-sm font-bold bg-accent text-dark-900 hover:scale-105 transition-transform"
        >
          {isRunning ? '⏸ Pause' : '▶ Train'}
        </button>
        <button
          onClick={trainStep}
          disabled={isRunning}
          className="px-4 py-2 rounded-xl text-sm font-medium glass-card text-slate-300 hover:text-white transition-colors disabled:opacity-40"
        >
          Step →
        </button>
        <button onClick={reset} className="px-4 py-2 rounded-xl text-sm font-medium glass-card text-slate-300 hover:text-white transition-colors">
          ↻ Reset
        </button>
        <div className="text-sm text-slate-500 font-mono ml-auto">
          step = {step}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="glass-card rounded-xl p-4 text-center">
          <div className="text-xl font-black text-accent-pink">{theta.toFixed(3)}</div>
          <div className="text-xs text-slate-500">θ (policy mean)</div>
        </div>
        <div className="glass-card rounded-xl p-4 text-center">
          <div className="text-xl font-black text-accent-teal">{TARGET.toFixed(1)}</div>
          <div className="text-xs text-slate-500">Target</div>
        </div>
        <div className="glass-card rounded-xl p-4 text-center">
          <div className="text-xl font-black text-white">{Math.abs(theta - TARGET).toFixed(3)}</div>
          <div className="text-xs text-slate-500">|θ - target|</div>
        </div>
        <div className="glass-card rounded-xl p-4 text-center">
          <div className="text-xl font-black text-accent-amber">{avgReward.toFixed(3)}</div>
          <div className="text-xs text-slate-500">Avg Reward</div>
        </div>
      </div>

      {/* Visualizations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div>
          <div className="text-xs font-mono text-slate-500 mb-2">Policy π(a|θ) — Gaussian with mean θ</div>
          <canvas
            ref={canvasRef}
            className="w-full h-48 rounded-xl"
            role="img"
            aria-label={`Gaussian policy with mean ${theta.toFixed(3)} and standard deviation ${STD}, against a target of ${TARGET}.`}
          />
        </div>
        <div>
          <div className="text-xs font-mono text-slate-500 mb-2">Policy Optimization Landscape</div>
          <canvas
            ref={lossCanvasRef}
            className="w-full h-48 rounded-xl"
            role="img"
            aria-label={`Expected-return landscape. Theta is ${theta.toFixed(3)}, expected return ${expectedReturn(theta).toFixed(3)}, peak at ${TARGET}.`}
          />
        </div>
      </div>

      {/* REINFORCE equation */}
      <div className="glass-card rounded-xl p-4 font-mono text-sm text-center">
        <span className="text-accent-pink">θ</span>
        <span className="text-slate-500"> ← </span>
        <span className="text-accent-pink">θ</span>
        <span className="text-slate-500"> + </span>
        <span className="text-accent-amber">α</span>
        <span className="text-slate-500"> · </span>
        <span className="text-accent-teal">(R - b)</span>
        <span className="text-slate-500"> · </span>
        <span className="text-accent-indigo">∇ log π(a|θ)</span>
      </div>

      {/* Insight */}
      <div className="glass-card rounded-xl p-4 text-sm">
        <div className="flex items-start gap-3">
          <span className="text-lg">💡</span>
          <div className="text-slate-400">
            <strong className="text-white">REINFORCE:</strong> We directly optimize the policy parameter θ 
            by following the <em>policy gradient</em>. Watch how θ climbs the expected return landscape 
            toward the optimal value. The baseline reduces variance — toggle it off to see noisier updates!
          </div>
        </div>
      </div>
    </div>
  );
}

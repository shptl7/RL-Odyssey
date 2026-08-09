import { useState } from 'react';
import MathBlock from './MathBlock';
import { useDialog } from '../hooks/useDialog';

interface Props {
  onClose: () => void;
}

export default function CheatSheetModal({ onClose }: Props) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const dialogRef = useDialog<HTMLDivElement>(onClose);

  const rawCheatSheetText = `# Reinforcement Learning Master Cheat Sheet (Sutton & Barto)

## 1. Fundamental Equations
- Return: G_t = sum_{k=0}^inf gamma^k * R_{t+k+1}
- State Value: v_pi(s) = E_pi [ G_t | S_t = s ]
- Action Value: q_pi(s,a) = E_pi [ G_t | S_t = s, A_t = a ]
- Bellman Expectation for v_pi:
  v_pi(s) = sum_a pi(a|s) sum_{s',r} p(s',r|s,a) [ r + gamma * v_pi(s') ]
- Bellman Optimality for v*:
  v*(s) = max_a sum_{s',r} p(s',r|s,a) [ r + gamma * v*(s') ]
- Bellman Optimality for q*:
  q*(s,a) = sum_{s',r} p(s',r|s,a) [ r + gamma * max_a' q*(s',a') ]

## 2. Core Tabular Updates
- TD(0): V(S_t) <- V(S_t) + alpha * [ R_{t+1} + gamma * V(S_{t+1}) - V(S_t) ]
- SARSA (On-Policy): Q(S_t,A_t) <- Q(S_t,A_t) + alpha * [ R_{t+1} + gamma * Q(S_{t+1},A_{t+1}) - Q(S_t,A_t) ]
- Q-Learning (Off-Policy): Q(S_t,A_t) <- Q(S_t,A_t) + alpha * [ R_{t+1} + gamma * max_a Q(S_{t+1},a) - Q(S_t,A_t) ]

## 3. Function Approximation & Policy Gradients
- Semi-gradient TD(0): w <- w + alpha * [ R_{t+1} + gamma * v_hat(S_{t+1}, w) - v_hat(S_t, w) ] * grad_w v_hat(S_t, w)
- Policy Gradient Theorem: grad_theta J(theta) = E_pi [ grad_theta ln pi(a|s,theta) * Q_pi(s,a) ]
- REINFORCE with Baseline: theta <- theta + alpha * (G_t - b(S_t)) * grad_theta ln pi(A_t|S_t,theta)
- PPO Clipped Objective: L^CLIP(theta) = E_t [ min( r_t(theta)*A_t, clip(r_t(theta), 1-eps, 1+eps)*A_t ) ]
`;

  const copySheet = () => {
    // Rejects in insecure contexts (including file://), so surface the failure instead of
    // leaving the button silently stuck.
    navigator.clipboard.writeText(rawCheatSheetText).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      },
      () => {
        setCopyFailed(true);
        setTimeout(() => setCopyFailed(false), 2000);
      }
    );
  };

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="cheat-sheet-title"
      tabIndex={-1}
      onMouseDown={e => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 overflow-auto bg-paper flex items-center justify-center p-4 sm:p-6 focus:outline-none"
    >
      <div className="panel-lab rounded-3xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col border border-ink/10 shadow-2xl">
        {/* Modal Header */}
        <div className="p-4 sm:p-6 border-b border-ink/10 flex items-center justify-between gap-3 bg-paper-sunk/80">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-accent flex items-center justify-center text-xl shrink-0" aria-hidden="true">
                          </div>
            <div className="min-w-0">
              <h2 id="cheat-sheet-title" className="text-lg sm:text-xl font-medium text-ink">RL Master Cheat Sheet</h2>
              <p className="text-xs text-ink-soft truncate">Quick Reference for Sutton &amp; Barto Theory &amp; Algorithms</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={copySheet}
              className="px-3 py-1.5 rounded-xl text-xs font-medium bg-paper-sunk hover:bg-rule text-ink transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              {copyFailed ? '✕ Copy failed' : copied ? '✓ Copied Markdown' : 'Copy Markdown'}
            </button>
            <button
              onClick={onClose}
              aria-label="Close cheat sheet"
              className="w-9 h-9 rounded-xl panel-lab flex items-center justify-center text-ink-soft hover:text-ink transition-colors cursor-pointer"
            >
              <span aria-hidden="true">✕</span>
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="p-6 overflow-y-auto space-y-6 text-sm">
          {/* Section 1: Bellman Equations */}
          <div className="space-y-3">
            <h3 className="text-sm font-medium text-accent-deep uppercase tracking-wider flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-accent" />
              1. Bellman Equations Summary
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="bg-paper-sunk rounded-xl p-4 border border-ink/5">
                <div className="text-xs font-mono text-ink-soft mb-1">State Value v_π(s)</div>
                <div className="text-center py-1">
                  <MathBlock latex="v_\pi(s) = \sum_a \pi(a|s) \sum_{s',r} p(s',r|s,a)[r + \gamma v_\pi(s')]" display />
                </div>
              </div>
              <div className="bg-paper-sunk rounded-xl p-4 border border-ink/5">
                <div className="text-xs font-mono text-ink-soft mb-1">Action Value q_π(s,a)</div>
                <div className="text-center py-1">
                  <MathBlock latex="q_\pi(s,a) = \sum_{s',r} p(s',r|s,a)[r + \gamma \sum_{a'} \pi(a'|s') q_\pi(s',a')]" display />
                </div>
              </div>
              <div className="bg-paper-sunk rounded-xl p-4 border border-ink/5">
                <div className="text-xs font-mono text-ink-soft mb-1">Bellman Optimality v*(s)</div>
                <div className="text-center py-1">
                  <MathBlock latex="v_*(s) = \max_a \sum_{s',r} p(s',r|s,a)[r + \gamma v_*(s')]" display />
                </div>
              </div>
              <div className="bg-paper-sunk rounded-xl p-4 border border-ink/5">
                <div className="text-xs font-mono text-ink-soft mb-1">Bellman Optimality q*(s,a)</div>
                <div className="text-center py-1">
                  <MathBlock latex="q_*(s,a) = \sum_{s',r} p(s',r|s,a)[r + \gamma \max_{a'} q_*(s',a')]" display />
                </div>
              </div>
            </div>
          </div>

          {/* Section 2: Algorithm Comparison Matrix */}
          <div className="space-y-3">
            <h3 className="text-sm font-medium text-accent-deep uppercase tracking-wider flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-accent" />
              2. RL Algorithm Comparison Matrix
            </h3>
            <div className="overflow-x-auto rounded-xl border border-ink/5 bg-paper-sunk">
              <table className="w-full text-xs text-left">
                <thead className="bg-paper-sunk/60 text-ink-soft font-mono">
                  <tr>
                    <th className="p-3">Algorithm</th>
                    <th className="p-3">Model</th>
                    <th className="p-3">Policy Type</th>
                    <th className="p-3">Backup</th>
                    <th className="p-3">Target Formula</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink/5 text-ink">
                  <tr>
                    <td className="p-3 font-medium text-ink">Dynamic Prog.</td>
                    <td className="p-3 text-accent-deep">Model-Based</td>
                    <td className="p-3">On-Policy</td>
                    <td className="p-3">Full Expectation</td>
                    <td className="p-3 font-mono text-ink-soft">sum_a pi sum_s' p[r + gamma*v]</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-ink">Monte Carlo</td>
                    <td className="p-3 text-accent-deep">Model-Free</td>
                    <td className="p-3">On/Off-Policy</td>
                    <td className="p-3">Full Episode Return</td>
                    <td className="p-3 font-mono text-ink-soft">G_t (no bootstrap)</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-ink">SARSA</td>
                    <td className="p-3 text-accent-deep">Model-Free</td>
                    <td className="p-3 text-accent-deep">On-Policy</td>
                    <td className="p-3">1-Step Sample</td>
                    <td className="p-3 font-mono text-ink-soft">R + gamma * Q(S', A')</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-ink">Q-Learning</td>
                    <td className="p-3 text-accent-deep">Model-Free</td>
                    <td className="p-3 text-accent-deep">Off-Policy</td>
                    <td className="p-3">1-Step Sample</td>
                    <td className="p-3 font-mono text-ink-soft">R + gamma * max_a Q(S', a)</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-ink">REINFORCE</td>
                    <td className="p-3 text-accent-deep">Model-Free</td>
                    <td className="p-3 text-accent-deep">On-Policy</td>
                    <td className="p-3">Episode Sampling</td>
                    <td className="p-3 font-mono text-ink-soft">grad ln pi(a|s) * G_t</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-ink">Actor-Critic</td>
                    <td className="p-3 text-accent-deep">Model-Free</td>
                    <td className="p-3 text-accent-deep">On-Policy</td>
                    <td className="p-3">TD Bootstrapping</td>
                    <td className="p-3 font-mono text-ink-soft">grad ln pi(a|s) * A(s,a)</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 3: Deep RL Taxonomy */}
          <div className="space-y-3">
            <h3 className="text-sm font-medium text-accent-deep uppercase tracking-wider flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-accent" />
              3. Deep RL Taxonomy & Modern Extensions
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="panel-lab rounded-xl p-4">
                <div className="font-medium text-accent-deep mb-1">DQN Family</div>
                <p className="text-ink-soft">
                  Value-based off-policy with Replay Buffer, Target Network, Double Q, Dueling Architecture, Prioritized Experience Replay.
                </p>
              </div>
              <div className="panel-lab rounded-xl p-4">
                <div className="font-medium text-accent-deep mb-1">Policy Gradient Family</div>
                <p className="text-ink-soft">
                  Direct policy optimization: TRPO (trust regions via KL-divergence), PPO (clipped surrogate objective), A3C/A2C.
                </p>
              </div>
              <div className="panel-lab rounded-xl p-4">
                <div className="font-medium text-accent-deep mb-1">Continuous Action DRL</div>
                <p className="text-ink-soft">
                  Deterministic & Soft Actor-Critic: DDPG (Deep Deterministic Policy Gradient), TD3 (Twin Delayed DDPG), SAC (Maximum Entropy).
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-ink/10 bg-paper-sunk/50 flex justify-end">
          <button
            onClick={onClose}
            className="px-6 py-2.5 rounded-xl font-medium bg-accent text-ink"
          >
            Close Sheet
          </button>
        </div>
      </div>
    </div>
  );
}

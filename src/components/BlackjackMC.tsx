import { useCallback, useEffect, useRef, useState } from 'react';
import { useRunLoop } from '../hooks/useRunLoop';
import { useCanvas } from '../hooks/useCanvas';
import { argmaxRandomTies } from '../rl/random';
import {
  FONT_BODY,
  FONT_DATA,
  HEAT,
  HEAT_TEXT,
  INK_FAINT,
  PAPER_SUNK,
  heatStep,
} from '../utils/palette';

/**
 * Blackjack as set up in Sutton & Barto Example 5.1.
 *
 * State is (player sum, dealer's showing card, whether the player holds a usable ace) —
 * "usable" meaning an ace currently counted as 11, which can be demoted to 1 to escape a
 * bust. The player automatically hits below 12, since there is no way to bust, so every
 * decision state has a sum of 12–21.
 */

type Action = 0 | 1; // 0 = stick, 1 = hit

/** Cards are 1–10, where 1 is an ace and all face cards count as 10. */
function drawCard(): number {
  return Math.min(10, Math.floor(Math.random() * 13) + 1);
}

interface Hand {
  sum: number;
  usableAce: boolean;
}

/**
 * Add a card to a hand. An ace counts as 11 whenever that fits; if the hand later busts and
 * an ace is still being counted as 11, demote it to 1.
 */
function hit(hand: Hand, card: number): Hand {
  let sum = hand.sum;
  let usableAce = hand.usableAce;

  if (card === 1 && sum + 11 <= 21) {
    sum += 11;
    usableAce = true;
  } else {
    sum += card === 1 ? 1 : card;
  }

  if (sum > 21 && usableAce) {
    sum -= 10;
    usableAce = false;
  }

  return { sum, usableAce };
}

function stateKey(sum: number, dealerShowing: number, usableAce: boolean): string {
  return `${sum}-${dealerShowing}-${usableAce ? 1 : 0}`;
}

export interface Episode {
  states: string[];
  actions: Action[];
  reward: number;
  playerSum: number;
  dealerSum: number;
  playerBust: boolean;
}

interface Learning {
  /** First-visit returns for V(s). */
  vSum: Map<string, number>;
  vCount: Map<string, number>;
  /** First-visit returns for Q(s,a), as [stick, hit]. */
  qValue: Map<string, [number, number]>;
  qCount: Map<string, [number, number]>;
}

function emptyLearning(): Learning {
  return { vSum: new Map(), vCount: new Map(), qValue: new Map(), qCount: new Map() };
}

type PolicyName = 'stick20' | 'random' | 'learned';

const LEARNED_EPSILON = 0.1;

function chooseAction(
  policy: PolicyName,
  hand: Hand,
  key: string,
  qValue: Map<string, [number, number]>
): Action {
  if (policy === 'stick20') return hand.sum >= 20 ? 0 : 1;
  if (policy === 'random') return Math.random() < 0.5 ? 0 : 1;

  // ε-soft greedy. Without the ε the greedy policy would stick from the very first episode
  // (all-zero ties) and Q(s, hit) would never be visited again — MC control needs either
  // exploring starts or a soft policy.
  if (Math.random() < LEARNED_EPSILON) return Math.random() < 0.5 ? 0 : 1;
  const q = qValue.get(key) ?? [0, 0];
  return argmaxRandomTies(q) as Action;
}

function playEpisode(policy: PolicyName, qValue: Map<string, [number, number]>): Episode {
  // Deal.
  let player = hit(hit({ sum: 0, usableAce: false }, drawCard()), drawCard());
  const dealerShowing = drawCard();
  let dealer = hit(hit({ sum: 0, usableAce: false }, dealerShowing), drawCard());

  const playerNatural = player.sum === 21;
  const dealerNatural = dealer.sum === 21;

  const states: string[] = [];
  const actions: Action[] = [];

  if (playerNatural || dealerNatural) {
    const reward = playerNatural && dealerNatural ? 0 : playerNatural ? 1 : -1;
    return {
      states,
      actions,
      reward,
      playerSum: player.sum,
      dealerSum: dealer.sum,
      playerBust: false,
    };
  }

  // Below 12 hitting is free, so it isn't a decision.
  while (player.sum < 12) {
    player = hit(player, drawCard());
  }

  // Player's turn.
  for (;;) {
    const key = stateKey(player.sum, dealerShowing, player.usableAce);
    const action = chooseAction(policy, player, key, qValue);
    states.push(key);
    actions.push(action);

    if (action === 0) break;

    player = hit(player, drawCard());
    if (player.sum > 21) {
      return {
        states,
        actions,
        reward: -1,
        playerSum: player.sum,
        dealerSum: dealer.sum,
        playerBust: true,
      };
    }
    if (player.sum === 21) break; // nothing left to decide
  }

  // Dealer's fixed policy: hit until 17.
  while (dealer.sum < 17) {
    dealer = hit(dealer, drawCard());
  }

  let reward: number;
  if (dealer.sum > 21 || player.sum > dealer.sum) reward = 1;
  else if (player.sum < dealer.sum) reward = -1;
  else reward = 0;

  return { states, actions, reward, playerSum: player.sum, dealerSum: dealer.sum, playerBust: false };
}

/** First-visit MC update, returning fresh maps rather than mutating the existing ones. */
function applyEpisode(prev: Learning, episode: Episode): Learning {
  const vSum = new Map(prev.vSum);
  const vCount = new Map(prev.vCount);
  const qValue = new Map(prev.qValue);
  const qCount = new Map(prev.qCount);

  const seenStates = new Set<string>();
  const seenPairs = new Set<string>();

  for (let i = 0; i < episode.states.length; i++) {
    const state = episode.states[i];
    const action = episode.actions[i];

    if (!seenStates.has(state)) {
      seenStates.add(state);
      vSum.set(state, (vSum.get(state) ?? 0) + episode.reward);
      vCount.set(state, (vCount.get(state) ?? 0) + 1);
    }

    const pair = `${state}|${action}`;
    if (!seenPairs.has(pair)) {
      seenPairs.add(pair);
      // Copy before writing — the arrays in `prev` must stay untouched.
      const counts: [number, number] = [...(qCount.get(state) ?? [0, 0])] as [number, number];
      const values: [number, number] = [...(qValue.get(state) ?? [0, 0])] as [number, number];
      counts[action] += 1;
      values[action] += (episode.reward - values[action]) / counts[action];
      qCount.set(state, counts);
      qValue.set(state, values);
    }
  }

  return { vSum, vCount, qValue, qCount };
}

export default function BlackjackMC() {
  const [learning, setLearning] = useState<Learning>(emptyLearning);
  const [episodes, setEpisodes] = useState(0);
  const [tally, setTally] = useState({ wins: 0, losses: 0, draws: 0 });
  const [lastEpisode, setLastEpisode] = useState<Episode | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [policy, setPolicy] = useState<PolicyName>('stick20');
  const [aceView, setAceView] = useState<'noAce' | 'ace'>('noAce');
  const [speed, setSpeed] = useState(50);


  const learningRef = useRef(learning);
  // Mirrored after commit rather than during render, per React's ref rules.
  useEffect(() => {
    learningRef.current = learning;
  });
  const policyRef = useRef(policy);
  // Mirrored after commit rather than during render, per React's ref rules.
  useEffect(() => {
    policyRef.current = policy;
  });

  const runEpisode = useCallback(() => {
    const episode = playEpisode(policyRef.current, learningRef.current.qValue);
    const next = applyEpisode(learningRef.current, episode);
    learningRef.current = next;

    setLearning(next);
    setLastEpisode(episode);
    setEpisodes(e => e + 1);
    setTally(t => ({
      wins: t.wins + (episode.reward === 1 ? 1 : 0),
      losses: t.losses + (episode.reward === -1 ? 1 : 0),
      draws: t.draws + (episode.reward === 0 ? 1 : 0),
    }));
  }, []);

  useRunLoop(isRunning, Math.max(5, 200 - speed * 1.8), runEpisode);

  const reset = useCallback(() => {
    setIsRunning(false);
    const fresh = emptyLearning();
    learningRef.current = fresh;
    setLearning(fresh);
    setEpisodes(0);
    setTally({ wins: 0, losses: 0, draws: 0 });
    setLastEpisode(null);
  }, []);

  // Value function heatmap
  const canvasRef = useCanvas((ctx, { width: w, height: h }) => {
    const left = 34;
    const top = 30;
    const bottom = 18;
    const cellW = (w - left - 8) / 10;
    const cellH = (h - top - bottom) / 10;

    ctx.font = FONT_BODY(10);
    ctx.fillStyle = INK_FAINT;
    ctx.textAlign = 'left';
    ctx.fillText('Dealer showing →', left, 12);

    ctx.textAlign = 'center';
    for (let d = 1; d <= 10; d++) {
      ctx.fillText(d === 1 ? 'A' : String(d), left + (d - 0.5) * cellW, 25);
    }

    const wantAce = aceView === 'ace';

    for (let p = 21; p >= 12; p--) {
      const row = 21 - p;
      ctx.fillStyle = INK_FAINT;
      ctx.textAlign = 'right';
      ctx.fillText(String(p), left - 6, top + row * cellH + cellH / 2 + 3);

      for (let d = 1; d <= 10; d++) {
        const col = d - 1;
        const key = stateKey(p, d, wantAce);
        const count = learning.vCount.get(key) ?? 0;
        const value = count > 0 ? (learning.vSum.get(key) ?? 0) / count : 0;

        // A state value runs -1 to +1, so it maps onto the ramp at (v + 1) / 2 — a state the player
        // loses from every time lands on the coldest plate, one they always win from on the hottest.
        // Five plates, not a rose-to-emerald interpolation: the estimates are noisy early on, and a
        // continuous ramp renders that noise as detail it does not have.
        const step = heatStep((value + 1) / 2);

        ctx.fillStyle = count === 0 ? PAPER_SUNK : HEAT[step];
        ctx.fillRect(left + col * cellW, top + row * cellH, cellW - 1, cellH - 1);

        if (count > 10) {
          ctx.fillStyle = HEAT_TEXT[step];
          ctx.font = FONT_DATA(8);
          ctx.textAlign = 'center';
          ctx.fillText(value.toFixed(1), left + (col + 0.5) * cellW, top + row * cellH + cellH / 2 + 3);
          ctx.font = FONT_BODY(10);
        }
      }
    }

    ctx.fillStyle = INK_FAINT;
    ctx.font = FONT_BODY(9);
    ctx.textAlign = 'center';
    ctx.fillText(
      wantAce ? 'With a usable ace' : 'No usable ace',
      w / 2,
      h - 4
    );
  });

  const winRate = episodes > 0 ? ((tally.wins / episodes) * 100).toFixed(1) : '0.0';
  const statesSeen = learning.vCount.size;

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex items-center gap-4 flex-wrap">
        <div role="group" aria-label="Policy" className="flex items-center gap-1 glass-card rounded-xl overflow-hidden">
          {(['stick20', 'random', 'learned'] as const).map(p => (
            <button
              key={p}
              onClick={() => {
                setPolicy(p);
                reset();
              }}
              aria-pressed={policy === p}
              className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                policy === p ? 'bg-accent-amber/20 text-accent-amber' : 'text-slate-400 hover:text-white'
              }`}
            >
              {p === 'stick20' ? 'Stick≥20' : p === 'random' ? 'Random' : 'ε-soft learned'}
            </button>
          ))}
        </div>

        <div role="group" aria-label="Ace view" className="flex items-center gap-1 glass-card rounded-xl overflow-hidden">
          {([
            { id: 'noAce', label: 'No ace' },
            { id: 'ace', label: 'Usable ace' },
          ] as const).map(v => (
            <button
              key={v.id}
              onClick={() => setAceView(v.id)}
              aria-pressed={aceView === v.id}
              className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                aceView === v.id ? 'bg-accent-cyan/20 text-accent-cyan' : 'text-slate-400 hover:text-white'
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-500 font-mono" htmlFor="bj-speed">speed</label>
          <input
            id="bj-speed"
            type="range"
            min="1"
            max="100"
            value={speed}
            onChange={e => setSpeed(parseInt(e.target.value))}
            className="w-20 accent-accent"
          />
        </div>
        <button
          onClick={() => setIsRunning(r => !r)}
          className="px-4 py-2 rounded-xl text-sm font-bold bg-accent text-dark-900 hover:scale-105 transition-transform cursor-pointer"
        >
          {isRunning ? '⏸ Pause' : '▶ Run'}
        </button>
        <button
          onClick={runEpisode}
          disabled={isRunning}
          className="px-4 py-2 rounded-xl text-sm font-medium glass-card text-slate-300 hover:text-white transition-colors disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          Episode →
        </button>
        <button
          onClick={reset}
          className="px-4 py-2 rounded-xl text-sm font-medium glass-card text-slate-300 hover:text-white transition-colors cursor-pointer"
        >
          ↻ Reset
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-3">
        <div className="glass-card rounded-xl p-4 text-center">
          <div className="text-2xl font-black text-white">{episodes}</div>
          <div className="text-xs text-slate-500">Episodes</div>
        </div>
        <div className="glass-card rounded-xl p-4 text-center">
          <div className="text-2xl font-black text-accent-emerald">{tally.wins}</div>
          <div className="text-xs text-slate-500">Wins</div>
        </div>
        <div className="glass-card rounded-xl p-4 text-center">
          <div className="text-2xl font-black text-accent-rose">{tally.losses}</div>
          <div className="text-xs text-slate-500">Losses</div>
        </div>
        <div className="glass-card rounded-xl p-4 text-center">
          <div className="text-2xl font-black text-slate-400">{tally.draws}</div>
          <div className="text-xs text-slate-500">Draws</div>
        </div>
        <div className="glass-card rounded-xl p-4 text-center">
          <div className="text-2xl font-black text-accent-cyan">{winRate}%</div>
          <div className="text-xs text-slate-500">Win Rate</div>
        </div>
      </div>

      {/* Last episode */}
      {lastEpisode && (
        <div className="glass-card rounded-xl p-4">
          <div className="text-xs font-mono text-slate-500 mb-2">Last Episode</div>
          {lastEpisode.states.length === 0 ? (
            <div className="text-xs text-slate-400">
              Natural blackjack dealt — no decision to make.
            </div>
          ) : (
            <div className="flex items-center gap-2 flex-wrap">
              {lastEpisode.states.map((state, i) => {
                const [sum, dealer, ace] = state.split('-');
                return (
                  <div key={i} className="flex items-center gap-1">
                    <div className="px-2 py-1 rounded bg-dark-700 text-xs font-mono">
                      <span className="text-slate-400">P:</span>
                      <span className="text-white">{sum}</span>
                      {ace === '1' && <span className="text-accent-amber">ᴬ</span>}
                      <span className="text-slate-600 mx-1">|</span>
                      <span className="text-slate-400">D:</span>
                      <span className="text-white">{dealer === '1' ? 'A' : dealer}</span>
                    </div>
                    <span
                      className={`text-xs font-bold ${
                        lastEpisode.actions[i] === 0 ? 'text-accent-teal' : 'text-accent-amber'
                      }`}
                    >
                      {lastEpisode.actions[i] === 0 ? 'stick' : 'hit'}
                    </span>
                    {i < lastEpisode.states.length - 1 && <span className="text-slate-600">→</span>}
                  </div>
                );
              })}
              <span
                className={`ml-2 px-2 py-1 rounded text-xs font-bold ${
                  lastEpisode.reward === 1
                    ? 'bg-accent-emerald/20 text-accent-emerald'
                    : lastEpisode.reward === -1
                    ? 'bg-accent-rose/20 text-accent-rose'
                    : 'bg-slate-600/20 text-slate-400'
                }`}
              >
                {lastEpisode.playerBust
                  ? `BUST (${lastEpisode.playerSum})`
                  : lastEpisode.reward === 1
                  ? 'WIN'
                  : lastEpisode.reward === -1
                  ? 'LOSS'
                  : 'DRAW'}
              </span>
              <span className="text-[10px] text-slate-600 font-mono">
                dealer {lastEpisode.dealerSum}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Heatmap */}
      <div>
        <div className="text-xs font-mono text-slate-500 mb-2 flex items-center justify-between">
          <span>State Value V(s) — player sum vs dealer showing</span>
          <span>{statesSeen} states visited</span>
        </div>
        <canvas
          ref={canvasRef}
          className="w-full h-64 rounded-lg bg-dark-800"
          role="img"
          aria-label={`Estimated state values after ${episodes} episodes, ${statesSeen} distinct states visited. Green is winning, red is losing, dark cells are unvisited.`}
        />
      </div>

      <div className="glass-card rounded-xl p-4 text-sm">
        <div className="flex items-start gap-3">
          <span className="text-lg" aria-hidden="true">💡</span>
          <div className="text-slate-400">
            <strong className="text-white">Monte Carlo:</strong> values come from averaging the
            returns of <em>complete</em> episodes — no bootstrapping. Dark cells are states never
            visited, which is the whole reason MC control needs a soft policy: the ε-soft
            "learned" option keeps hitting states a purely greedy policy would abandon. Watch the
            top rows (20–21) go green and the 12–16 band stay red against a strong dealer card.
          </div>
        </div>
      </div>
    </div>
  );
}

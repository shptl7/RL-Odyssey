import { useCallback, useMemo, useState } from 'react';
import {
  EMPTY_BOARD,
  isOver,
  play,
  search,
  winner,
  type Board,
  type MoveStat,
} from '../rl/mcts';

/**
 * Chapter 8.11, as a figure: decision-time planning you can play against.
 *
 * Everything before this section learns a policy once and reads it off. MCTS spends its computation
 * on the state it is actually in, and throws the result away as soon as the move is made — which is
 * why the numbers on the board change completely after every turn rather than accumulating.
 *
 * The board shows the search rather than only its conclusion: every legal square carries the share
 * of the search spent on it and the value it came back with. That is the thing worth seeing, because
 * it is where the four steps end up — selection sends visits to promising lines, and the visit
 * counts are how much the search trusts its own answer.
 */

const HUMAN = 1 as const;
const MACHINE = -1 as const;

export default function MonteCarloTreeSearch() {
  const [board, setBoard] = useState<Board>(EMPTY_BOARD);
  const [iterations, setIterations] = useState(600);
  const [thinking, setThinking] = useState<MoveStat[] | null>(null);
  const [seed, setSeed] = useState(1);

  const over = isOver(board);
  const result = winner(board);
  const humanTurn = board.filter(c => c !== 0).length % 2 === 0;

  /**
   * What the search would do if it moved now, shown while it is the reader's turn.
   *
   * Recomputed on every board change, which is the honest thing for a decision-time method: no part
   * of the previous search is reused, because the previous search was about a different state.
   */
  const preview = useMemo(() => {
    if (over || humanTurn) return null;
    return search(board, MACHINE, iterations, 1.4, seed);
  }, [board, over, humanTurn, iterations, seed]);

  const playHuman = useCallback(
    (square: number) => {
      if (over || !humanTurn || board[square] !== 0) return;
      const afterHuman = play(board, square, HUMAN);
      setBoard(afterHuman);

      if (isOver(afterHuman)) {
        setThinking(null);
        return;
      }

      const reply = search(afterHuman, MACHINE, iterations, 1.4, seed);
      setThinking(reply.stats);
      setBoard(play(afterHuman, reply.best, MACHINE));
    },
    [board, over, humanTurn, iterations, seed]
  );

  const reset = useCallback(() => {
    setBoard(EMPTY_BOARD);
    setThinking(null);
    setSeed(s => s + 1);
  }, []);

  const stats = preview?.stats ?? thinking;
  const totalVisits = stats?.reduce((sum, s) => sum + s.visits, 0) ?? 0;
  const byMove = new Map((stats ?? []).map(s => [s.move, s]));

  const status = over
    ? result === HUMAN
      ? 'you win — which means the search was given a losing position, not that it blundered'
      : result === MACHINE
        ? 'the search wins'
        : 'a draw, which is what tic-tac-toe is with correct play on both sides'
    : humanTurn
      ? 'your move'
      : 'searching…';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-4">
        <button onClick={reset} className="px-4 py-2 rounded-xl t-label panel-lab text-ink cursor-pointer">
          ↻ New game
        </button>

        <label className="t-figure-note" htmlFor="mcts-iterations">
          iterations per move
        </label>
        <input
          id="mcts-iterations"
          type="range"
          min={20}
          max={3000}
          step={20}
          value={iterations}
          onChange={e => setIterations(Number(e.target.value))}
          className="w-40 accent-accent"
        />
        <span className="t-caption w-12">{iterations}</span>

        <span className="t-caption ml-auto">{status}</span>
      </div>

      <div className="flex flex-wrap gap-8">
        {/**
         * A grid, not a group. `role="group"` in these labs means a set of toggles, and the suite
         * requires every button inside one to carry `aria-pressed` — which these must not, because
         * they are moves rather than states. Rows and gridcells wrapping the buttons is the same
         * shape Figure 1 uses, and for the same reason: putting the role on the button itself would
         * cost it the button role.
         */}
        <div
          className="grid grid-cols-3 gap-1 shrink-0"
          role="grid"
          aria-rowcount={3}
          aria-colcount={3}
          aria-label="Tic-tac-toe board. Each empty square shows the share of the search spent on it."
        >
          {[0, 1, 2].map(row => (
            <div key={row} role="row" className="contents">
          {board.slice(row * 3, row * 3 + 3).map((cell, column) => {
            const i = row * 3 + column;
            const stat = byMove.get(i);
            const share = stat && totalVisits > 0 ? stat.visits / totalVisits : 0;

            return (
              <div key={i} role="gridcell" aria-colindex={column + 1}>
              <button
                onClick={() => playHuman(i)}
                disabled={over || !humanTurn || cell !== 0}
                aria-label={
                  cell !== 0
                    ? `Square ${i + 1}, ${cell === HUMAN ? 'yours' : 'the search'}`
                    : stat
                      ? `Square ${i + 1}, empty. ${(share * 100).toFixed(0)}% of the search, value ${stat.value.toFixed(2)}`
                      : `Square ${i + 1}, empty`
                }
                className="w-20 h-20 rounded-lg panel-lab flex flex-col items-center justify-center cursor-pointer disabled:cursor-default relative"
                /* The share of the search, as a wash behind the square. Coral because it is data —
                   and it is the only thing on this figure that is. */
                style={
                  cell === 0 && share > 0
                    ? { backgroundColor: `color-mix(in srgb, var(--accent) ${Math.round(share * 70)}%, var(--paper-sunk))` }
                    : undefined
                }
              >
                {cell !== 0 ? (
                  <span className="t-readout">{cell === HUMAN ? '✕' : '○'}</span>
                ) : stat ? (
                  <>
                    <span className="t-caption text-ink">{(share * 100).toFixed(0)}%</span>
                    <span className="t-caption">{stat.value.toFixed(2)}</span>
                  </>
                ) : null}
              </button>
              </div>
            );
          })}
            </div>
          ))}
        </div>

        <div className="min-w-0 flex-1 space-y-3">
          <p className="t-figure-note">
            Each square carries the share of the search that went into it, and underneath, the value
            it came back with — from the search&rsquo;s point of view, so +1 is a win for it.
          </p>
          <p className="t-figure-note">
            The move played is the <span className="text-ink">most visited</span>, not the
            highest-valued. A line explored once can have a perfect average and nothing behind it;
            visits are the search&rsquo;s own measure of how much it believes itself.
          </p>
        </div>
      </div>

      <div className="figure-stats">
        <div className="figure-stat">
          <div className="t-readout">{iterations}</div>
          <div className="t-figure-note">rollouts per move</div>
        </div>
        <div className="figure-stat">
          <div className="t-readout text-accent-deep">{stats?.length ?? 0}</div>
          <div className="t-figure-note">moves considered</div>
        </div>
        <div className="figure-stat">
          <div className="t-readout">1.4</div>
          <div className="t-figure-note">exploration constant</div>
        </div>
        <div className="figure-stat">
          <div className="t-readout">0</div>
          <div className="t-figure-note">of it kept after the move</div>
        </div>
      </div>

      <p className="t-body">
        <span className="text-ink">Nothing here is learned.</span> Every one of the four steps —
        select by UCB1, expand one child, play the rest out at random, carry the result back up —
        happens after you move, on the position in front of it, and is discarded as soon as the reply
        is chosen. That is what makes it decision-time planning rather than the background planning
        of the rest of the chapter, and it is why turning the slider down makes it play visibly worse
        immediately, with no memory of having ever played better.
      </p>

      <p className="t-figure-note">
        Tic-tac-toe is a draw with correct play, so a well-fed search should never lose. The suite
        checks that against the game solved exhaustively by minimax rather than against itself:
        across a set of real positions, the move it picks must preserve the game&rsquo;s value.
      </p>
    </div>
  );
}

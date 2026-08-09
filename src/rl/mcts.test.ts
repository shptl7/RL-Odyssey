import { describe, expect, it } from 'vitest';
import {
  EMPTY_BOARD,
  isOver,
  legalMoves,
  minimax,
  optimalMoves,
  play,
  search,
  winner,
  type Board,
  type Player,
} from './mcts';

/**
 * The search is checked against the game solved exactly, not against itself. Tic-tac-toe is small
 * enough to minimax outright, so every assertion below has a source of truth that owes nothing to
 * the code under test — which is the only reason to pick a toy domain for a search algorithm.
 */

/** `.` empty, `x` and `o`. Reading order. */
function boardOf(text: string): Board {
  const cells = text.replace(/[^.xo]/g, '').split('');
  expect(cells).toHaveLength(9);
  return cells.map(c => (c === 'x' ? 1 : c === 'o' ? -1 : 0));
}

describe('the game', () => {
  it('finds a line in any direction', () => {
    expect(winner(boardOf('xxx ... ...'))).toBe(1);
    expect(winner(boardOf('o.. o.. o..'))).toBe(-1);
    expect(winner(boardOf('x.. .x. ..x'))).toBe(1);
    expect(winner(boardOf('..o .o. o..'))).toBe(-1);
    expect(winner(boardOf('xo. ox. .xo'))).toBe(0);
  });

  it('knows when it is over', () => {
    expect(isOver(EMPTY_BOARD)).toBe(false);
    expect(isOver(boardOf('xxx ooo ...'))).toBe(true);
    // A full board with no line is a draw, and still over.
    expect(isOver(boardOf('xox xoo oxx'))).toBe(true);
    expect(winner(boardOf('xox xoo oxx'))).toBe(0);
  });

  it('only offers empty squares', () => {
    expect(legalMoves(boardOf('x.o .x. o..'))).toEqual([1, 3, 5, 7, 8]);
    expect(legalMoves(boardOf('xox oxo xox'))).toEqual([]);
  });
});

describe('minimax, which everything else is checked against', () => {
  it('makes tic-tac-toe a draw from the start', () => {
    // The known result. If this is ever anything but 0 the source of truth is broken and every
    // assertion below it is worthless.
    expect(minimax(EMPTY_BOARD, 1)).toBe(0);
  });

  it('sees a win in one', () => {
    expect(minimax(boardOf('xx. oo. ...'), 1)).toBe(1);
  });

  it('sees that it must block', () => {
    /**
     * O to move with X on both top corners: the block at 1 draws and everything else loses, so
     * minimax reports exactly one optimal move.
     *
     * The position this test used first was `xx. o.. ...`, where blocking looks equally forced and
     * is not — X already has a forced win there, so every move scores the same and the assertion
     * was checking nothing. Minimax said so, which is the reason it is in the module.
     */
    expect(minimax(boardOf('x.x .o. ...'), -1)).toBe(0);
    expect(optimalMoves(boardOf('x.x .o. ...'), -1)).toEqual([1]);
  });
});

describe('MCTS', () => {
  it('takes a win when there is one', () => {
    const board = boardOf('xx. oo. ...');
    for (const iterations of [200, 800]) {
      expect(search(board, 1, iterations, 1.4, 3).best, `${iterations} iterations`).toBe(2);
    }
  });

  it('blocks a loss when it must', () => {
    // The one position above where a single move saves the game; anything else is a loss.
    const board = boardOf('x.x .o. ...');
    expect(search(board, -1, 1500, 1.4, 5).best).toBe(1);
  });

  it('prefers a win to a block when it has both', () => {
    // X can complete the top row at 2, or block O's left column at 6. Taking the win is correct
    // and a search that only ever reacts to threats would get this wrong.
    const board = boardOf('xx. o.. o..');
    expect(search(board, 1, 1200, 1.4, 7).best).toBe(2);
  });

  it('plays a game-theoretically optimal move from the empty board', () => {
    // Every opening is a draw with correct play, so "optimal" is all nine — a weak claim. The real
    // one is below it: the search must not be *worse* than the position it was handed.
    const result = search(EMPTY_BOARD, 1, 2000, 1.4, 11);
    expect(optimalMoves(EMPTY_BOARD, 1)).toContain(result.best);
  });

  it('never picks a move that throws the game away', () => {
    /**
     * The strongest check available, and the reason minimax is in the module. Across a set of real
     * positions, the move MCTS chooses must preserve the game-theoretic value — a search that
     * turned a draw into a loss would still look busy on the figure.
     */
    const positions: [string, Player][] = [
      ['x.. .o. ...', 1],
      ['xo. .x. ...', -1],
      ['x.o .x. ...', -1],
      ['xx. oo. ...', 1],
      ['xox .o. x..', 1],
      ['x.. .x. o.o', -1],
    ];

    for (const [text, player] of positions) {
      const board = boardOf(text);
      const chosen = search(board, player, 2000, 1.4, 13).best;
      expect(optimalMoves(board, player), `${text} for ${player === 1 ? 'x' : 'o'}`).toContain(
        chosen
      );
    }
  });

  it('reports every legal move, with visits concentrated on the good ones', () => {
    const board = boardOf('xx. oo. ...');
    const { stats } = search(board, 1, 1000, 1.4, 17);

    expect(stats.map(s => s.move)).toEqual(legalMoves(board));
    expect(stats.reduce((sum, s) => sum + s.visits, 0)).toBe(1000);

    // The winning move should carry far more of the search than the rest put together.
    const winning = stats.find(s => s.move === 2)!;
    const others = stats.filter(s => s.move !== 2).reduce((sum, s) => sum + s.visits, 0);
    expect(winning.visits).toBeGreaterThan(others);
    expect(winning.value).toBeGreaterThan(0.9);
  });

  it('searches more sharply the more iterations it is given', () => {
    // Same position, same seed: the fraction of the search spent on the winning move rises.
    const board = boardOf('xx. o.o ...');
    const share = (n: number) => {
      const { stats } = search(board, 1, n, 1.4, 19);
      const total = stats.reduce((sum, s) => sum + s.visits, 0);
      return (stats.find(s => s.move === 2)?.visits ?? 0) / total;
    };
    expect(share(2000)).toBeGreaterThan(share(150));
  });

  it('is deterministic for a seed', () => {
    const board = boardOf('x.. .o. ...');
    expect(search(board, 1, 500, 1.4, 23)).toEqual(search(board, 1, 500, 1.4, 23));
    expect(search(board, 1, 500, 1.4, 23)).not.toEqual(search(board, 1, 500, 1.4, 24));
  });

  it('exploits only, with no exploration term', () => {
    // c = 0 makes UCB1 a greedy mean, which is still a legal search — it just commits early. The
    // check is that it does not crash or stop reporting, since the figure offers c as a control.
    const { stats, best } = search(boardOf('xx. oo. ...'), 1, 400, 0, 29);
    expect(stats.length).toBeGreaterThan(0);
    expect(legalMoves(boardOf('xx. oo. ...'))).toContain(best);
  });

  it('plays into a finished game without inventing moves', () => {
    const done = boardOf('xxx oo. ...');
    expect(isOver(done)).toBe(true);
    expect(search(done, -1, 100, 1.4, 31).stats).toEqual([]);
  });
});

describe('play', () => {
  it('does not modify the board it is given', () => {
    const board = EMPTY_BOARD;
    const next = play(board, 4, 1);
    expect(board[4]).toBe(0);
    expect(next[4]).toBe(1);
  });
});

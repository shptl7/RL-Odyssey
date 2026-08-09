import { seededRng, type Rng } from './random';

/**
 * Chapter 8.11 — Monte Carlo Tree Search.
 *
 * The last section of the planning chapter is about decision-time planning: rather than learning a
 * policy once and reading it off, spend computation *now*, on the state you are actually in, and
 * throw the results away afterwards. MCTS is the form of that which works.
 *
 * Four steps per iteration, and the module is written so each is nameable rather than folded
 * together: selection descends the tree by UCB1, expansion adds one child, simulation plays the
 * rest of the game at random, and backup carries the result up the path it came down.
 *
 * Tic-tac-toe as the domain, chosen because it is small enough to check the search against the
 * truth: the tests solve the game exhaustively by minimax and assert MCTS agrees with it. A domain
 * where nobody knows the right answer would let a broken search look fine.
 */

/** 0 empty, 1 for the first player (X), -1 for the second (O). */
export type Board = readonly number[];
export type Player = 1 | -1;

export const EMPTY_BOARD: Board = Array(9).fill(0);

const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

/** 1 or -1 if that player has a line, 0 for a draw or an unfinished game. */
export function winner(board: Board): number {
  for (const [a, b, c] of LINES) {
    if (board[a] !== 0 && board[a] === board[b] && board[b] === board[c]) return board[a];
  }
  return 0;
}

export function legalMoves(board: Board): number[] {
  const moves: number[] = [];
  for (let i = 0; i < 9; i++) if (board[i] === 0) moves.push(i);
  return moves;
}

export function isOver(board: Board): boolean {
  return winner(board) !== 0 || legalMoves(board).length === 0;
}

export function play(board: Board, move: number, player: Player): Board {
  const next = [...board];
  next[move] = player;
  return next;
}

interface Node {
  readonly board: Board;
  /** Whose turn it is at this node. */
  readonly player: Player;
  /** The move that led here, for reporting the root's children. */
  readonly move: number;
  visits: number;
  /** Total value from the point of view of the player who moved *into* this node. */
  total: number;
  children: Node[];
  /** Moves not yet expanded, popped as children are added. */
  untried: number[];
}

function makeNode(board: Board, player: Player, move: number): Node {
  return { board, player, move, visits: 0, total: 0, children: [], untried: legalMoves(board) };
}

/**
 * UCB1 for trees: exploitation plus an exploration bonus that decays as a child is visited.
 *
 * The value is negated because a child's `total` is kept from the point of view of the player who
 * moved into it, which is the opponent of the player choosing here. Storing one number and flipping
 * its sign on the way up is the whole of how a two-player search stays honest about whose turn it
 * is.
 */
function ucb1(child: Node, parentVisits: number, c: number): number {
  if (child.visits === 0) return Number.POSITIVE_INFINITY;
  return child.total / child.visits + c * Math.sqrt(Math.log(parentVisits) / child.visits);
}

/** Plays the game out at random and returns the result from the first player's point of view. */
function rollout(board: Board, player: Player, rng: Rng): number {
  let current = board;
  let turn = player;

  while (!isOver(current)) {
    const moves = legalMoves(current);
    current = play(current, moves[Math.floor(rng() * moves.length)], turn);
    turn = turn === 1 ? -1 : 1;
  }

  return winner(current);
}

export interface MoveStat {
  readonly move: number;
  readonly visits: number;
  /** Mean value for the player to move, in [-1, 1]. */
  readonly value: number;
}

export interface SearchResult {
  readonly best: number;
  readonly stats: MoveStat[];
  readonly iterations: number;
}

/**
 * Search from `board` with `player` to move, and report what each legal move is worth.
 *
 * The move returned is the most *visited* rather than the highest valued, which is the standard
 * choice and the more robust one: a child with one lucky rollout can have the best mean and almost
 * no evidence behind it, and visit count is the search's own measure of how much it trusts a line.
 */
export function search(
  board: Board,
  player: Player,
  iterations: number,
  explorationC: number,
  seed: number
): SearchResult {
  const rng: Rng = seededRng(seed);
  const root = makeNode(board, player, -1);

  for (let i = 0; i < iterations; i++) {
    const path: Node[] = [root];
    let node = root;

    // 1. Selection — descend by UCB1 while the node is fully expanded and not terminal.
    while (node.untried.length === 0 && node.children.length > 0) {
      let best = node.children[0];
      let bestScore = ucb1(best, node.visits, explorationC);
      for (const child of node.children.slice(1)) {
        const score = ucb1(child, node.visits, explorationC);
        if (score > bestScore) {
          best = child;
          bestScore = score;
        }
      }
      node = best;
      path.push(node);
    }

    // 2. Expansion — one child, chosen at random from the moves not yet tried.
    if (node.untried.length > 0 && !isOver(node.board)) {
      const index = Math.floor(rng() * node.untried.length);
      const move = node.untried.splice(index, 1)[0];
      const child = makeNode(play(node.board, move, node.player), node.player === 1 ? -1 : 1, move);
      node.children.push(child);
      node = child;
      path.push(node);
    }

    // 3. Simulation — play the rest out at random from wherever selection and expansion left off.
    const outcome = isOver(node.board) ? winner(node.board) : rollout(node.board, node.player, rng);

    // 4. Backup — every node on the path, each from the point of view of whoever moved into it.
    for (const visited of path) {
      visited.visits += 1;
      // `visited.player` is who moves *at* that node, so the player who moved into it is the other.
      const moverIntoNode: Player = visited.player === 1 ? -1 : 1;
      visited.total += outcome * moverIntoNode;
    }
  }

  const stats: MoveStat[] = root.children
    .map(child => ({
      move: child.move,
      visits: child.visits,
      // `child.total` is from the mover-into-child's view, which is the player searching here.
      value: child.visits > 0 ? child.total / child.visits : 0,
    }))
    .sort((a, b) => a.move - b.move);

  const best = stats.reduce((a, b) => (b.visits > a.visits ? b : a), stats[0] ?? { move: -1, visits: -1, value: 0 });

  return { best: best.move, stats, iterations };
}

/**
 * The game solved exactly, for the tests to check the search against.
 *
 * Tic-tac-toe has under 550,000 reachable positions and this is only ever called from tests, so a
 * plain memoised minimax is enough — the point is to have a source of truth that owes nothing to
 * the code being tested.
 */
export function minimax(board: Board, player: Player, memo = new Map<string, number>()): number {
  const key = `${board.join('')}:${player}`;
  const cached = memo.get(key);
  if (cached !== undefined) return cached;

  const w = winner(board);
  if (w !== 0 || legalMoves(board).length === 0) {
    memo.set(key, w);
    return w;
  }

  let best = player === 1 ? -Infinity : Infinity;
  for (const move of legalMoves(board)) {
    const value = minimax(play(board, move, player), player === 1 ? -1 : 1, memo);
    best = player === 1 ? Math.max(best, value) : Math.min(best, value);
  }

  memo.set(key, best);
  return best;
}

/** Every move that preserves the game-theoretic value of the position. */
export function optimalMoves(board: Board, player: Player): number[] {
  const memo = new Map<string, number>();
  const best = minimax(board, player, memo);
  return legalMoves(board).filter(
    move => minimax(play(board, move, player), player === 1 ? -1 : 1, memo) === best
  );
}

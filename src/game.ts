import { type Game, GameError } from '@tapisvert/tapis';

// An edge between two neighbouring dots. 'h' runs right from dot (row, col),
// 'v' runs down from it.
export interface Edge {
  dir: 'h' | 'v';
  row: number;
  col: number;
}

export interface State {
  size: number;      // boxes per side
  h: number[][];     // size + 1 rows of size edges; -1 or the seat that drew it
  v: number[][];     // size rows of size + 1 edges
  boxes: number[][]; // -1 or the seat that closed it
  scores: number[];
  turn: number;
  last: Edge | null;
}

const grid = (rows: number, cols: number) => Array.from({ length: rows }, () => new Array<number>(cols).fill(-1));

// Two players get the usual 5 by 5. More players need more boxes to share.
export function boardSize(seats: number): number {
  return seats === 2 ? 5 : 6;
}

export function isFree(s: State, e: Edge): boolean {
  return (e.dir === 'h' ? s.h : s.v)[e.row]?.[e.col] === -1;
}

export const dotsAndBoxes: Game<State> = {
  id: 'dots-and-boxes',
  version: '1',
  minSeats: 2,
  maxSeats: 4,
  setup(ctx) {
    const size = boardSize(ctx.seats);
    return {
      size,
      h: grid(size + 1, size),
      v: grid(size, size + 1),
      boxes: grid(size, size),
      scores: new Array<number>(ctx.seats).fill(0),
      turn: (ctx.gameNumber - 1) % ctx.seats,
      last: null,
    };
  },
  act(s, { seat, action, args }, ctx) {
    if (action !== 'draw') throw new GameError(`unknown action ${action}`);
    if (seat !== s.turn) throw new GameError('not your turn');
    const a = args as Partial<Edge> | null;
    if (!a || (a.dir !== 'h' && a.dir !== 'v')) throw new GameError('draw takes { dir, row, col }');
    const e: Edge = { dir: a.dir, row: Number(a.row), col: Number(a.col) };
    const lines = e.dir === 'h' ? s.h : s.v;
    if (lines[e.row]?.[e.col] === undefined) throw new GameError('no such line');
    if (!isFree(s, e)) throw new GameError('that line is already drawn');
    lines[e.row][e.col] = seat;
    s.last = e;

    // A line borders the box after it and the box before it.
    let closed = 0;
    const before = e.dir === 'h' ? [e.row - 1, e.col] : [e.row, e.col - 1];
    for (const [r, c] of [[e.row, e.col], before]) {
      if (s.boxes[r]?.[c] !== -1) continue;
      if (s.h[r][c] < 0 || s.h[r + 1][c] < 0 || s.v[r][c] < 0 || s.v[r][c + 1] < 0) continue;
      s.boxes[r][c] = seat;
      closed++;
    }
    s.scores[seat] += closed;
    // Closing a box earns another turn, so whose turn it is belongs here and
    // not to the engine.
    if (!closed) s.turn = (seat + 1) % ctx.seats;
    return s;
  },
  globalScene: (s) => structuredClone(s) as never,
  outcome(s) {
    if (s.scores.reduce((a, b) => a + b) < s.size * s.size) return null;
    const best = Math.max(...s.scores);
    const winners = s.scores.flatMap((n, seat) => (n === best ? [seat] : []));
    if (winners.length === s.scores.length) return { winners: [], draw: true };
    return { winners, draw: false };
  },
};

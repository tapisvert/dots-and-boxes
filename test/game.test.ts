import assert from 'node:assert/strict';
import { test } from 'node:test';
import { replay, Table } from '@tapisvert/tapis';
import { dotsAndBoxes, type Edge, isFree, type State } from '../src/game.ts';
import { initials } from '../src/web.ts';

function table(seats = 2) {
  let i = 0;
  const t = new Table(dotsAndBoxes, { seats, entropy: (n) => (i++).toString(16).padStart(n * 2, '0') });
  const tokens = Array.from({ length: seats }, (_, s) => t.join(`p${s}`).token);
  const state = () => t.store?.game as State;
  const draw = (dir: 'h' | 'v', row: number, col: number) => t.act(tokens[state().turn], 'draw', { dir, row, col });
  return { t, tokens, state, draw };
}

function freeEdges(s: State): Edge[] {
  const all: Edge[] = [];
  for (const dir of ['h', 'v'] as const) (dir === 'h' ? s.h : s.v).forEach((r, row) => r.forEach((_, col) => all.push({ dir, row, col })));
  return all.filter((e) => isFree(s, e));
}

test('closing a box scores and earns another turn; anything else passes it', () => {
  const { state, draw } = table();
  for (const [d, r, c, next] of [['h', 0, 0, 1], ['h', 1, 0, 0], ['v', 0, 0, 1]] as const) {
    assert.ok(draw(d, r, c).accepted);
    assert.equal(state().turn, next);
  }
  assert.ok(draw('v', 0, 1).accepted);
  assert.equal(state().boxes[0][0], 1);
  assert.deepEqual(state().scores, [0, 1]);
  assert.equal(state().turn, 1, 'seat 1 goes again');
  draw('h', 4, 4);
  assert.equal(state().turn, 0);
});

test('one line can close two boxes, across and down', () => {
  for (const [shared, others] of [
    [['v', 0, 1], [['h', 0, 0], ['h', 1, 0], ['v', 0, 0], ['h', 0, 1], ['h', 1, 1], ['v', 0, 2]]],
    [['h', 1, 0], [['h', 0, 0], ['v', 0, 0], ['v', 0, 1], ['h', 2, 0], ['v', 1, 0], ['v', 1, 1]]],
  ] as const) {
    const { state, draw } = table();
    for (const [d, r, c] of others) draw(d, r, c);
    assert.deepEqual(state().scores, [0, 0]);
    const who = state().turn;
    draw(...(shared as ['h' | 'v', number, number]));
    assert.equal(state().scores[who], 2);
    assert.equal(state().turn, who);
  }
});

test('illegal lines are refused and change nothing', () => {
  const { t, tokens, state, draw } = table();
  draw('h', 0, 0);
  const before = structuredClone(t.store);
  assert.match(t.act(tokens[0], 'draw', { dir: 'h', row: 1, col: 1 }).error as string, /not your turn/);
  assert.match(draw('h', 0, 0).error as string, /already drawn/);
  for (const bad of [null, 3, {}, { dir: 'd', row: 0, col: 0 }, { dir: 'h', row: 6, col: 0 }, { dir: 'h', row: 0, col: 5 }, { dir: 'v', row: 5, col: 0 }, { dir: 'h', row: -1, col: 0 }, { dir: 'h', row: 0.5, col: 0 }, { dir: 'h', row: 'length', col: 0 }]) {
    assert.equal(t.act(tokens[state().turn], 'draw', bad as never).accepted, false, JSON.stringify(bad));
  }
  assert.deepEqual(t.store, before);
});

test('random games with 2 to 4 players end with every box owned, and replay', () => {
  let seed = 7;
  const rnd = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  let ties = 0;
  for (let g = 0; g < 60; g++) {
    const seats = 2 + (g % 3);
    const { t, state, draw } = table(seats);
    let lines = 0;
    while (t.phase === 'playing') {
      const free = freeEdges(state());
      const e = free[rnd(free.length)];
      const was = state();
      assert.ok(draw(e.dir, e.row, e.col).accepted);
      lines++;
      const gained = state().scores.reduce((a, b) => a + b) - was.scores.reduce((a, b) => a + b);
      assert.equal(state().turn, gained ? was.turn : (was.turn + 1) % seats);
    }
    const s = state();
    assert.equal(lines, 2 * s.size * (s.size + 1), 'the game ends with the last line');
    s.scores.forEach((n, seat) => assert.equal(s.boxes.flat().filter((b) => b === seat).length, n));
    const best = Math.max(...s.scores);
    const o = t.store?.outcome;
    if (o?.draw) assert.ok(s.scores.every((n) => n === best));
    else assert.deepEqual(o?.winners, [...s.scores.keys()].filter((k) => s.scores[k] === best));
    if ((o?.winners.length ?? 0) !== 1) ties++;
    assert.deepEqual(replay(dotsAndBoxes, t.record() as never).game, s);
  }
  assert.ok(ties > 0, 'the sample includes a shared win');
});

test('initials stay distinct', () => {
  assert.deepEqual(initials(['Ann', 'bob']), ['A', 'B']);
  assert.deepEqual(initials(['Ann', 'Al', 'Cat']), ['An', 'Al', 'C']);
  assert.deepEqual(initials(['Ann', 'Anna']), ['A1', 'A2']);
});

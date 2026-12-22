import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { serveGame, type Table } from '@tapisvert/tapis';
import { type Browser, chromium, type Page } from 'playwright';
import { dotsAndBoxes, type Edge, isFree, type State } from '../../src/game.ts';

let browser: Browser;
before(async () => {
  browser = await chromium.launch();
});
after(() => browser.close());

const SIZES = [[320, 568], [390, 844], [740, 360]];

async function sit(names: string[]) {
  const { host, table, webPort } = await serveGame(dotsAndBoxes, {
    id: 'dots',
    web: { title: 'Dots and boxes', module: new URL('../../src/web.ts', import.meta.url) },
    bind: '127.0.0.1',
    port: 0,
    webPort: 0,
    print: () => {},
  });
  const url = `http://127.0.0.1:${webPort}/`;
  const errors: string[] = [];
  const phones: Page[] = [];
  for (const [i, name] of names.entries()) {
    const context = await browser.newContext({ viewport: { width: SIZES[i][0], height: SIZES[i][1] }, isMobile: true, hasTouch: true });
    const p = await context.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(url);
    await p.fill('input[name=name]', name);
    await p.tap('.join button');
    await p.waitForSelector('text=You are in');
    phones.push(p);
  }
  await phones[0].tap('.start');
  await Promise.all(phones.map((p) => p.waitForSelector('.db-paper svg')));
  const state = () => (table as Table<State>).store?.game as State;
  // Taps where a finger would, `off` boxes away from the middle of the line.
  const draw = async (e: Edge, off = 0.12) => {
    const version = table.version;
    const p = phones[state().turn];
    // The page has to have caught up: it refuses to act on an old board.
    const drawn = [...state().h, ...state().v].flat().filter((x) => x >= 0).length;
    await p.waitForFunction((n) => document.querySelectorAll('.db-line').length === n, drawn);
    await p.waitForSelector('text=/Your turn|Draw again/');
    const box = (await p.locator('.db-paper svg').boundingBox()) as { x: number; y: number; width: number };
    const unit = box.width / (state().size + 0.7);
    const [x, y] = e.dir === 'h' ? [e.col + 0.5, e.row + off] : [e.col + off, e.row + 0.5];
    await p.touchscreen.tap(box.x + (x + 0.35) * unit, box.y + (y + 0.35) * unit);
    for (let i = 0; i < 100 && table.version === version; i++) await new Promise((r) => setTimeout(r, 20));
    assert.ok(table.version > version, `tapping ${e.dir} ${e.row},${e.col} drew something`);
    assert.deepEqual(state().last, e);
  };
  const close = async () => {
    for (const c of browser.contexts()) await c.close();
    await host.close();
    assert.deepEqual(errors, []);
  };
  return { url, table, phones, state, draw, close };
}

test('three phones play a whole game by touch, one of them reloading on the way', async () => {
  const g = await sit(['Ann', 'Al', 'Cat']);
  try {
    let seed = 5;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let n = 0; g.table.phase === 'playing'; n++) {
      const s = g.state();
      const free: Edge[] = [];
      for (const dir of ['h', 'v'] as const)
        (dir === 'h' ? s.h : s.v).forEach((r, row) => r.forEach((_, col) => isFree(s, { dir, row, col }) && free.push({ dir, row, col })));
      if (n === 40) await g.phones[s.turn].reload();
      await g.draw(free[rnd(free.length)], [-0.12, 0, 0.12][n % 3]);
    }
    const { scores } = g.state();
    assert.equal(scores.reduce((a, b) => a + b), 36);
    const winner = scores.indexOf(Math.max(...scores));
    if (scores.filter((x) => x === scores[winner]).length === 1) await g.phones[winner].waitForSelector('text=You win!');
    for (const [seat, letters] of ['An', 'Al', 'C'].entries()) {
      assert.equal(await g.phones[0].locator('.db-initial', { hasText: letters }).count(), scores[seat], 'every box carries its owner');
    }
    await g.phones[2].tap('text=Play again');
    await g.phones[1].waitForSelector('text=Your turn');
    assert.equal(g.state().turn, 1, 'the next player starts');
  } finally {
    await g.close();
  }
});

test('a finger can slide to another line, or away to draw none', async () => {
  const g = await sit(['Ann', 'Bob']);
  try {
    const p = g.phones[0];
    const box = (await p.locator('.db-paper svg').boundingBox()) as { x: number; y: number; width: number };
    const unit = box.width / 5.7;
    const at = (x: number, y: number) => [box.x + (x + 0.35) * unit, box.y + (y + 0.35) * unit] as const;
    await p.mouse.move(...at(0.5, 0));
    await p.mouse.down();
    assert.equal(await p.locator('.db-aim').count(), 1);
    await p.mouse.move(...at(0.5, 0.5));
    assert.equal(await p.locator('.db-aim').count(), 0, 'the middle of a box is no line');
    await p.mouse.up();
    assert.equal(g.state().last, null);
    await p.mouse.move(...at(0.5, 0));
    await p.mouse.down();
    await p.mouse.move(...at(2, 1.5));
    await p.mouse.up();
    await g.phones[1].waitForSelector('text=Your turn');
    assert.deepEqual(g.state().last, { dir: 'v', row: 1, col: 2 });
  } finally {
    await g.close();
  }
});

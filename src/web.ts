import { el, type GameModule, type View } from '@tapisvert/tapis/web';
import { type Edge, isFree, type State } from './game.ts';

const SVG = 'http://www.w3.org/2000/svg';

function svg(tag: string, attrs: Record<string, string | number>, ...children: Node[]): SVGElement {
  const e = document.createElementNS(SVG, tag) as SVGElement;
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  e.append(...children);
  return e;
}

export const drawsSeats = true;

export const style = `
.db { flex: 1; min-height: 0; display: flex; flex-direction: column; padding: 4px 10px 10px; gap: 8px; }
.db-paper { flex: 1; min-height: 0; display: grid; place-items: center; container-type: size; }
.db-paper svg { width: min(100cqw, 100cqh); height: min(100cqw, 100cqh); display: block; background: var(--card); border-radius: 14px;
  touch-action: none; user-select: none; -webkit-user-select: none; }
.db-dot { fill: var(--ink); }
.db-free { stroke: #d8d2c0; stroke-width: .035; stroke-dasharray: .06 .09; }
.db-line { stroke-width: .1; stroke-linecap: round; }
.db-last { stroke-width: .16; }
.db-aim { stroke-width: .16; stroke-linecap: round; opacity: .55; }
.db-initial { font-weight: 800; text-anchor: middle; dominant-baseline: central; }
.db-box { animation: db-pop .3s ease-out; transform-box: fill-box; transform-origin: center; }
@keyframes db-pop { from { transform: scale(.3); opacity: 0; } }
.db-scores { flex: none; display: flex; justify-content: center; gap: 8px; flex-wrap: wrap; margin: 0; padding: 0; list-style: none; }
.db-scores li { display: flex; align-items: center; gap: 8px; background: var(--card); color: var(--ink); border-radius: 10px; padding: 4px 12px; font-weight: 700; max-width: 46%; }
.db-scores li span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
.db-scores li b { font-size: 1.3em; }
.db-scores li { border: 3px solid transparent; opacity: .8; } .db-scores li.turn { border-color: var(--gold); opacity: 1; }
.db-scores small { font-weight: 400; color: var(--muted); }
@media (max-height: 500px) and (orientation: landscape) { .screen-player .db-scores { padding: 0 90px; } }
.db-scores i { width: .8em; height: .8em; border-radius: 3px; flex: none; }
.db-say { flex: none; margin: 0; text-align: center; font-weight: 600; min-height: 1.5em; }
.db-s0 { --c: #c23b3b; } .db-s1 { --c: #2563b0; } .db-s2 { --c: #2f8048; } .db-s3 { --c: #8a4fb0; }
.db-line, .db-aim { stroke: var(--c); } .db-fill { fill: var(--c); opacity: .22; } .db-initial { fill: var(--c); } .db-scores i { background: var(--c); }
`;

// The first letter of each name, or two where that would clash.
export function initials(names: string[]): string[] {
  const one = names.map((n) => [...n.trim()][0]?.toUpperCase() ?? '?');
  return names.map((n, i) => {
    if (one.filter((x) => x === one[i]).length === 1) return one[i];
    const two = one[i] + ([...n.trim()][1] ?? '').toLowerCase();
    const same = names.some((m, j) => j !== i && one[j] === one[i] && one[j] + ([...m.trim()][1] ?? '').toLowerCase() === two);
    return same ? `${one[i]}${i + 1}` : two;
  });
}

const line = (e: Edge, cls: string) =>
  svg('line', { x1: e.col, y1: e.row, x2: e.col + (e.dir === 'h' ? 1 : 0), y2: e.row + (e.dir === 'v' ? 1 : 0), class: cls });

// The undrawn line closest to a point, if one is within reach of a fingertip.
export function nearest(s: State, x: number, y: number): Edge | null {
  let best: Edge | null = null;
  let distance = 0.45;
  for (const dir of ['h', 'v'] as const) {
    (dir === 'h' ? s.h : s.v).forEach((cells, row) =>
      cells.forEach((_, col) => {
        const e: Edge = { dir, row, col };
        if (!isFree(s, e)) return;
        const along = dir === 'h' ? x - col : y - row;
        const across = dir === 'h' ? y - row : x - col;
        const d = Math.hypot(across, along - Math.min(0.75, Math.max(0.25, along)));
        if (d < distance) {
          distance = d;
          best = e;
        }
      }),
    );
  }
  return best;
}

export const mount: GameModule['mount'] = (root, table) => {
  const paper = svg('svg', { role: 'img', 'aria-label': 'Dots and boxes board' });
  const drawing = svg('g', {});
  const aim = svg('g', {});
  const dots = svg('g', {});
  paper.append(drawing, aim, dots);
  const scores = el('ul', { class: 'db-scores' });
  const say = el('p', { class: 'db-say' });
  root.append(el('div', { class: 'db' }, scores, el('div', { class: 'db-paper' }, paper), say));

  let view: View | null = null;
  let seen = new Set<string>();
  const state = () => view?.global as unknown as State;
  const mine = () => view?.phase === 'playing' && view.seat === state().turn;

  // Touching the paper shows the line that would be drawn, sliding moves it,
  // lifting the finger draws it. Slide off the lines to change your mind.
  let target: Edge | null = null;
  const point = (e: PointerEvent): Edge | null => {
    if (!mine()) return null;
    const m = (paper as SVGSVGElement).getScreenCTM();
    if (!m) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return nearest(state(), p.x, p.y);
  };
  const show = (e: Edge | null) => {
    target = e;
    aim.replaceChildren(...(e ? [line(e, `db-aim db-s${view?.seat}`)] : []));
  };
  paper.addEventListener('pointerdown', (e) => {
    paper.setPointerCapture(e.pointerId);
    show(point(e));
  });
  paper.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' || e.buttons) show(point(e));
  });
  paper.addEventListener('pointercancel', () => show(null));
  paper.addEventListener('pointerleave', () => show(null));
  paper.addEventListener('pointerup', () => {
    const e = target;
    show(null);
    if (e && mine()) void table.act('draw', { ...e });
  });

  return {
    update(v) {
      const first = view === null;
      view = v;
      const s = state();
      const names = s.scores.map((_, i) => v.seats[i]?.name ?? '?');
      const letters = initials(names);
      const margin = 0.35;
      paper.setAttribute('viewBox', `${-margin} ${-margin} ${s.size + 2 * margin} ${s.size + 2 * margin}`);
      if (!dots.childNodes.length) {
        for (let r = 0; r <= s.size; r++) for (let c = 0; c <= s.size; c++) dots.append(svg('circle', { cx: c, cy: r, r: 0.09, class: 'db-dot' }));
      }
      const parts: Node[] = [];
      const now = new Set<string>();
      s.boxes.forEach((row, r) =>
        row.forEach((seat, c) => {
          if (seat < 0) return;
          const key = `${r},${c}`;
          now.add(key);
          const text = svg('text', { x: c + 0.5, y: r + 0.52, class: 'db-initial', 'font-size': letters[seat].length > 1 ? 0.45 : 0.6 });
          text.textContent = letters[seat];
          const fresh = !first && !seen.has(key);
          parts.push(svg('g', { class: `db-s${seat}${fresh ? ' db-box' : ''}` }, svg('rect', { x: c, y: r, width: 1, height: 1, class: 'db-fill' }), text));
        }),
      );
      seen = now;
      for (const dir of ['h', 'v'] as const) {
        (dir === 'h' ? s.h : s.v).forEach((row, r) =>
          row.forEach((seat, c) => {
            const e = { dir, row: r, col: c };
            const last = s.last?.dir === dir && s.last.row === r && s.last.col === c;
            parts.push(line(e, seat < 0 ? 'db-free' : `db-line db-s${seat}${last ? ' db-last' : ''}`));
          }),
        );
      }
      drawing.replaceChildren(...parts);
      if (!mine()) show(null);
      scores.replaceChildren(...names.map((n, i) => el('li', { class: `db-s${i}${v.phase === 'playing' && s.turn === i ? ' turn' : ''}` }, el('i'), el('span', {}, n), note(v, i), el('b', {}, String(s.scores[i])))));
      if (v.phase !== 'playing') say.textContent = '';
      else if (mine()) say.textContent = s.last && again(s) ? 'You closed a box. Draw again' : 'Your turn: touch between two dots';
      else say.textContent = `${names[s.turn]} is ${v.seats[s.turn]?.connected ? 'drawing' : 'away'}`;
    },
  };
};

function note(v: View, seat: number): HTMLElement | null {
  const text = seat === v.seat ? 'you' : v.seats[seat]?.connected ? '' : 'away';
  return text ? el('small', {}, text) : null;
}

// The last line was drawn by the player whose turn it still is.
function again(s: State): boolean {
  const e = s.last as Edge;
  return (e.dir === 'h' ? s.h : s.v)[e.row][e.col] === s.turn;
}

export const active: GameModule['active'] = (v) => [(v.global as unknown as State).turn];

import { Board } from './board';
import { rng32 } from './rng';

export interface Tile { c: number; n: number; t: number; mys?: boolean; link?: number }
export interface DockEntry { c: number; n: number }
export type Move = number[];

/** Between taps, every docked colony eats until nothing more of its colour is reachable. */
export function settle(b: Board, dock: DockEntry[]): DockEntry[] {
  let p = true;
  while (p) {
    p = false;
    for (const d of dock) if (d.n > 0) {
      const i = b.pick(d.c);
      if (i >= 0) { b.remove(i); d.n--; p = true; }
    }
  }
  return dock.filter(d => d.n > 0);
}

/** Legal taps: a front tile into a free chamber, or a tied pair into two. */
export function legal(cols: Tile[][], dock: DockEntry[], slots: number): Move[] {
  const free = slots - dock.length, mv: Move[] = [];
  cols.forEach((c, k) => {
    const t = c[0];
    if (!t) return;
    if (t.link) {
      const pk = cols.findIndex((cc, j) => j !== k && cc[0] && cc[0].link === t.link);
      if (pk > k && free >= 2) mv.push([k, pk]);
    } else if (free >= 1) mv.push([k]);
  });
  return mv;
}

export function dockIn(cols: Tile[][], dock: DockEntry[], m: Move) {
  for (const k of m) { const t = cols[k].shift()!; dock.push({ c: t.c, n: t.n }); }
}

/**
 * A careful player: tries every legal tap one step ahead and takes the one that
 * leaves the most chambers free and the most front tiles playable (a little
 * noise breaks near-ties, so repeated plays differ).
 */
function carefulPick(b: Board, cols: Tile[][], dock: DockEntry[], slots: number, mv: Move[], r: () => number): Move {
  let best = -Infinity, pick = mv[0];
  for (const m of mv) {
    const b2 = b.clone(), c2 = cols.map(c => c.slice()), d2 = dock.map(d => ({ c: d.c, n: d.n }));
    dockIn(c2, d2, m);
    const d3 = settle(b2, d2);
    if (b2.left === 0) return m;
    let s = (slots - d3.length) * 3 + (b.left - b2.left) * 0.002;
    for (const c of c2) if (c[0] && b2.pick(c[0].c) >= 0) s += 1;
    if (!legal(c2, d3, slots).length) s -= 100;
    s += r() * 1.2;
    if (s > best) { best = s; pick = m; }
  }
  return pick;
}

/**
 * Difficulty: the share of players who jam the nest. smart=false taps any legal
 * tile at random; smart=true prefers tiles whose colour is reachable right now
 * (what a sensible first-time player does); 'careful' looks one tap ahead
 * (an attentive player, used to make sure hard levels really are hard).
 */
export function jamRate(b0: Board, cols0: Tile[][], slots: number, n: number, seed: number, smart: boolean | 'careful' = false): number {
  const r = rng32(seed);
  let jams = 0;
  for (let k = 0; k < n; k++) {
    const b = b0.clone(), cols = cols0.map(c => c.slice());
    let dock: DockEntry[] = [];
    for (;;) {
      dock = settle(b, dock);
      if (b.left === 0) break;
      let mv = legal(cols, dock, slots);
      if (!mv.length) { jams++; break; }
      if (smart === 'careful') { dockIn(cols, dock, carefulPick(b, cols, dock, slots, mv, r)); continue; }
      if (smart) {
        const good = mv.filter(m => m.every(q => b.pick(cols[q][0].c) >= 0));
        if (good.length) mv = good;
      }
      dockIn(cols, dock, mv[(r() * mv.length) | 0]);
    }
  }
  return jams / n;
}

/**
 * Depth-first search over taps, reachable colours first. Proves a level can be
 * won and returns the winning taps (or null if none was found within limit nodes).
 * dock0 lets a bot resume from the middle of a game.
 */
export function solvePath(b0: Board, cols0: Tile[][], slots: number, limit: number, dock0: DockEntry[] = []): Move[] | null {
  const seen = new Set<string>(), path: Move[] = [];
  let nodes = 0;
  const rec = (b: Board, cols: Tile[][], dock: DockEntry[]): boolean => {
    if (b.left === 0) return true;
    if (++nodes > limit) return false;
    const key = cols.map(c => c.length).join() + '|' + dock.map(d => d.c + ':' + d.n).sort().join();
    if (seen.has(key)) return false;
    seen.add(key);
    const mv = legal(cols, dock, slots);
    const sc = (m: Move) => m.reduce((s, k) => { const t = cols[k][0]; return s + (b.pick(t.c) >= 0 ? 0 : 100) + t.t; }, 0);
    mv.sort((a, z) => sc(a) - sc(z));
    for (const m of mv) {
      const b2 = b.clone(), c2 = cols.map(c => c.slice()), d2 = dock.map(d => ({ c: d.c, n: d.n }));
      dockIn(c2, d2, m);
      if (rec(b2, c2, settle(b2, d2))) { path.push(m); return true; }
    }
    return false;
  };
  const b = b0.clone(), d = dock0.map(e => ({ c: e.c, n: e.n }));
  return rec(b, cols0.map(c => c.slice()), settle(b, d)) ? path.reverse() : null;
}

export const solve = (b0: Board, cols0: Tile[][], slots: number, limit: number) => solvePath(b0, cols0, slots, limit) !== null;

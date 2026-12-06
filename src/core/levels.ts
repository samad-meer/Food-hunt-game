import { FOODS } from '../art/foods';
import type { Art } from '../art/raster';
import { Board } from './board';
import { PAL } from './palette';
import { rng32 } from './rng';
import { jamRate, solve, type Tile } from './solver';
import baked from '../data/levels.json';

/** Empty margin (in cells) around the food that the ants walk through. */
export const M = 2;
export type Tag = '' | 'Hard' | 'Super hard';

export interface LevelDef {
  n: number; name: string; tag: Tag;
  target: number;   // wanted share of sensible players (reachable colours first) who jam
  careful: number;  // wanted share of careful players (one tap of look-ahead) who jam
  mys: number;      // chance a tile behind the front is a ? tile
  links: number;    // tied pairs
  slots: number;    // nest chambers
  tiles: number;    // roughly how many tiles to cut the food into
  noise: number;    // how far tiles drift from the outside-in order
  hint: string;
}

const TIPS = [
  'Colours buried in the middle are eaten last. Hold their tiles back if you can.',
  'A colony that can’t reach its colour shows an hourglass and keeps its chamber busy.',
  'Grab takes any tile from any stack — handy for digging out the colour you need.',
  'Recall sends a waiting colony back to its stack and frees the chamber.',
  'Finish without boosters for three stars.',
  'Look two tiles deep. The tile behind the front one decides your next move.',
  'Big tiles keep a chamber busy for longer. Small ones free it quickly.',
];
const HINTS: Record<number, string> = {
  1: 'Tap the front tile of a stack. Its ants eat that colour from the outside in.',
  2: 'The dark outline is always outside. Clearing it first opens the food up.',
  3: 'Dimmed tiles wait behind the front one. Plan which colour you’ll need next.',
  4: 'Only three chambers. A colony that can’t reach its colour blocks one until it can.',
  6: '? tiles stay hidden until they reach the front of their stack.',
  11: 'Roped tiles leave together: both must be at the front, with two chambers free.',
  40: 'A packed bento and only three chambers. Every tap counts.',
  50: 'The final basket. Good luck!',
};

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export const LEVELS: LevelDef[] = FOODS.map((f, i) => {
  const n = i + 1, t = i / 49;
  const sup = n % 10 === 0, hard = !sup && n % 5 === 0, after = n % 5 === 1 && n > 1;
  const tag: Tag = sup ? 'Super hard' : hard ? 'Hard' : '';
  const hint = HINTS[n] ?? (sup ? 'Super hard: count your chambers before every tap. Boosters can rescue a jam.'
    : hard ? 'Hard level: the tile order fights you. Check what each colour needs before tapping.'
      : TIPS[n % TIPS.length]);
  return {
    n, name: f.name, tag, hint,
    target: n <= 4 ? 0 : sup ? clamp(0.75 + 0.2 * t, 0, 0.95)
      : clamp(0.08 + 0.6 * t + (hard ? 0.25 : 0) - (after ? 0.08 : 0), 0.04, 0.9),
    // what makes a level hard for people who think ahead: Super hard beats a
    // careful player most of the time, Hard about a third to half of the time
    careful: n <= 4 ? 0 : sup ? clamp(0.55 + 0.3 * t, 0, 0.85)
      : hard ? 0.3 + 0.25 * t : clamp(0.03 + 0.2 * t - (after ? 0.03 : 0), 0, 0.25),
    mys: n < 6 ? 0 : 0.08 + 0.34 * t,
    links: n < 11 ? 0 : Math.min(5, 1 + Math.floor(5 * t)),
    slots: 3,
    tiles: Math.round((12 + 28 * t) * (sup ? 1.3 : hard ? 1.15 : 1)),
    noise: 1.5 + 8 * t + (hard ? 2 : 0) + (sup ? 4 : 0),
  };
});

/** A fingerprint of a food's pixels, so baked tile orders are dropped if the art changes. */
export function artSig(a: Art): string {
  let h = 2166136261 ^ a.w ^ (a.h << 8);
  for (const v of a.a) h = Math.imul(h ^ (v + 2), 16777619);
  return (h >>> 0).toString(36);
}

export interface Base { art: Art; b: Board; layer: Int16Array; nx: number; ny: number; dist: (i: number) => number }
const BASES: Base[] = [];

/** The food as a board, with blocks sorted nearest-the-nest first and their peel layer. */
export function base(i: number): Base {
  if (BASES[i]) return BASES[i];
  const art = FOODS[i].art(), PW = art.w + 2 * M, PH = art.h + 2 * M, b = new Board(PW, PH);
  art.a.forEach((c, k) => { if (c >= 0) { b.cells[(((k / art.w) | 0) + M) * PW + (k % art.w) + M] = c; b.left++; } });
  b.initOut();
  const nx = PW / 2, ny = PH + 2.4, dist = (k: number) => Math.hypot((k % PW) + 0.5 - nx, ((k / PW) | 0) + 0.5 - ny);
  b.byColor = PAL.map(() => []); b.start = PAL.map(() => 0);
  b.cells.forEach((c, k) => { if (c >= 0) b.byColor[c].push(k); });
  b.byColor.forEach(l => l.sort((p, q) => dist(p) - dist(q)));
  // peel layer: 0 for blocks exposed now, 1 once those are gone, and so on
  const layer = new Int16Array(PW * PH), t = b.clone();
  for (let L = 0; t.left > 0; L++) {
    const ex: number[] = [];
    t.cells.forEach((c, k) => { if (c >= 0 && t.exposed(k)) ex.push(k); });
    for (const k of ex) layer[k] = L;
    for (const k of ex) t.remove(k);
  }
  return (BASES[i] = { art, b, layer, nx, ny, dist });
}

/** Cut each colour into tiles, shuffle them by peel layer plus noise and deal them into 4 stacks. */
export function makeCols(i: number, seed: number, noise: number): Tile[][] {
  const def = LEVELS[i], { b, layer, dist } = base(i), r = rng32(seed), tiles: (Tile & { key: number })[] = [];
  const avg = b.left / def.tiles, r5 = (v: number) => Math.max(5, Math.round(v / 5) * 5);
  const sizes = [...new Set([r5(avg * 0.6), r5(avg), r5(avg * 1.4)])];
  b.byColor.forEach((l0, c) => {
    const l = l0.slice().sort((p, q) => layer[p] - layer[q] || dist(p) - dist(q));
    for (let k = 0; k < l.length;) {
      const rem = l.length - k;
      let s = sizes[(r() * sizes.length) | 0];
      if (s >= rem || rem - s < 5) s = rem;
      let sum = 0;
      for (let q = k; q < k + s; q++) sum += layer[l[q]];
      tiles.push({ c, n: s, t: sum / s, key: 0 });
      k += s;
    }
  });
  for (const t of tiles) t.key = t.t + (r() - 0.5) * 2 * noise;
  tiles.sort((a, z) => a.key - z.key);
  const cols: Tile[][] = [[], [], [], []];
  tiles.forEach((t, k) => {
    const { key: _, ...tile } = t;
    cols[k % 4].push(tile);
    if (k >= 4 && r() < def.mys) tile.mys = true;
  });
  const deep = Math.min(5, 2 + Math.floor(i / 12));
  for (let id = 0, n = 0; id < def.links && n < 120; n++) {
    const a = (r() * 3) | 0, d = 1 + ((r() * deep) | 0), x = cols[a][d], y = cols[a + 1][d];
    if (x && y && !x.link && !y.link && !x.mys && !y.mys) { id++; x.link = y.link = id; }
  }
  return cols;
}

export interface GenResult { cols: Tile[][]; jam: number; careful: number; rand: number; solved: boolean; tries: number }

/**
 * Deal many candidate levels and rank them by how close their jam rates are to
 * the targets: the careful player's (weighted double: it is what an attentive
 * person feels) and the sensible player's. Then take the first candidate that
 * re-measures close and that the solver can actually win.
 */
export function generate(i: number, o: { tries: number; plays: number; limit: number; accept?: (cols: Tile[][]) => boolean }): GenResult {
  const def = LEVELS[i], { b } = base(i), S = def.slots;
  const noiseOf = (tr: number) => def.noise * (0.25 + (tr % 16) * 0.3), seedOf = (tr: number) => i * 1013 + tr * 7919 + 1;
  const score = (sm: number, cf: number) => 2 * Math.abs(cf - def.careful) + Math.abs(sm - def.target);
  const cand: { tr: number; sc: number }[] = [];
  for (let tr = 0; tr < o.tries; tr++) {
    const cols = makeCols(i, seedOf(tr), noiseOf(tr));
    const sm = jamRate(b, cols, S, Math.max(12, o.plays >> 2), tr + 5, true);
    const cf = jamRate(b, cols, S, Math.max(10, o.plays >> 3), tr + 6, 'careful');
    cand.push({ tr, sc: score(sm, cf) });
  }
  cand.sort((p, q) => p.sc - q.sc);
  let best: GenResult | null = null, bestSc = 9, checked = 0;
  for (const c of cand) {
    if (checked >= (o.accept ? 80 : 30) || bestSc < 0.06) break;
    const cols = makeCols(i, seedOf(c.tr), noiseOf(c.tr));
    const jam = jamRate(b, cols, S, o.plays, c.tr + 11, true), careful = jamRate(b, cols, S, o.plays >> 1, c.tr + 12, 'careful');
    const sc = score(jam, careful);
    checked++;
    if (sc >= bestSc || !solve(b, cols, S, o.limit) || (o.accept && !o.accept(cols))) continue;
    best = { cols, jam, careful, rand: jamRate(b, cols, S, o.plays, c.tr + 13), solved: true, tries: c.tr }; bestSc = sc;
  }
  return best ?? { cols: makeCols(i, i * 1013, 0), jam: 0, careful: 0, rand: 0, solved: false, tries: -1 };
}

/** Baked format: { s: art signature, j: sensible-player jam, k: careful-player jam, r: random jam, c: 4 stacks of [colour, count, mystery, link] }. */
export interface Baked { s: string; j: number; k?: number; r: number; c: number[][][] }
const r3 = (v: number) => Math.round(v * 1000) / 1000;
export const pack = (i: number, g: GenResult): Baked => ({
  s: artSig(base(i).art), j: r3(g.jam), k: r3(g.careful), r: r3(g.rand),
  c: g.cols.map(col => col.map(t => [t.c, t.n, t.mys ? 1 : 0, t.link ?? 0])),
});

export interface Level { i: number; def: LevelDef; base: Base; cols: Tile[][]; jam: number; total: number; baked: boolean }
const CACHE: Level[] = [];

export function loadLevel(i: number): Level {
  if (CACHE[i]) return CACHE[i];
  const def = LEVELS[i], bs = base(i), bk = (baked as Baked[])[i];
  let cols: Tile[][], jam: number, ok = false;
  if (bk && bk.s === artSig(bs.art)) {
    cols = bk.c.map(col => col.map(([c, n, m, l]) => { const t: Tile = { c, n, t: 0 }; if (m) t.mys = true; if (l) t.link = l; return t; }));
    jam = bk.j; ok = true;
  } else {
    const g = generate(i, { tries: 24, plays: 24, limit: 2000 });
    cols = g.cols; jam = g.jam;
  }
  return (CACHE[i] = { i, def, base: bs, cols, jam, total: bs.b.left, baked: ok });
}

/** Thumbnail colours of a food, for menus. */
export const artOf = (i: number) => base(i).art;

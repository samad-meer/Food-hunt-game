import type { Board } from './board';
import type { Level } from './levels';
import type { Tile } from './solver';

export const DISP = 0.08;  // seconds between ants leaving one colony
export const SPD = 10;     // ant speed, cells per second
export const STALL = 0.8;  // seconds of total jam before the level fails

export interface Colony { c: number; n: number; total: number; k: number; cool: number; stuck: boolean; uid: number }
export interface Ant {
  uid: number; c: number; tg: number; p: number[][]; s: number; u: number;
  st: 'out' | 'back'; x: number; y: number; a: number; ph: number;
}
export type Boost = 'slot' | 'grab' | 'recall';
export type TapCode = 'ok' | 'over' | 'empty' | 'notFront' | 'busy' | 'tiedWait' | 'tiedSlots' | 'tiedGrab';
export interface Docked { tile: Tile; col: number; row: number; slot: number }

/** Callbacks so a renderer can animate what the rules decide. All optional. */
export interface Hooks {
  docked?(m: Docked[]): void;
  spawn?(a: Ant, slot: number): void;
  pickup?(a: Ant, cell: number, color: number): void;
  home?(a: Ant): void;
  colonyGone?(slot: number): void;
  recalled?(slot: number, col: number): void;
  reveal?(col: number): void;
  slotAdded?(slot: number): void;
  win?(): void;
  fail?(): void;
}

let UID = 1;

export class Session {
  L: Level; b: Board; cols: Tile[][]; dock: (Colony | null)[];
  ants: Ant[] = [];
  bo = { slot: 1, grab: 1, recall: 1 };
  mode: null | 'grab' | 'recall' = null;
  over: null | 'win' | 'fail' = null;
  stall = 0; taps = 0; used = 0; time = 0;
  nx: number; ny: number;
  hooks: Hooks;

  constructor(L: Level, hooks: Hooks = {}) {
    this.L = L; this.hooks = hooks;
    this.b = L.base.b.clone();
    this.cols = L.cols.map(c => c.map(t => ({ ...t })));
    this.dock = Array(L.def.slots).fill(null);
    this.nx = L.base.nx; this.ny = L.base.ny;
    this.reveal(true);
  }

  get progress() { return 1 - this.b.left / this.L.total; }
  get stars() { return this.used === 0 ? 3 : this.used === 1 ? 2 : 1; }
  free() { return this.dock.filter(d => !d).length; }
  partner(k: number, t: Tile) { return this.cols.findIndex((c, j) => j !== k && !!c[0] && c[0].link === t.link); }
  canTap() {
    const f = this.free();
    return this.cols.some((c, k) => { const t = c[0]; if (!t) return false; return t.link ? this.partner(k, t) >= 0 && f >= 2 : f >= 1; });
  }
  /** No ants heading out and no colony that could send one: the board won't change until the next tap. */
  settled() { return !this.ants.some(a => a.st === 'out') && this.dock.every(d => !d || this.b.pick(d.c) < 0); }

  private reveal(quiet = false) {
    this.cols.forEach((c, k) => { if (c[0]?.mys) { c[0].mys = false; if (!quiet) this.hooks.reveal?.(k); } });
  }
  private put(tile: Tile, col: number, row: number): Docked {
    const slot = this.dock.indexOf(null);
    this.dock[slot] = { c: tile.c, n: tile.n, total: tile.n, k: col, cool: 0.15, stuck: false, uid: UID++ };
    return { tile, col, row, slot };
  }
  private after(m: Docked[]) { this.taps++; this.hooks.docked?.(m); this.reveal(); }

  tapTile(k: number, r: number): TapCode {
    if (this.over) return 'over';
    const col = this.cols[k], t = col?.[r];
    if (!t) return 'empty';
    const f = this.free();
    if (this.mode === 'grab') {
      if (t.link) return 'tiedGrab';
      if (f < 1) return 'busy';
      col.splice(r, 1); this.bo.grab--; this.used++; this.mode = null;
      this.after([this.put(t, k, r)]);
      return 'ok';
    }
    if (this.mode === 'recall') this.mode = null;
    if (r > 0) return 'notFront';
    if (t.link) {
      const pk = this.partner(k, t);
      if (pk < 0) return 'tiedWait';
      if (f < 2) return 'tiedSlots';
      col.shift(); const u = this.cols[pk].shift()!;
      this.after([this.put(t, k, 0), this.put(u, pk, 0)]);
      return 'ok';
    }
    if (f < 1) return 'busy';
    col.shift();
    this.after([this.put(t, k, 0)]);
    return 'ok';
  }

  /** Only does something in recall mode: the colony goes back to the front of its stack. */
  tapColony(i: number): boolean {
    const d = this.dock[i];
    if (!d || this.over || this.mode !== 'recall') return false;
    this.dock[i] = null;
    this.cols[d.k].unshift({ c: d.c, n: d.n, t: 0 });
    this.bo.recall--; this.used++; this.mode = null;
    this.hooks.recalled?.(i, d.k);
    return true;
  }

  canBoost(k: Boost): boolean {
    if (this.bo[k] <= 0 || this.over === 'win') return false;
    if (k === 'slot') return this.dock.length < this.L.def.slots + 1;
    if (k === 'grab') return this.free() > 0 && this.cols.some(c => c.some(t => !t.link));
    return this.dock.some(Boolean);
  }
  /** Extra chamber applies at once; grab and recall switch into a picking mode (tap again to cancel). */
  boost(k: Boost): boolean {
    if (k !== 'slot' && this.mode === k) { this.mode = null; return true; }
    if (!this.canBoost(k)) return false;
    if (k === 'slot') {
      this.dock.push(null); this.bo.slot--; this.used++;
      this.hooks.slotAdded?.(this.dock.length - 1);
    } else this.mode = k;
    this.resume();
    return true;
  }
  resume() { if (this.over === 'fail') { this.over = null; this.stall = 0; } }

  // Ants walk from the nest through outside cells only, then the path is straightened where the way is clear.
  private clearLine(a: number[], c: number[]) {
    const b = this.b, dx = c[0] - a[0], dy = c[1] - a[1], n = Math.ceil(Math.hypot(dx, dy) / 0.25);
    for (let k = 1; k < n; k++) { const x = a[0] + (dx * k) / n, y = a[1] + (dy * k) / n; if (!b.out[(y | 0) * b.W + (x | 0)]) return false; }
    return true;
  }
  private route(tg: number): number[][] {
    const b = this.b, W = b.W, N = W * b.H, prev = new Int32Array(N).fill(-1), st = (b.H - 1) * W + (W >> 1), q = [st];
    prev[st] = st;
    let goal = -1;
    for (let h = 0; h < q.length; h++) {
      const j = q[h];
      if (j === tg - 1 || j === tg + 1 || j === tg - W || j === tg + W) { goal = j; break; }
      const x = j % W, y = (j / W) | 0;
      for (const n of [x > 0 ? j - 1 : -1, x < W - 1 ? j + 1 : -1, y > 0 ? j - W : -1, y < b.H - 1 ? j + W : -1])
        if (n >= 0 && prev[n] < 0 && b.out[n]) { prev[n] = j; q.push(n); }
    }
    const cells: number[] = [];
    if (goal >= 0) for (let j = goal; ; j = prev[j]) { cells.push(j); if (j === st) break; }
    const p = cells.reverse().map(j => [(j % W) + 0.5, ((j / W) | 0) + 0.5]), sm = p.length ? [p[0]] : [];
    for (let i = 0; i < p.length - 1;) {
      let j = Math.min(p.length - 1, i + 24);
      while (j > i + 1 && !this.clearLine(p[i], p[j])) j--;
      sm.push(p[j]); i = j;
    }
    return [[this.nx, this.ny], ...sm, [(tg % W) + 0.5, ((tg / W) | 0) + 0.5]];
  }
  private step(a: Ant, dt: number) {
    let d = SPD * dt;
    while (d > 0 && a.s < a.p.length - 1) {
      const A = a.p[a.s], B = a.p[a.s + 1], rem = Math.hypot(B[0] - A[0], B[1] - A[1]) - a.u;
      if (d < rem) { a.u += d; d = 0; } else { d -= rem; a.s++; a.u = 0; }
    }
    const A = a.p[a.s], B = a.p[Math.min(a.s + 1, a.p.length - 1)], L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
    const nx = A[0] + ((B[0] - A[0]) * a.u) / L, ny = A[1] + ((B[1] - A[1]) * a.u) / L, mx = nx - a.x, my = ny - a.y, mv = Math.hypot(mx, my);
    if (mv > 1e-4) { let df = Math.atan2(my, mx) - a.a; df = Math.atan2(Math.sin(df), Math.cos(df)); a.a += df * Math.min(1, dt * 16); }
    a.ph += mv * 5; a.x = nx; a.y = ny;
    return a.s >= a.p.length - 1;
  }

  update(dt: number) {
    if (this.over === 'win') return;
    this.time += dt;
    const b = this.b, busy = new Set<number>();
    for (const a of this.ants) if (a.st === 'out') busy.add(a.c);
    // a colony only counts as stuck when none of its blocks are reachable and none of its ants are still out eating
    this.dock.forEach((d, i) => {
      if (!d) return;
      d.cool -= dt;
      const t = b.pick(d.c);
      d.stuck = t < 0 && !busy.has(d.c);
      if (t >= 0 && d.cool <= 0 && !this.over) {
        b.claim[t] = 1;
        const p = this.route(t);
        const a: Ant = { uid: UID++, c: d.c, tg: t, p, s: 0, u: 0, st: 'out', x: p[0][0], y: p[0][1], a: -Math.PI / 2, ph: Math.random() * 6 };
        this.ants.push(a); this.hooks.spawn?.(a, i);
        d.n--; d.cool = DISP;
        if (d.n <= 0) { this.dock[i] = null; this.hooks.colonyGone?.(i); }
      }
    });
    for (let i = this.ants.length - 1; i >= 0; i--) {
      const a = this.ants[i];
      if (!this.step(a, dt)) continue;
      if (a.st === 'out') {
        b.remove(a.tg); this.hooks.pickup?.(a, a.tg, a.c);
        a.st = 'back'; a.p.reverse(); a.s = 0; a.u = 0;
      } else { this.ants.splice(i, 1); this.hooks.home?.(a); }
    }
    if (b.left === 0) {
      if (!this.ants.length) { this.over = 'win'; this.mode = null; this.hooks.win?.(); }
      return;
    }
    if (this.over) return;
    const jam = !this.mode && !this.ants.some(a => a.st === 'out') && !this.dock.some(d => d && !d.stuck) && !this.canTap();
    this.stall = jam ? this.stall + dt : 0;
    if (this.stall > STALL) { this.over = 'fail'; this.hooks.fail?.(); }
  }
}

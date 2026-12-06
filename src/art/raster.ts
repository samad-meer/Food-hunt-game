import { CI, PAL } from '../core/palette';

/** A food picture: w×h grid of palette indices, -1 for empty. */
export interface Art { w: number; h: number; a: Int8Array }

/**
 * A material: the colours one part of a food takes in light, in shade and at
 * its shiniest point. `round` caps how far in from the edge the surface keeps
 * curving: a big value makes a dome (fruit), a small one a pillow with a flat
 * top (bread, chocolate squares).
 */
export interface Mat { base: string; hi: string; lo: string; spec?: string; round: number; ground?: boolean }
export const mat = (base: string, hi = base, lo = base, spec?: string, round = 99): Mat => ({ base, hi, lo, spec, round });
/** A copy of a material that is shaded as a separate lump (each grape, each fry). */
export const lump = (m: Mat): Mat => ({ ...m });
export const pillow = (m: Mat, round: number): Mat => ({ ...m, round });
/**
 * A surface other parts sit on (a plate, rice, pizza cheese): it curves only
 * at the food's outer edge, and the parts on it cast a small shadow down-right
 * instead of punching dents into it.
 */
export const ground = (m: Mat): Mat => ({ ...m, ground: true });

/**
 * What a painter returns for one cell:
 * - a palette key: a flat colour, no shading
 * - a Mat: the cell belongs to that material's lump and is shaded
 * - [Mat, key | Mat | 'hi' | 'lo' | 'base']: shaded as part of the first lump,
 *   but coloured by the second (a detail that follows the lump's lighting)
 */
export type Out = string | Mat | [Mat, string | Mat] | 0 | false | null | undefined;
/** x, y are design-unit coordinates of the cell centre; gx, gy the real grid cell. */
export type Painter = (x: number, y: number, gx: number, gy: number) => Out;

// Shape tests in design units.
export const ell = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) =>
  ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
/** Ellipse rotated by angle a (radians). */
export const rell = (x: number, y: number, cx: number, cy: number, rx: number, ry: number, a: number) => {
  const c = Math.cos(a), s = Math.sin(a), dx = x - cx, dy = y - cy;
  return ((dx * c + dy * s) / rx) ** 2 + ((-dx * s + dy * c) / ry) ** 2 <= 1;
};
/** Distance from a point to a line segment. */
export const seg = (x: number, y: number, x1: number, y1: number, x2: number, y2: number) => {
  const dx = x2 - x1, dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - x1 - t * dx, y - y1 - t * dy);
};
/** Distance to a quadratic curve from p0 through control c to p1 (sampled). */
export const curve = (x: number, y: number, x0: number, y0: number, cx: number, cy: number, x1: number, y1: number) => {
  let best = 1e9, px = x0, py = y0;
  for (let k = 1; k <= 12; k++) {
    const t = k / 12, u = 1 - t;
    const qx = u * u * x0 + 2 * u * t * cx + t * t * x1, qy = u * u * y0 + 2 * u * t * cy + t * t * y1;
    best = Math.min(best, seg(x, y, px, py, qx, qy)); px = qx; py = qy;
  }
  return best;
};
/** Point in polygon, points as a flat [x0,y0,x1,y1,...] list. */
export const poly = (x: number, y: number, p: number[]) => {
  let c = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i], yi = p[i + 1], xj = p[j], yj = p[j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
export const rect = (x: number, y: number, x0: number, y0: number, x1: number, y1: number) =>
  x >= x0 && x <= x1 && y >= y0 && y <= y1;
export const dist = (x: number, y: number, cx: number, cy: number) => Math.hypot(x - cx, y - cy);
/** Rounded rectangle. */
export const rrect = (x: number, y: number, x0: number, y0: number, x1: number, y1: number, r: number) => {
  const dx = Math.max(x0 + r - x, 0, x - (x1 - r)), dy = Math.max(y0 + r - y, 0, y - (y1 - r));
  return x >= x0 && x <= x1 && y >= y0 && y <= y1 && dx * dx + dy * dy <= r * r;
};

// light from the upper left, a little in front
const LX = -0.45, LY = -0.62, LZ = 0.64, LN = Math.hypot(LX, LY, LZ);
const T_HI = 0.84, T_LO = 0.42, T_SPEC = 0.965;

/**
 * Rasterise a painter at w×h cells (design units scaled by `scale`), shade
 * every material lump as a lit 3D surface, and give the food a dark outline
 * wherever it touches empty space, like hand-made pixel art.
 */
export function paint(w: number, h: number, fn: Painter, scale = 1): Art {
  const N = w * h;
  const flat: (string | null)[] = new Array(N).fill(null);
  const mats: (Mat | null)[] = new Array(N).fill(null);
  const over: (string | Mat | null)[] = new Array(N).fill(null);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const r = fn((x + 0.5) / scale, (y + 0.5) / scale, x, y), i = y * w + x;
    if (!r) continue;
    if (typeof r === 'string') flat[i] = r;
    else if (Array.isArray(r)) { mats[i] = r[0]; over[i] = r[1]; }
    else mats[i] = r;
  }
  const filled = (i: number) => flat[i] !== null || mats[i] !== null;
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && filled(y * w + x);
  // outline: filled cells touching empty space or the edge
  const outline = new Uint8Array(N);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
    if (filled(y * w + x) && (!inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1))) outline[y * w + x] = 1;

  // lumps: 4-connected cells with the same material, not counting the outline
  const comp = new Int32Array(N).fill(-1);
  const comps: number[][] = [];
  for (let i = 0; i < N; i++) {
    if (!mats[i] || outline[i] || comp[i] >= 0) continue;
    const id = comps.length, st = [i], cells: number[] = [];
    comp[i] = id;
    while (st.length) {
      const j = st.pop()!, x = j % w, y = (j / w) | 0;
      cells.push(j);
      for (const n of [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, y > 0 ? j - w : -1, y < h - 1 ? j + w : -1])
        if (n >= 0 && comp[n] < 0 && !outline[n] && mats[n] === mats[i]) { comp[n] = id; st.push(n); }
    }
    comps.push(cells);
  }
  // distance from each lump cell to the lump's edge (two-pass chamfer)
  const D = new Float32Array(N).fill(0);
  for (let i = 0; i < N; i++) if (comp[i] >= 0) D[i] = 1e6;
  const same = (i: number, j: number) => j >= 0 && comp[j] === comp[i];
  const relax = (i: number, x: number, y: number, dx: number, dy: number, c: number) => {
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) { D[i] = Math.min(D[i], c); return; }
    const j = ny * w + nx;
    D[i] = Math.min(D[i], same(i, j) ? D[j] + c : c);
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (comp[i] < 0) continue;
    relax(i, x, y, -1, 0, 1); relax(i, x, y, 0, -1, 1); relax(i, x, y, -1, -1, 1.414); relax(i, x, y, 1, -1, 1.414);
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const i = y * w + x; if (comp[i] < 0) continue;
    relax(i, x, y, 1, 0, 1); relax(i, x, y, 0, 1, 1); relax(i, x, y, 1, 1, 1.414); relax(i, x, y, -1, 1, 1.414);
  }
  // distance to the food's outer edge, ignoring part boundaries (for ground lumps)
  const Dg = new Float32Array(N).fill(0);
  for (let i = 0; i < N; i++) if (filled(i) && !outline[i]) Dg[i] = 1e6;
  const relaxG = (i: number, x: number, y: number, dx: number, dy: number, c: number) => {
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) { Dg[i] = Math.min(Dg[i], c); return; }
    const j = ny * w + nx;
    Dg[i] = Math.min(Dg[i], Dg[j] + c);
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (Dg[i] === 0) continue;
    relaxG(i, x, y, -1, 0, 1); relaxG(i, x, y, 0, -1, 1); relaxG(i, x, y, -1, -1, 1.414); relaxG(i, x, y, 1, -1, 1.414);
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const i = y * w + x; if (Dg[i] === 0) continue;
    relaxG(i, x, y, 1, 0, 1); relaxG(i, x, y, 0, 1, 1); relaxG(i, x, y, 1, 1, 1.414); relaxG(i, x, y, -1, 1, 1.414);
  }
  for (let i = 0; i < N; i++) if (comp[i] >= 0 && mats[i]!.ground) D[i] = Dg[i];
  // height field: a dome over each lump (capped by the material's roundness)
  const Hh = new Float32Array(N), Rc = new Float32Array(comps.length), Rmax = new Float32Array(comps.length);
  comps.forEach((cells, id) => {
    let R = 0;
    for (const i of cells) R = Math.max(R, D[i]);
    Rmax[id] = R;
    Rc[id] = Math.max(1, Math.min(R, mats[cells[0]]!.round));
    for (const i of cells) { const u = Math.min(D[i] / Rc[id], 1); Hh[i] = Math.sqrt(Math.max(0, 1 - (1 - u) * (1 - u))) * Rc[id]; }
  });
  const solid = (j: number) => filled(j) && !outline[j];
  const H = (i: number, j: number) => (j < 0 ? 0 : comp[j] === comp[i] ? Hh[j] : mats[i]!.ground && solid(j) ? Hh[i] : 0);
  // a ground cell just below / right of a part resting on it is in that part's shadow
  const shadowed = (i: number, x: number, y: number) => {
    for (const [dx, dy] of [[-1, -1], [0, -1], [-1, 0]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0) continue;
      const j = ny * w + nx;
      if (solid(j) && comp[j] !== comp[i] && !(mats[j] && mats[j]!.ground)) return true;
    }
    return false;
  };

  const a = new Int8Array(N).fill(-1);
  const key = (k: string) => { const ci = CI[k]; if (ci === undefined) throw new Error(`Unknown colour key ${k}`); return ci; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (!filled(i)) continue;
    if (outline[i]) { a[i] = CI.K; continue; }
    if (flat[i]) { a[i] = key(flat[i]!); continue; }
    const m = mats[i]!, id = comp[i];
    const gxh = (H(i, x < w - 1 ? i + 1 : -1) - H(i, x > 0 ? i - 1 : -1)) / 2;
    const gyh = (H(i, y < h - 1 ? i + w : -1) - H(i, y > 0 ? i - w : -1)) / 2;
    const nl = Math.hypot(gxh, gyh, 1), I = (-gxh * LX - gyh * LY + LZ) / nl / LN;
    // a lump one cell thick has no room for shading: keep it a clean flat colour
    const small = Rmax[id] < 1.5;
    const tone: 'hi' | 'lo' | 'base' | 'spec' = m.ground && shadowed(i, x, y) ? 'lo'
      : small ? 'base' : I > T_SPEC && Hh[i] > Rc[id] * 0.55 && Rc[id] >= 2.5 ? 'spec' : I > T_HI ? 'hi' : I < T_LO ? 'lo' : 'base';
    const o = over[i];
    let k: string;
    if (o === null) k = tone === 'spec' ? (m.spec ?? m.hi) : m[tone];
    else if (typeof o === 'string') k = o === 'hi' || o === 'lo' || o === 'base' ? m[o] : o;
    else k = tone === 'spec' ? (o.spec ?? o.hi) : o[tone];
    a[i] = key(k);
  }
  return { w, h, a };
}

/**
 * Keep a food playable: every colour becomes an ant colony. Colours with fewer
 * than `min` cells are folded into the colour they touch most; then, while more
 * than `max` remain, the merge that changes the picture least (few cells, into
 * a touching colour of similar shade) is made. The outline is never a target
 * unless nothing else touches.
 */
export function limitColours(art: Art, max: number, min = 4): Art {
  const { w, h } = art, a = art.a.slice(), K = CI.K;
  const rgb = PAL.map(p => { const v = parseInt(p.hex.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; });
  const cdist = (p: number, q: number) => Math.hypot(rgb[p][0] - rgb[q][0], rgb[p][1] - rgb[q][1], rgb[p][2] - rgb[q][2]);
  const touching = (c: number) => {
    const t = new Map<number, number>();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (a[y * w + x] !== c) continue;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if ((dx || dy) && nx >= 0 && ny >= 0 && nx < w && ny < h) {
          const v = a[ny * w + nx];
          if (v >= 0 && v !== c) t.set(v, (t.get(v) ?? 0) + 1);
        }
      }
    }
    return t;
  };
  for (;;) {
    const cnt = new Map<number, number>();
    for (const v of a) if (v >= 0) cnt.set(v, (cnt.get(v) ?? 0) + 1);
    let victim = -1, to = K, cost = Infinity;
    for (const [c, n] of cnt) {
      if (c === K) continue;
      const t = touching(c);
      let tc = K, td = Infinity, most = -1, mostC = K;
      for (const [q, k] of t) {
        if (q === K) continue;
        if (k > most) { most = k; mostC = q; }
        const d = cdist(c, q) / Math.sqrt(k);
        if (d < td) { td = d; tc = q; }
      }
      // a part that only touches the outline (a leaf, a stem): fold it into the
      // nearest-looking colour in the picture, never into the outline
      const isolated = tc === K;
      if (isolated) for (const q of cnt.keys()) if (q !== K && q !== c && cdist(c, q) < td) { td = cdist(c, q); tc = q; }
      if (n < min) { const target = most >= 0 ? mostC : tc; if (cost > -1) { victim = c; to = target; cost = -1; } continue; }
      if (cnt.size <= max || cost < 0) continue;
      const cc = n * cdist(c, tc) * (isolated ? 3 : 1);
      if (cc < cost) { cost = cc; victim = c; to = tc; }
    }
    if (victim < 0) break;
    for (let i = 0; i < a.length; i++) if (a[i] === victim) a[i] = to;
  }
  return { w, h, a };
}

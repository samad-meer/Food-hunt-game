import { paint, limitColours, mat, lump, pillow, ground, ell, rell, seg, curve, poly, rect, rrect, dist, type Art, type Mat, type Out, type Painter } from './raster';
import { hash2 } from '../core/rng';

// The 50 foods, in level order: small, few colours and open shapes first;
// big, many colours, buried colours and enclosed holes later.
// Painters work in "design units"; each food is rendered a little larger than
// its design size (more cells = smoother shading). Parts are materials, which
// the raster engine lights from the upper left; the dark outline is automatic.
export interface Food { name: string; art: () => Art }

const abs = Math.abs, sin = Math.sin, cos = Math.cos, PI = Math.PI;

// ---- materials: base, light, shade, shine
const red = mat('R', 'R', 'D', 'W');
const redM = mat('R', 'R', 'D');
const wine = mat('D', 'R', 'J', 'P');
const leaf = mat('G', 'N', 'F');
const leafL = mat('N', 'L', 'G');
const stem = mat('M', 'T', 'C');
const yel = mat('Y', 'E', 'Q', 'W');
const yelM = mat('Y', 'E', 'Q');
const ora = mat('O', 'Y', 'M', 'E');
const oraM = mat('O', 'Y', 'M');
const pink = mat('P', 'W', 'H', 'W');
const pinkM = mat('P', 'W', 'H');
const purp = mat('V', 'U', 'J', 'W');
const blue = mat('B', 'U', 'Z', 'W');
const cream = mat('W', 'W', 'S');
const tan = mat('T', 'A', 'M');
const cara = mat('M', 'T', 'C', 'A');
const caraM = mat('M', 'T', 'C');
const choc = mat('C', 'M', 'K', 'T');
const lime = mat('N', 'L', 'G');
const mint = mat('L', 'W', 'G');
const peach = mat('A', 'W', 'O');
const butter = mat('E', 'W', 'Y');
const sky = mat('U', 'W', 'B');
const grey = mat('S', 'W', 'Z');
const nori = mat('K', 'F', 'K');
const forest = mat('F', 'G', 'K');
const navy = mat('Z', 'B', 'K', 'U');

/** One shaded lump per key: each grape, fry or pepperoni gets its own highlight. */
const pool = (base: Mat) => { const m = new Map<number | string, Mat>(); return (k: number | string) => { let v = m.get(k); if (!v) { v = lump(base); m.set(k, v); } return v; }; };
/** A pointed leaf centred on (cx, cy), half-length len, along angle a, with a midrib. */
const leafy = (x: number, y: number, cx: number, cy: number, len: number, wid: number, a: number, m: Mat): Out => {
  const dx = x - cx, dy = y - cy, c = cos(a), s = sin(a), u = (dx * c + dy * s) / len, v = -dx * s + dy * c;
  if (abs(u) > 1 || abs(v) > wid * (1 - u * u)) return 0;
  return abs(v) < 0.3 && abs(u) < 0.85 ? [m, 'lo'] : m;
};
/** Nearest point of a list, as [index, distance]. */
const nearest = (x: number, y: number, pts: number[][]): [number, number] => {
  let bi = 0, bd = 1e9;
  pts.forEach((p, i) => { const d = dist(x, y, p[0], p[1]); if (d < bd) { bd = d; bi = i; } });
  return [bi, bd];
};
const H = (x: number, y: number) => hash2(Math.floor(x * 1.3), Math.floor(y * 1.3));

/** name, design width and height, painter, and optionally a fixed render scale */
type Def = [string, number, number, Painter, number?];
const DEFS: Def[] = [
  ['Cherries', 16, 17, (() => {
    const b = pool(red);
    return (x: number, y: number) => {
      if (dist(x, y, 5, 12.2) < 3.7) return b(0);
      if (dist(x, y, 11.3, 12.5) < 3.7) return b(1);
      const l = leafy(x, y, 11.6, 3.3, 3.3, 1.5, -0.45, leaf); if (l) return l;
      if (curve(x, y, 5.2, 9, 6.2, 5, 8.7, 2.3) < 0.7 || curve(x, y, 11.2, 9.3, 10.6, 5, 8.7, 2.3) < 0.7) return leafL;
      return 0;
    };
  })()],
  ['Apple', 18, 18, (x, y) => {
    if (seg(x, y, 9, 5, 9.9, 1.2) < 0.7) return stem;
    const l = leafy(x, y, 12.8, 3.2, 3, 1.4, -0.5, leaf); if (l) return l;
    if (ell(x, y, 9, 4.2, 1.9, 1.4)) return 0;
    if (dist(x, y, 6.7, 10.2) < 6.2 || dist(x, y, 11.3, 10.2) < 6.2 || ell(x, y, 9, 12.4, 7.4, 5.4)) return red;
    return 0;
  }],
  ['Strawberry', 18, 20, (() => {
    const body = mat('R', 'R', 'D', 'P');
    return (x: number, y: number) => {
      if (seg(x, y, 9, 4.6, 9.6, 1) < 0.7) return leafL;
      for (const a of [PI + 0.35, PI - 0.5, -PI / 2 + 0.05, -0.5, 0.35]) {
        const l = leafy(x, y, 9 + cos(a) * 2.6, 5.4 + sin(a) * 1.2, 2.6, 1.1, a, leaf); if (l) return l;
      }
      const v = (y - 4.6) / 15.8;
      if (v < 0 || v > 1) return 0;
      const hw = 8.4 * Math.pow(1 - v, 0.6) * Math.min(1, (v + 0.15) / 0.32), dx = x - 9;
      if (abs(dx) > hw) return 0;
      const row = Math.round((y - 7.2) / 2.2), off = row % 2 ? 1.15 : 0, cx = Math.round((dx - off) / 2.3) * 2.3 + off;
      if (dist(dx, y, cx, 7.2 + row * 2.2) < 0.5 && abs(dx) < hw - 1) return [body, 'E'];
      return body;
    };
  })()],
  ['Lemon', 26, 20, (() => {
    // drawn like the classic lemon icon: one bright oval, tilted, with a pointed
    // nipple at the blossom end, leaves at the stem end and a dimpled peel
    const peel = pillow(mat('Y', 'E', 'Q', 'W'), 3.5), lf = pillow(mat('G', 'G', 'F'), 1.6);
    const A = -0.42, ca = cos(A), sa = sin(A), CX = 12.2, CY = 11, L = 9.6, W = 6.6;
    const pores = [[8, 9], [11, 13.5], [14.5, 9.5], [16.5, 13], [10, 16], [6.5, 13.5], [13, 6.8], [18.5, 9.6]];
    return (x: number, y: number) => {
      const l = leafy(x, y, 19.6, 4.2, 3.6, 1.9, -1.05, lf) || leafy(x, y, 22.4, 7, 2.6, 1.5, -0.25, lf); if (l) return l;
      const u = (x - CX) * ca + (y - CY) * sa, v = -(x - CX) * sa + (y - CY) * ca, e = 1 - (u / L) ** 2;
      let inside = e > 0 && abs(v) <= W * Math.sqrt(e);
      if (!inside) {
        // the nipple (longer, blossom end) and the stem nub
        const ext = u < 0 ? 2.4 : 1.3, t = (abs(u) - L * 0.8) / (L * 0.2 + ext);
        inside = t > 0 && t < 1 && abs(v) < (u < 0 ? 1.55 : 1.4) * Math.sqrt(1 - t * t);
      }
      if (!inside) return 0;
      for (const [px, py] of pores) if (dist(x, y, px, py) < 0.45) return [peel, 'E'];
      return peel;
    };
  })(), 1.25],
  ['Fried egg', 20, 18, (() => {
    const white = ground(pillow(cream, 2.2)), yolk = mat('Y', 'E', 'O', 'W');
    return (x: number, y: number) => {
      if (dist(x, y, 10.2, 8.4) < 3.9) return yolk;
      if (ell(x, y, 9, 9, 8.4, 6.6) || ell(x, y, 13.5, 6.5, 5.6, 5) || ell(x, y, 6, 12, 5.5, 4.6)) return white;
      return 0;
    };
  })()],
  ['Kiwi', 20, 20, (() => {
    const skin = pillow(caraM, 1.2), flesh = pillow(mat('G', 'N', 'F'), 3), core = mat('E', 'W', 'Y');
    return (x: number, y: number) => {
      const r = dist(x, y, 10, 10), a = Math.atan2(y - 10, x - 10);
      if (r > 9.4) return 0;
      if (r > 8.3) return skin;
      if (r < 2.5) return core;
      const k = Math.round((a / (2 * PI)) * 14), sa = (k / 14) * 2 * PI;
      if (dist(x, y, 10 + cos(sa) * 4.2, 10 + sin(sa) * 4.2) < 0.75) return 'K';
      if (r > 5.3 && abs(sin(a * 14 + 0.5)) < 0.16) return [flesh, 'L'];
      return flesh;
    };
  })()],
  ['Grapefruit', 20, 20, (() => {
    const rind = pillow(oraM, 1.3), w = pool(pillow(mat('P', 'W', 'H'), 2.2));
    return (x: number, y: number) => {
      const r = dist(x, y, 10, 10), a = Math.atan2(y - 10, x - 10);
      if (r > 9.4) return 0;
      if (r > 8.3) return rind;
      if (r > 7.4 || r < 1.2) return 'W';
      const seg8 = ((a + PI) / (2 * PI)) * 8, f = seg8 - Math.floor(seg8);
      if (f < 0.1 || f > 0.9) return 'W';
      const m = w(Math.floor(seg8));
      return H(x, y) % 11 === 0 ? [m, 'hi'] : m;
    };
  })()],
  ['Mushroom', 20, 20, (() => {
    const cap = mat('R', 'R', 'D', 'P'), gill = pillow(tan, 1), st = pillow(cream, 3);
    const spots = [[6, 6, 1.7], [12.4, 4.4, 1.9], [15.6, 8.6, 1.4], [9.6, 9.4, 1.3], [3.8, 9.8, 1.1], [9.2, 3, 1]];
    return (x: number, y: number) => {
      if (y < 11.4 && ell(x, y, 10, 11.4, 9.4, 9)) {
        for (const [cx, cy, r] of spots) if (dist(x, y, cx, cy) < r) return [cap, cream];
        return cap;
      }
      if (y >= 11.4 && y < 12.6 && abs(x - 10) < 8.4) return gill;
      if (y >= 12.6 && ell(x, y, 10, 15.6, 4.3, 4.5)) return st;
      return 0;
    };
  })()],
  ['Carrot', 18, 22, (() => {
    const body = mat('O', 'Y', 'M');
    return (x: number, y: number) => {
      if (y < 7) {
        const a = leafy(x, y, 6, 3.6, 3.3, 1.5, -1.0, leaf) || leafy(x, y, 12, 3.6, 3.3, 1.5, -2.1, leaf) || leafy(x, y, 9, 3, 3.2, 1.6, -PI / 2, leafL);
        if (a) return a;
        if (y > 5.6 && abs(x - 9) < 2) return leaf;
        return 0;
      }
      const hw = 6 * Math.pow(Math.max(0, 1 - (y - 6.6) / 15.4), 0.8);
      if (abs(x - 9) > hw) return 0;
      const ry = (y - 8.5) % 3;
      if (ry > 0 && ry < 0.55 && ((Math.floor((y - 8.5) / 3) % 2 ? x < 9 : x > 9)) && abs(x - 9) < hw - 1) return [body, 'lo'];
      return body;
    };
  })()],
  ['Cookie', 22, 22, (() => {
    const dough = ground(pillow(mat('T', 'A', 'M'), 4)), chip = pool(choc);
    const chips = [[7, 7], [13.5, 6], [16, 11.5], [9.5, 12], [5.5, 14.5], [12.5, 16.5], [16.5, 16], [11, 3.6], [4, 9.5]];
    return (x: number, y: number) => {
      const a = Math.atan2(y - 11, x - 11), r = dist(x, y, 11, 11);
      if (r > 10 + 0.45 * sin(a * 9) + 0.25 * sin(a * 4)) return 0;
      const [k, d] = nearest(x, y, chips);
      if (d < 1.35 && r < 9) return chip(k);
      if (H(x, y) % 17 === 0) return [dough, 'lo'];
      return dough;
    };
  })()],
  ['Pear', 18, 22, (() => {
    const body = mat('N', 'E', 'G', 'W');
    return (x: number, y: number) => {
      if (seg(x, y, 9, 4.8, 8.2, 1) < 0.7) return stem;
      const l = leafy(x, y, 12, 3, 2.8, 1.3, -0.4, leaf); if (l) return l;
      if (ell(x, y, 9, 15.4, 6.6, 5.9) || ell(x, y, 9, 9.4, 4.1, 4.9)) return H(x, y) % 23 === 0 ? [body, 'lo'] : body;
      return 0;
    };
  })()],
  ['Popsicle', 16, 26, (() => {
    const top = pillow(pinkM, 3), bot = pillow(mat('V', 'P', 'J'), 3), stick = pillow(tan, 1.2);
    return (x: number, y: number) => {
      if (y > 18.4) return rect(x, y, 6.3, 18.4, 9.7, 25.6) ? stick : 0;
      if (dist(x, y, 13.8, 3.4) < 2.7) return 0;
      if (!(rect(x, y, 1.5, 4.2, 14.5, 18.4) || ell(x, y, 8, 4.4, 6.5, 3.6))) return 0;
      if (y > 18 - 1.2 * (1 + sin(x * 1.7)) && y > 16.5) return bot;
      return y < 11.3 ? top : bot;
    };
  })()],
  ['Grapes', 20, 24, (() => {
    const g = pool(purp);
    const G = [[6, 8], [10, 7.6], [14, 8], [4.4, 11.6], [8.2, 11.4], [12, 11.3], [15.7, 11.6], [6.3, 15], [10.1, 14.9], [13.9, 15], [8.3, 18.4], [12, 18.3], [10.2, 21.4]];
    return (x: number, y: number) => {
      if (seg(x, y, 10, 5, 11, 1) < 0.75) return stem;
      const l = leafy(x, y, 14.6, 3.4, 3.2, 1.5, -0.3, leaf); if (l) return l;
      const [k, d] = nearest(x, y, G);
      return d < 2.35 ? g(k) : 0;
    };
  })()],
  ['Lollipop', 18, 26, (() => {
    const disc = mat('W', 'W', 'S', 'W', 4), stripes = [red, cream, pink], st = pillow(cream, 1.2);
    return (x: number, y: number) => {
      if (rect(x, y, 8, 16, 10, 25.5)) return st;
      const r = dist(x, y, 9, 8.5);
      if (r > 8.2) return 0;
      const k = ((((Math.atan2(y - 8.5, x - 9) + r * 0.62) / (PI * 2)) * 3) % 1 + 1) % 1;
      return [disc, stripes[k < 0.34 ? 0 : k < 0.67 ? 1 : 2]];
    };
  })()],
  ['Taco', 24, 16, (() => {
    const shell = mat('Y', 'E', 'O', 'W'), lettuce = pool(lime), meat = pillow(caraM, 1.2), tom = pool(redM), cheese = pool(butter);
    const spots = [[6.6, 9], [11, 11.6], [16.4, 8.6], [18.4, 12], [8.6, 13.4], [13.8, 14.2], [4.4, 11], [13.4, 8.2]];
    const toms = [[6.4, 3.8], [12.2, 3.2], [17.8, 3.8]], chs = [[9.4, 4.4], [15.2, 4.3]];
    return (x: number, y: number) => {
      const r = dist(x, y, 12, 5.2);
      if (y >= 5.6) {
        if (r > 10.6) return 0;
        for (const [sx, sy] of spots) if (rell(x, y, sx, sy, 0.95, 0.6, 0.3)) return [shell, 'O'];
        return y < 6.8 ? [shell, 'E'] : shell;
      }
      const dx = abs(x - 12);
      if (dx > 10.4) return 0;
      for (let k = 0; k < toms.length; k++) if (dist(x, y, toms[k][0], toms[k][1]) < 1.6) return tom(k);
      for (let k = 0; k < chs.length; k++) if (rell(x, y, chs[k][0], chs[k][1], 1.7, 0.7, 0.3)) return cheese(k);
      if (y > 4.4) return meat;
      if (y > 2 - 1.6 * sin(x * 1.25) && dx < 9.8) return lettuce(Math.floor(x / 4.5));
      return 0;
    };
  })()],
  ['Sushi roll', 20, 20, (() => {
    const wrap = pillow(nori, 1.5), rice = ground(pillow(cream, 2.5)), salmon = mat('A', 'W', 'O'), cuc = mat('N', 'L', 'G'), egg = yelM;
    const grains = [[5, 6.4], [8.2, 3.8], [13, 4.4], [15.6, 8.6], [15, 13.4], [11.4, 15.8], [6.4, 14.8], [3.8, 10.6]];
    return (x: number, y: number) => {
      const r = dist(x, y, 10, 10);
      if (r > 9.5) return 0;
      if (r > 8) return wrap;
      if (r > 5.2) {
        for (const [gx, gy] of grains) if (rell(x, y, gx, gy, 0.6, 0.35, Math.atan2(gy - 10, gx - 10) + 1.6)) return [rice, 'S'];
        return rice;
      }
      if (ell(x, y, 8, 8.6, 2.6, 2.4)) return salmon;
      if (ell(x, y, 12.4, 9, 2, 2.4)) return cuc;
      return egg;
    };
  })()],
  ['Cupcake', 20, 24, (() => {
    const tier = pool(pinkM), wrapA = pillow(blue, 2), wrapB = pillow(sky, 2), cherry = red;
    const spr = ['Y', 'B', 'W', 'N'];
    return (x: number, y: number) => {
      if (seg(x, y, 10.6, 1.4, 12, 0.2) < 0.5) return stem;
      if (dist(x, y, 10, 3) < 2.1) return cherry;
      if (y > 14.4) {
        const hw = 8.2 - (y - 14.4) * 0.36;
        if (abs(x - 10) > hw) return 0;
        const p = Math.floor((x - 10) / 1.7 + 20) % 2;
        return [p ? wrapA : wrapB, p ? blue : sky];
      }
      const t = ell(x, y, 10, 12.8, 9.4, 2.7) ? 0 : ell(x, y, 10, 9.5, 7.4, 2.7) ? 1 : ell(x, y, 10, 6.3, 5, 2.4) && y > 4.5 ? 2 : -1;
      if (t < 0) return 0;
      const h = H(x, y) % 13;
      if (h < 4 && h === Math.floor(x + y) % 4) return [tier(t), spr[h]];
      return tier(t);
    };
  })()],
  ['Pizza slice', 22, 24, (() => {
    const crust = pillow(tan, 2), cheese = ground(pillow(mat('Y', 'E', 'O'), 3)), pep = pool(wine), basil = pool(leaf);
    const P = [[8, 7.8], [14.2, 9], [10.6, 13.4], [9.7, 18.6]];
    return (x: number, y: number) => {
      const hw = 10.4 * (1 - (y - 0.5) / 23);
      if (abs(x - 11) > hw || y < 0.5) return 0;
      if (y < 3.8) return crust;
      const [k, d] = nearest(x, y, P);
      if (d < 2.2) return pep(k);
      if (rell(x, y, 13.6, 15.4, 1.7, 0.8, 0.6)) return basil(0);
      if (rell(x, y, 6.4, 11.6, 1.5, 0.7, -0.5)) return basil(1);
      return H(x, y) % 15 === 0 ? [cheese, 'E'] : cheese;
    };
  })()],
  ['Avocado', 20, 24, (() => {
    const skin = pillow(forest, 1.2), outer = pillow(lime, 2), inner = ground(pillow(butter, 2)), pit = cara;
    return (x: number, y: number) => {
      if (!(ell(x, y, 10, 15, 8.6, 8.2) || ell(x, y, 10, 7.5, 5.6, 6.4))) return 0;
      if (!(ell(x, y, 10, 15, 7.3, 6.9) || ell(x, y, 10, 7.8, 4.4, 5.2))) return skin;
      const p = dist(x, y, 10, 14.6);
      if (p < 3.7) return pit;
      return p < 5.4 ? inner : outer;
    };
  })()],
  ['Watermelon', 27, 14, (() => {
    const rind = pillow(forest, 1.3), band = pillow(mint, 1), flesh = ground(pillow(mat('R', 'P', 'D'), 3));
    return (x: number, y: number) => {
      const r = dist(x, y, 13.5, 0.6), a = Math.atan2(y - 0.6, x - 13.5);
      if (r > 13.3) return 0;
      if (r > 12) return abs(sin(a * 18)) < 0.35 ? [rind, 'G'] : rind;
      if (r > 10.7) return band;
      for (const [sr, sa] of [[7.5, 0.5], [7.5, 1.1], [7.5, 1.7], [7.5, 2.4], [4.6, 0.85], [4.6, 1.55], [4.6, 2.3], [9.4, 0.3], [9.4, 2.85]]) {
        if (dist(x, y, 13.5 + cos(sa) * sr, 0.6 + sin(sa) * sr) < 0.7) return 'K';
      }
      return flesh;
    };
  })()],
  ['Pineapple', 18, 28, (() => {
    const body = mat('O', 'Y', 'M', 'E'), crown = pool(leaf);
    return (x: number, y: number) => {
      if (ell(x, y, 9, 18.5, 7.6, 9.2)) {
        const u = (x + y) / 2.5, v = (x - y) / 2.5, du = abs(u - Math.round(u)), dv = abs(v - Math.round(v));
        if (du < 0.14 || dv < 0.14) return [body, 'M'];
        if (du > 0.38 && dv > 0.38) return [body, 'E'];
        return body;
      }
      if (y > 11) return 0;
      const fr: [number, number, number, number][] = [[9, 5, 4.4, -PI / 2], [6.6, 6.6, 4, -2.1], [11.4, 6.6, 4, -1.05], [4.6, 8.6, 3, -2.6], [13.4, 8.6, 3, -0.55]];
      for (let k = 0; k < fr.length; k++) { const [cx, cy, l, a] = fr[k]; const o = leafy(x, y, cx, cy, l, 1.25, a, crown(k)); if (o) return o; }
      return 0;
    };
  })()],
  ['Hot dog', 26, 14, (() => {
    const back = pillow(mat('T', 'A', 'M'), 3), front = pillow(mat('T', 'A', 'M'), 3), sausage = mat('D', 'R', 'C', 'A');
    return (x: number, y: number) => {
      if (ell(x, y, 13, 6.8, 12.8, 2.4)) {
        if (abs(y - 6.5 - 1.1 * sin((x - 1) * 0.9)) < 0.55 && abs(x - 13) < 10) return [sausage, 'Y'];
        return sausage;
      }
      if (ell(x, y, 13, 5.2, 11.2, 4.8) && y < 5.4) return back;
      if (ell(x, y, 13, 8, 11.6, 5.6) && y > 8.2) return front;
      return 0;
    };
  })()],
  ['Corn', 16, 26, (() => {
    const cob = mat('Y', 'E', 'O', 'W'), husk = pool(leafL);
    return (x: number, y: number) => {
      if (y > 11) {
        const a = leafy(x, y, 4.6, 18.6, 7.4, 2.5, PI / 2 - 0.36, husk(0)) || leafy(x, y, 11.4, 18.6, 7.4, 2.5, PI / 2 + 0.36, husk(1));
        if (a) return a;
      }
      if (!ell(x, y, 8, 11, 5.6, 10.6)) return 0;
      const ky = (y + 0.3) % 1.45, kx = (x + (Math.floor((y + 0.3) / 1.45) % 2) * 0.8) % 1.6;
      return ky < 0.32 || kx < 0.3 ? [cob, 'O'] : cob;
    };
  })()],
  ['Onigiri', 22, 20, (() => {
    const rice = ground(pillow(cream, 4)), wrap = pillow(nori, 1.5), plum = red;
    return (x: number, y: number) => {
      const tri = [11, 4.5, 17.8, 15.5, 4.2, 15.5];
      const inside = poly(x, y, tri) || seg(x, y, 11, 4.5, 17.8, 15.5) < 2.6 || seg(x, y, 17.8, 15.5, 4.2, 15.5) < 2.6 || seg(x, y, 4.2, 15.5, 11, 4.5) < 2.6;
      if (!inside) return 0;
      if (rect(x, y, 7.4, 12.4, 14.6, 19.5)) return abs(x - 9.8) < 0.3 || abs(x - 12.2) < 0.3 ? [wrap, 'hi'] : wrap;
      if (dist(x, y, 11, 9.4) < 1.8) return plum;
      return H(x, y) % 7 === 0 ? [rice, 'S'] : rice;
    };
  })()],
  ['Donut', 24, 24, (() => {
    const dough = mat('T', 'A', 'M'), icing = mat('P', 'W', 'H', 'W'), spr = ['Y', 'B', 'W', 'N', 'U'];
    return (x: number, y: number) => {
      const dx = x - 12, dy = y - 12, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      if (r > 11.4 || r < 3.4) return 0;
      if (r > 4.6 && r < 9 + 0.9 * sin(a * 7) + 0.3 * sin(a * 3)) {
        const h = hash2(Math.floor(x * 1.1), Math.floor(y * 1.1)) % 9;
        return h < 5 && (Math.floor(x * 1.1) + Math.floor(y * 1.1)) % 3 === 0 ? [icing, spr[h]] : icing;
      }
      return dough;
    };
  })()],
  ['Macaron', 32, 23, (() => {
    // Drawn cell by cell (render scale 1), seen from the side and a little from
    // above: a tall glossy dome, both shells' ruffled "feet" sticking out past a
    // band of buttercream, and a shallower bottom shell curving into shade.
    // Colours are placed by hand: the palette has one pink and one rose, so the
    // engine's own shading would paint the lit side cream-white.
    const CX = 16, N = 2.4;
    const sup = (x: number, y: number, cy: number, rx: number, ry: number) => (abs(x - CX) / rx) ** N + (abs(y - cy) / ry) ** N;
    return (x: number, y: number, gx: number, gy: number) => {
      const dx = x - CX, ad = abs(dx);
      if (gy < 10) {                                                                // top shell
        const v = sup(x, y, 10, 13.8, 9.7);
        if (v > 1) return 0;
        if (dx < -1.5 && gy >= 2 && gy <= 6 && v > 0.42 && v < 0.62) return 'W';    // the shine follows the dome
        if (gy === 2 && (gx === 16 || gx === 17)) return 'W';
        return dx > 0 && sup(x + 3.4, y + 2.2, 10, 13.8, 9.7) > 0.93 ? 'H' : 'P';   // the side away from the light
      }
      if (gy < 12) return ad > 15.2 ? 0 : gy === 11 || gx % 2 ? 'H' : 'P';          // its foot: a ruffle, then its shadow
      if (gy < 15) return ad > 13.2 ? 0 : gy === 12 ? 'E' : 'W';                     // buttercream, shaded under the shell
      if (gy < 17) return ad > 15.2 ? 0 : (gx + gy) % 2 ? 'H' : 'P';                 // the bottom shell's foot, in the light
      if (sup(x, y, 16.5, 13.8, 6.6) > 1) return 0;                                 // bottom shell
      return sup(x + 2.2, y + 1.7, 16.5, 13.8, 6.6) > 0.8 ? 'H' : 'P';
    };
  })(), 1],
  ['Burger', 26, 18, (() => {
    const bun = mat('O', 'Y', 'M', 'E'), lettuce = lime, cheese = yelM, patty = pillow(mat('C', 'M', 'K'), 1.6), bot = pillow(oraM, 1.8);
    const seeds = [[7, 3.2], [11, 2], [15, 2.4], [19, 3.4], [9, 5.4], [13.2, 4.8], [17.2, 5.6], [5, 5.8], [21, 6]];
    return (x: number, y: number) => {
      const dx = abs(x - 13);
      if (y < 8) {
        if (!ell(x, y, 13, 8.2, 12.7, 7.9)) return 0;
        for (const [sx, sy] of seeds) if (rell(x, y, sx, sy, 0.75, 0.45, 0.4)) return [bun, 'W'];
        return bun;
      }
      if (y < 9.8) return dx < 12.9 - (y > 9 ? 0.4 : 0) + 0.6 * sin(x * 1.6) ? lettuce : 0;
      if (y < 11) { if (dx > 12.3) return 0; return cheese; }
      if (y < 11.9 && dx < 11) return (Math.floor(x) % 6 === 2 || Math.floor(x) % 6 === 3) ? cheese : patty;
      if (y < 14.2) return dx <= 12.2 ? (H(x, y) % 9 === 0 ? [patty, 'M'] : patty) : 0;
      return dx <= (y > 16.9 ? 11.3 : 12.3) ? bot : 0;
    };
  })()],
  ['Banana', 26, 18, (x, y) => {
    const u = (x - 13) / 12.4;
    if (abs(u) > 1) return 0;
    const yc = 4 + 8 * (1 - u * u), th = 3.4 * (1 - u ** 4) + 0.6;
    if (abs(y - yc) > th) return u < -0.9 && y < yc && y > yc - th - 2.2 && abs(x - 1.6) < 1 ? caraM : 0;
    if (abs(u) > 0.9) return caraM;
    if (abs(y - (yc + th * 0.2)) < 0.35 && abs(u) < 0.75) return [yel, 'lo'];
    if (H(x, y) % 31 === 0) return [yel, 'M'];
    return yel;
  }],
  ['Cake slice', 28, 22, (() => {
    // a wedge seen from above, tip to the lower left: pink-frosted top with a
    // strawberry on cream, the flat cut face in plain bands (sponge, cream with
    // strawberry, sponge), and the rounded outer side showing on the right
    const top = pillow(mat('P', 'W', 'H'), 1.7), side = pillow(mat('H', 'P', 'D'), 1.6);
    const berry = mat('R', 'R', 'D', 'W'), dollop = mat('W', 'W', 'P');
    const Ax = 2, Ay = 13.5, Bx = 15, By = 3, Cx = 22, Cy = 11, h = 7.5, sx = 17.5, sy = 4.2, r = 3.3;
    const TOP = [Ax, Ay];   // tip, then the outer edge from B round to C
    for (let k = 0; k <= 12; k++) { const t = k / 12, u = 1 - t; TOP.push(u * u * Bx + 2 * u * t * 29 + t * t * Cx, u * u * By + 2 * u * t * 4 + t * t * Cy); }
    return (x: number, y: number, gx: number, gy: number) => {
      const dy = y - sy;
      if (seg(x, y, sx, sy - r, sx + 0.6, sy - r - 1.5) < 0.5) return 'G';
      if (leafy(x, y, sx - r * 0.55, sy - r * 0.8, r * 0.65, 0.85, 0.55, leaf) || leafy(x, y, sx + r * 0.55, sy - r * 0.8, r * 0.65, 0.85, -0.55, leaf)
        || ell(x, y, sx, sy - r * 0.95, r * 0.5, r * 0.32)) return 'G';
      if (ell(x, y, sx, sy, r * (dy > 0 ? 1 - 0.5 * (dy / (r * 1.05)) ** 1.6 : 1), r * 1.05))
        return (gx + 2 * gy) % 5 === 0 && dy > -r * 0.55 ? [berry, 'E'] : berry;
      if (ell(x, y, sx, 7.6, 3.5, 1.3) || ell(x, y, sx, 6.8, 2.3, 1)) return dollop;
      if (poly(x, y, TOP)) return top;
      if (x >= Ax && x <= Cx) {
        const u = (x - Ax) / (Cx - Ax), v = (y - Ay - (Cy - Ay) * u) / h;
        if (v >= 0 && v <= 1) {
          if (v < 0.13) return 'P';
          if (v >= 0.42 && v < 0.62) {
            for (const k of [0.15, 0.45, 0.75]) if (dist(x, y, Ax + k * (Cx - Ax), Ay + (Cy - Ay) * k + 0.52 * h) < 1.15) return 'R';
            return 'W';
          }
          return H(x, y) % 13 === 0 ? 'E' : 'Y';
        }
      }
      // the outer side: the top's outline swept straight down
      for (let t = 0.25; t <= h; t += 0.25) if (poly(x, y - t, TOP)) return side;
      return 0;
    };
  })(), 1.25],
  ['Milkshake', 20, 30, (() => {
    const shake = pillow(pinkM, 3), glass = pillow(sky, 1), puff = pool(cream), cherry = red, straw = pillow(cream, 1), base = pillow(sky, 1.5);
    return (x: number, y: number) => {
      if (seg(x, y, 13, 9, 17, 0.6) < 0.9) return [straw, Math.floor(y / 1.6) % 2 ? 'R' : 'W'];
      if (dist(x, y, 8, 4.4) < 2.2) return cherry;
      if (ell(x, y, 10, 9.6, 7.4, 3)) return puff(0);
      if (ell(x, y, 10, 7.2, 5, 2.4)) return puff(1);
      if (ell(x, y, 10, 5.6, 2.8, 1.6) && y > 4.6) return puff(2);
      if (y >= 10 && y <= 27) {
        const hw = 7.6 - (y - 10) * 0.2;
        if (abs(x - 10) > hw) return 0;
        if (abs(x - 10) > hw - 1.1) return glass;
        if (abs(x - 10 + hw - 2.4) < 0.5 && y > 12 && y < 24) return [shake, 'W'];
        return shake;
      }
      return rect(x, y, 6, 27, 14, 29.5) ? base : 0;
    };
  })()],
  ['Ice cream', 18, 26, (() => {
    const s1 = mat('P', 'W', 'H', 'W'), s2 = mat('L', 'W', 'G', 'W'), cone = pillow(tan, 2), cherry = red;
    return (x: number, y: number) => {
      const dx = abs(x - 9), hw = 7.3 * (1 - (y - 16.4) / 9.8);
      if (dist(x, y, 9, 3) < 2.6) return cherry;
      if (ell(x, y, 9, 8.4, 6.1, 4.6)) return s1;
      if (ell(x, y, 9, 13.1, 8.4, 4.4) || ((y > 16.4 && y < 18.6) && [3, 8.3, 13.6].some(c => abs(x - c) < 1.1) && dx <= hw)) return s2;
      if (y > 16.4 && dx <= hw) {
        const u = (x + y) / 2.3, v = (x - y) / 2.3;
        return abs(u - Math.round(u)) < 0.16 || abs(v - Math.round(v)) < 0.16 ? [cone, 'M'] : cone;
      }
      return 0;
    };
  })()],
  ['Croissant', 28, 18, (() => {
    // A horn of pastry bent into a crescent and wrapped in rolls, in polar
    // coordinates about (14, 22): th 0 is straight up, u runs across the horn
    // (-1 inner edge, +1 outer edge), a along one roll (-1..1). The rolls are
    // lit here as soft rings; the engine's dome shading made them look faceted.
    const END = 1.18, B = [0, 0.22, 0.5, 0.8, END], LN = Math.hypot(0.45, 0.62, 0.64);
    const polar = (x: number, y: number) => {
      const dx = x - 14, dy = 22 - y, r = Math.hypot(dx, dy), th = Math.atan2(dx, dy), at = abs(th);
      const Rs = 15 - 1.2 * th * th, hw = 6 * Math.max(0, 1 - (at / END) ** 2) ** 1.2 + 0.9;
      return { r, th, at, hw, u: (r - Rs) / (hw * (r < Rs ? 0.78 : 1)) };
    };
    const along = (th: number, at: number, k: number) => k === 0 ? th / B[1] : (at - (B[k] + B[k + 1]) / 2) / ((B[k + 1] - B[k]) / 2);
    // each roll is a little thinner where it meets the next: the bumpy outline
    const pinch = (k: number, a: number) => (k === 3 && a > 0 ? 1 : 1 - 0.13 * a * a);
    const z = (x: number, y: number, k: number) => {
      const q = polar(x, y), a = Math.max(-1, Math.min(1, along(q.th, q.at, k))), u = Math.max(-0.97, Math.min(0.97, q.u / pinch(k, a)));
      return q.hw * pinch(k, a) * Math.sqrt(1 - u * u) * (1 - 0.35 * a * a);
    };
    return (x: number, y: number) => {
      const q = polar(x, y);
      if (q.at > END) return 0;
      // roll boundaries bulge towards the tips: each roll overlaps the next one out
      const edge = (j: number) => B[j] + 0.1 * Math.max(0, 1 - q.u * q.u);
      let k = 0;
      while (k < 3 && q.at > edge(k + 1)) k++;
      const a = along(q.th, q.at, k), u = q.u / pinch(k, a);
      if (abs(u) > 1) return 0;
      if (k > 0 && (q.at - edge(k)) * q.r < 0.9) return 'C';
      const e = 0.25, gx = (z(x + e, y, k) - z(x - e, y, k)) / (2 * e), gy = (z(x, y + e, k) - z(x, y - e, k)) / (2 * e);
      const I = (0.45 * gx + 0.62 * gy + 0.64) / Math.hypot(gx, gy, 1) / LN;
      return I > 0.965 && abs(u) < 0.6 ? 'E' : I > 0.84 ? 'Y' : I > 0.27 ? 'O' : 'M';
    };
  })(), 1.25],
  ['Pancakes', 26, 24, (() => {
    const cake = pool(pillow(mat('T', 'A', 'M'), 1.4)), syrup = mat('M', 'T', 'C', 'A'), butterM = pillow(butter, 1.2), plate = pillow(sky, 1.2);
    // syrup drips: [x, length]
    const drips = [[6, 4.4], [10.5, 7.6], [15.8, 3.2], [20.2, 6]];
    return (x: number, y: number) => {
      if (rrect(x, y, 10.4, 1.6, 15.6, 5, 0.8)) return butterM;
      if (ell(x, y, 13, 6.2, 9.6, 1.7)) return syrup;
      for (const [dx, len] of drips) if (abs(x - dx) < 0.95 && y > 6 && y < 6.4 + len) return syrup;
      for (let k = 0; k < 4; k++) {
        const t = 6 + k * 3.5, inset = k === 0 ? 1 : k === 3 ? 0 : 0.5 * (k % 2);
        if (rrect(x, y, 1 + inset, t, 25 - inset, t + 3.4, 1.6)) return cake(k);
      }
      if (ell(x, y, 13, 21.6, 12.8, 2.2)) return y < 21 && abs(x - 13) < 11.2 ? [plate, 'W'] : plate;
      return 0;
    };
  })()],
  ['Fries', 22, 26, (() => {
    const box = ground(pillow(redM, 2.5)), fry = pool(pillow(yelM, 1)), badge = yelM;
    const sticks: number[][] = [[3.5, 4, -0.15], [6.5, 1.5, -0.08], [9.5, 3, 0], [12.5, 0.8, 0.05], [15.5, 2.6, 0.1], [18.5, 4.5, 0.17], [5, 6.5, -0.1], [14, 5.5, 0.08], [11, 6, 0]];
    return (x: number, y: number) => {
      if (y > 11) {
        const hw = 9.8 - (y - 11) * 0.12;
        if (abs(x - 11) > hw) return 0;
        const r = dist(x, y, 11, 17.8), a = Math.atan2(y - 17.8, x - 11), star = 2.2 + 0.9 * cos(a * 5 + PI / 2);
        if (r < star) return badge;
        return y < 12.4 ? [box, 'D'] : box;
      }
      for (let k = 0; k < sticks.length; k++) {
        const [sx, sy, t] = sticks[k];
        if (abs(x - (sx + (y - sy) * t)) < 1 && y > sy) return y < sy + 1 ? [fry(k), 'O'] : fry(k);
      }
      return 0;
    };
  })()],
  ['Chocolate', 24, 22, (() => {
    const sq = pool(pillow(choc, 1.6)), wrap = pillow(redM, 2), band = pillow(cream, 1), foil = pillow(grey, 1);
    return (x: number, y: number) => {
      if (dist(x, y, 22.5, 1.5) < 4.4 || !rect(x, y, 1.5, 1, 22.5, 21)) return 0;
      if (y > 12) {
        if (y < 13) return foil;
        if (y > 14.6 && y < 17.4 && x > 4 && x < 20) return band;
        return wrap;
      }
      const cx = Math.floor((x - 1.5) / 5.25), cy = Math.floor((y - 1) / 5.5);
      return sq(cx * 10 + cy);
    };
  })()],
  ['Boba tea', 20, 30, (() => {
    const lid = mat('W', 'W', 'S', 'W'), tea = pillow(mat('A', 'W', 'T'), 2.5), cup = pillow(sky, 1), pearl = pool(choc), straw = leaf;
    return (x: number, y: number) => {
      if (seg(x, y, 12, 7.5, 15.5, 0.6) < 1.2) return straw;
      if (y < 9.6) return ell(x, y, 10, 9.6, 8.6, 2.9) ? lid : 0;
      if (y > 28.6) return 0;
      const hw = 8.4 - (y - 9.6) * 0.13;
      if (abs(x - 10) > hw) return 0;
      if (abs(x - 10) > hw - 1.1 || y > 27.4) return cup;
      if (y > 20.5) {
        const row = Math.round((y - 21.6) / 2.3), off = row % 2 ? 1.3 : 0;
        const cx = Math.round((x - 10 - off) / 2.6) * 2.6 + 10 + off, cy = 21.6 + row * 2.3;
        if (dist(x, y, cx, cy) < 1.15) return pearl(row * 100 + Math.round(cx * 10));
      }
      return tea;
    };
  })()],
  ['Sandwich', 28, 20, (() => {
    const bread = pillow(mat('W', 'W', 'E'), 2), crust = pillow(caraM, 1), lettuce = lime, tom = pool(pillow(redM, 1.2)), cheese = pillow(yelM, 1), ham = pillow(pinkM, 1.2), bread2 = pillow(mat('W', 'W', 'E'), 2);
    return (x: number, y: number) => {
      const dx = abs(x - 14);
      if (y < 6) { if (!ell(x, y, 14, 6, 13.4, 5.6)) return 0; return y < 1.8 || dx > 12 ? crust : bread; }
      if (y < 7.4) return dx < 13.6 + 0.6 * sin(x * 1.7) ? lettuce : 0;
      if (y < 9) return dx < 12.8 ? tom(Math.floor(x / 4.5)) : 0;
      if (y < 10.4) return dx < 13.4 ? cheese : 0;
      if (y < 13) return dx < 12.6 ? ham : 0;
      if (y < 19.5) return dx <= 13 ? (y > 17.6 || dx > 12 ? crust : bread2) : 0;
      return 0;
    };
  })()],
  ['Noodles', 28, 22, (() => {
    const bowl = mat('R', 'R', 'D', 'W'), soup = ground(pillow(mat('O', 'Y', 'M'), 1.5)), noodle = pillow(butter, 1), white = cream, yolk = yel, onion = pool(leafL), stick = caraM;
    return (x: number, y: number) => {
      if (seg(x, y, 17, 7.6, 26.6, 0.8) < 0.75 || seg(x, y, 19, 8.2, 27.4, 2.8) < 0.75) return stick;
      if (y >= 9.5) {
        if (y > 20.5) return rect(x, y, 9, 20.5, 19, 21.8) ? pillow(redM, 1) : 0;
        if (!ell(x, y, 14, 9.5, 13.4, 11.2)) return 0;
        return y > 12.5 && y < 14.5 ? [bowl, abs(sin(x * 0.9)) < 0.4 ? 'W' : 'R'] : bowl;
      }
      if (!ell(x, y, 14, 9.5, 13, 3.4)) return 0;
      const e = dist(x, y, 9, 8.2);
      if (e < 2.5) return e < 1.3 ? yolk : white;
      if (ell(x, y, 18.5, 9, 1.3, 0.9)) return onion(0);
      if (ell(x, y, 15.5, 7.2, 1.1, 0.8)) return onion(1);
      if (ell(x, y, 22, 8.4, 1, 0.8)) return onion(2);
      return abs(sin(x * 1.3 + y * 2.4)) < 0.45 ? noodle : soup;
    };
  })()],
  ['Cherry pie', 28, 24, (() => {
    const rim = mat('T', 'A', 'M'), fill = mat('D', 'R', 'J', 'P'), strip = pool(pillow(tan, 1.4)), P = 4.8;
    return (x: number, y: number) => {
      const e = ((x - 14) / 13.4) ** 2 + ((y - 12) / 11.4) ** 2, a = Math.atan2(y - 12, x - 14);
      if (e > 1) return 0;
      if (e > 0.72) return sin(a * 18) > 0.55 && e > 0.8 ? [rim, 'lo'] : rim;
      const u = (x - 14) / P, v = (y - 12) / P, iu = Math.round(u), iv = Math.round(v);
      const onU = abs(u - iu) < 0.17, onV = abs(v - iv) < 0.17;
      // woven: at each crossing one strip goes over the other, alternating
      if (onU && onV) return (iu + iv) % 2 ? strip('u' + iu + ':' + iv) : strip('v' + iv + ':' + iu);
      if (onU) return strip('u' + iu + ':' + Math.floor(v + 0.5 * ((iu + iv + 1) % 2)));
      if (onV) return strip('v' + iv + ':' + Math.floor(u + 0.5 * ((iu + iv) % 2)));
      return fill;
    };
  })()],
  ['Bento', 30, 24, (() => {
    const box = pillow(redM, 1.5), div = pillow(caraM, 1), rice = ground(pillow(cream, 3)), plum = red, egg = pool(pillow(yelM, 1.4)), salmon = pillow(peach, 2), broc = pool(forest), tom = red;
    const grains = [[4.4, 5], [7.8, 4], [11.6, 5.6], [5.2, 9.4], [12.4, 10], [4.2, 15.6], [9.8, 17], [12.8, 15], [6.6, 19.6], [11.8, 19.8], [3.8, 19]];
    const florets = [[24.6, 3.8], [26.6, 6], [23.2, 6.4], [17.6, 15.4], [19.8, 14], [19.6, 17.2], [26.4, 18.6]];
    return (x: number, y: number) => {
      if (!rrect(x, y, 0.4, 0.4, 29.6, 23.6, 2.4)) return 0;
      if (x < 2.2 || x > 27.8 || y < 2.2 || y > 21.8) return box;
      if (abs(x - 15) < 0.8 || (x > 15 && abs(y - 12) < 0.8)) return div;
      if (x < 15) {
        if (dist(x, y, 8.6, 12) < 2.6) return plum;
        for (const [gx, gy] of grains) if (rell(x, y, gx, gy, 0.6, 0.35, 0.7)) return [rice, 'S'];
        return rice;
      }
      if (y < 12) {
        if (x < 22.2) {
          const k = y < 7 ? 0 : 1, t = k ? 7.4 : 2.6;
          if (!rrect(x, y, 16.2, t, 22, t + 4, 1.2)) return [div, 'base'];
          return rrect(x, y, 17.6, t + 1.2, 20.6, t + 2.8, 0.6) && !rrect(x, y, 18.4, t + 1.8, 19.8, t + 2.2, 0.2) ? [egg(k), 'O'] : egg(k);
        }
        if (dist(x, y, 25.2, 9.2) < 2) return tom;
        const [k, d] = nearest(x, y, florets.slice(0, 3));
        if (d < 1.8) return broc(k);
        return abs(x - 24.8) < 0.8 && y > 6 ? leafL : [div, 'base'];
      }
      if (x < 22.4 && !(x > 20.6 && y > 18)) {
        if (!rrect(x, y, 15.8, 12.8, 23.4, 21.8, 2)) return [div, 'base'];
        return abs(((x - y * 0.7) % 2.6 + 2.6) % 2.6 - 1.3) < 0.3 ? [salmon, 'W'] : salmon;
      }
      const [k, d] = nearest(x, y, florets);
      if (d < 1.9 && k >= 3) return broc(k);
      return leafL;
    };
  })()],
  ['Fruit tart', 28, 20, (() => {
    const shell = pillow(tan, 2), cr = ground(pillow(cream, 2)), berry = pool(red), kiwi = pool(pillow(lime, 2)), blueb = pool(navy), leafM = leaf;
    const S = [[6.4, 7.2], [13.6, 4.4], [21.4, 6.8]], K = [[10.2, 8.4], [17.6, 8.4]], B = [[9.8, 4.8], [18, 4.4], [14, 9.4]];
    return (x: number, y: number) => {
      if (y >= 10.5) {
        const hw = 13.4 - (y - 10.5) * 0.38;
        if (abs(x - 14) > hw || y > 19.5) return 0;
        if (y < 11.6) return cr;
        return abs(((x * 1.2) % 2.4) - 1.2) < 0.3 ? [shell, 'lo'] : shell;
      }
      if (!ell(x, y, 14, 10.5, 12.8, 8.6)) return 0;
      for (let k = 0; k < S.length; k++) if (rell(x, y, S[k][0], S[k][1], 2.6, 3, k - 1)) {
        const sx = x - S[k][0], sy = y - S[k][1];
        return (Math.round(sx * 1.1) + Math.round(sy * 1.1)) % 3 === 0 && (Math.round(sx * 1.1) - Math.round(sy * 1.1)) % 2 === 0 && sx * sx + sy * sy > 1.2 ? [berry(k), 'E'] : berry(k);
      }
      for (let k = 0; k < K.length; k++) {
        const r = dist(x, y, K[k][0], K[k][1]), a = Math.atan2(y - K[k][1], x - K[k][0]);
        if (r < 2.7) return r < 0.9 ? 'E' : r > 1.3 && r < 1.9 && abs(sin(a * 4)) > 0.85 ? 'K' : kiwi(k);
      }
      for (let k = 0; k < B.length; k++) if (dist(x, y, B[k][0], B[k][1]) < 1.45) return blueb(k);
      if (leafy(x, y, 24.2, 4.8, 2.2, 1, -0.6, leafM)) return leafy(x, y, 24.2, 4.8, 2.2, 1, -0.6, leafM);
      return cr;
    };
  })()],
  ['Sundae', 24, 30, (() => {
    const cherry = red, whip = pool(cream), s1 = mat('P', 'W', 'H', 'W'), s2 = mat('L', 'W', 'G', 'W'), glass = mat('U', 'W', 'B', 'W'), syrup = pillow(choc, 1.6), foot = pillow(sky, 1.5);
    return (x: number, y: number) => {
      if (seg(x, y, 12.4, 2, 13.8, 0.4) < 0.5) return stem;
      if (dist(x, y, 12, 3.8) < 2.2) return cherry;
      if (ell(x, y, 12, 8.4, 4.6, 2.2) || ell(x, y, 12, 6.6, 3, 1.5)) return whip(y < 7.3 ? 0 : 1);
      const l = dist(x, y, 7.6, 12) < 4.6, rr = dist(x, y, 16.4, 12) < 4.6;
      if (l || rr) {
        return l ? s1 : s2;
      }
      if (y >= 14.6 && ell(x, y, 12, 14.6, 10.8, 6.2)) {
        if (ell(x, y, 12, 14.6, 9.4, 4.8) && y < 17) return y < 15.6 + 0.6 * sin(x * 1.3) ? syrup : [glass, 'P'];
        return abs(x - 5.6) < 0.5 && y > 16 ? [glass, 'W'] : glass;
      }
      if (y >= 20.6 && y < 26.6) return abs(x - 12) < 1.3 ? glass : 0;
      if (ell(x, y, 12, 27.4, 6.4, 1.9)) return foot;
      return 0;
    };
  })()],
  ['Pretzel', 28, 24, (() => {
    const p = pool(mat('M', 'T', 'C', 'A'));
    return (x: number, y: number) => {
      const dl = abs(dist(x, y, 8.8, 9.4) - 6.2), dr = abs(dist(x, y, 19.2, 9.4) - 6.2), db = y > 12 ? abs(dist(x, y, 14, 8.6) - 12.2) : 9;
      const m = Math.min(dl, dr, db);
      if (m > 1.75) return 0;
      // the bottom arc passes over the side loops where they cross
      const part = db <= 1.75 && y > 15.5 ? 2 : dl < dr ? 0 : 1;
      const out = p(part);
      if (H(x, y) % 9 === 0 && m < 1.1) return [out, 'W'];
      return out;
    };
  })()],
  ['Nigiri', 28, 16, (() => {
    const rice = pool(pillow(cream, 2)), salmon = pillow(peach, 2.5), egg = pillow(yelM, 2), band = pillow(nori, 1);
    return (x: number, y: number) => {
      for (const [cx, k] of [[7.5, 0], [20.5, 1]] as [number, number][]) {
        const dx = abs(x - cx);
        if (k === 1 && dx < 1.6 && y > 4.5 && y < 14.5) return band;
        if (y < 9.8 && y > 3 && ell(x, y, cx, 8, 6.8, 3.8)) {
          if (k === 0) return abs(sin((x - y * 0.6) * 1.1)) < 0.28 ? [salmon, 'W'] : salmon;
          return egg;
        }
        if (y >= 8.5 && y < 15 && dx < 6.2 && ell(x, y, cx, 11.8, 6.6, 3.6)) return H(x, y) % 6 === 0 ? [rice(k), 'S'] : rice(k);
      }
      return 0;
    };
  })()],
  ['Layer cake', 28, 28, (() => {
    const tier = pool(pillow(cream, 2.2)), icing = pool(pinkM), wick = pool(pillow(sky, 0.8)), flame = mat('Y', 'E', 'O'), board = pillow(grey, 1);
    return (x: number, y: number) => {
      for (const cx of [10, 14, 18]) {
        if (abs(x - cx) < 0.9 && y > 3.4 && y < 8) return [wick(cx), Math.floor(y * 1.4) % 2 ? 'B' : 'W'];
        if (ell(x, y, cx, 2.1, 0.95, 1.4)) return flame;
      }
      let k = 0;
      for (const [t, b, hw] of [[8, 14, 7.4], [14, 20, 10.2], [20, 26, 13.2]]) {
        if (y >= t && y < b && abs(x - 14) < hw) {
          const drip = 1.6 + (hash2(Math.floor(x * 1.2), k) % 3) * 0.7;
          if (y < t + 1.3 || (y < t + drip + 1 && Math.floor(x * 1.2) % 3 !== 1)) return icing(k);
          return (Math.floor(x * 1.3) * 3 + Math.floor(y * 1.3) * 5) % 13 === 0 ? [tier(k), 'B'] : tier(k);
        }
        k++;
      }
      return y >= 26 && y < 27.6 && abs(x - 14) < 13.8 ? board : 0;
    };
  })()],
  ['Fruit bowl', 30, 24, (() => {
    const bowl = mat('W', 'W', 'S'), apple = red, orange = ora, grape = pool(purp), banana = yel;
    const G = [[13.2, 6.6], [16, 6.2], [14.6, 4], [11.8, 4.2], [17.4, 3.8], [14.6, 8.4]];
    return (x: number, y: number) => {
      if (y >= 12.4) {
        if (y > 22.5) return rect(x, y, 10, 22.5, 20, 23.8) ? pillow(grey, 1) : 0;
        if (!ell(x, y, 15, 12.4, 14.4, 10.4)) return 0;
        if (y < 13.6) return [bowl, 'S'];
        return abs(y - 16.4) < 0.7 || abs(y - 18.2) < 0.45 ? [bowl, 'U'] : bowl;
      }
      // banana in front, lying across the rim
      const u = (x - 15) / 8.4;
      if (abs(u) < 1.12) {
        const yc = 10.6 - 1.4 * (1 - u * u), th = 1.7 * (1 - Math.min(1, u * u) ** 2) + 0.45;
        if (abs(y - yc) < th) return abs(u) > 0.98 ? caraM : abs(y - yc - th * 0.35) < 0.3 && abs(u) < 0.8 ? [banana, 'lo'] : banana;
      }
      if (dist(x, y, 22, 8) < 4.7) return dist(x, y, 21.2, 4.6) < 0.6 ? [orange, 'M'] : orange;
      if (dist(x, y, 7.8, 8.2) < 4.5) return apple;
      for (let k = 0; k < G.length; k++) if (dist(x, y, G[k][0], G[k][1]) < 1.75) return grape(k);
      const l = leafy(x, y, 10.4, 2.6, 2.6, 1.2, -0.45, leaf); if (l) return l;
      if (seg(x, y, 7.8, 4, 8.6, 1.8) < 0.6 || seg(x, y, 14.6, 2.6, 15.4, 0.6) < 0.5) return stem;
      return 0;
    };
  })()],
  ['Pizza', 30, 30, (() => {
    const crust = mat('T', 'A', 'M'), sauce = pillow(redM, 1), cheese = ground(pillow(mat('Y', 'E', 'O'), 3)), pep = pool(wine), basil = pool(leaf);
    const P = [[10, 8], [19.5, 8.5], [7.5, 15.5], [15, 14], [22, 16], [11, 21.5], [19, 22]], O = [[14.5, 6], [24, 11.5], [6, 11], [16, 19], [24.5, 20]], B = [[12, 11], [20, 13], [9, 18.5], [14.5, 24.5]];
    return (x: number, y: number) => {
      const r = dist(x, y, 15, 15);
      if (r > 14.2) return 0;
      if (r > 12.3) return crust;
      if (r > 11.4) return sauce;
      const [k, d] = nearest(x, y, P);
      if (d < 2.45) return pep(k);
      const [, od] = nearest(x, y, O);
      if (od < 1.5) return od < 0.65 ? cheese : 'K';
      for (let j = 0; j < B.length; j++) if (rell(x, y, B[j][0], B[j][1], 1.5, 0.75, 0.8)) return basil(j);
      return H(x, y) % 13 === 0 ? [cheese, 'E'] : cheese;
    };
  })()],
  ['Gingerbread house', 28, 28, (() => {
    const roof = ground(pillow(choc, 2)), icing = pillow(cream, 1), wall = ground(pillow(caraM, 2.5)), door = pillow(redM, 1.5), win = pillow(butter, 1.2), chim = pillow(caraM, 1), candy = pool(mat('P', 'W', 'H', 'W')), gum = pool(mat('G', 'N', 'F', 'W'));
    return (x: number, y: number) => {
      if (rect(x, y, 18, 2, 21, 8)) return y < 3.4 ? icing : chim;
      if (poly(x, y, [14, 1.2, 27.4, 13.2, 0.6, 13.2])) {
        if (seg(x, y, 14, 1.2, 27.4, 13.2) < 1.6 || seg(x, y, 14, 1.2, 0.6, 13.2) < 1.6) return icing;
        for (const [cx, cy, k] of [[14, 5.5, 0], [10.5, 9.5, 1], [17.5, 9.5, 2]]) if (dist(x, y, cx, cy) < 1.15) return k === 0 ? candy(k) : gum(k);
        return roof;
      }
      if (rect(x, y, 3, 13, 25, 26.8)) {
        if (rect(x, y, 11.5, 18, 16.5, 26.8)) return dist(x, y, 15.4, 22.6) < 0.6 ? 'Y' : door;
        if (rect(x, y, 5, 16, 9.5, 20.5) || rect(x, y, 18.5, 16, 23, 20.5)) return abs(x - 7.25) < 0.45 || abs(x - 20.75) < 0.45 || abs(y - 18.25) < 0.45 ? 'W' : win;
        if (y < 14.4) return icing;
        if (abs(y - 24.2) < 0.45) return [wall, 'W'];
        return wall;
      }
      return y > 26.8 && y < 27.9 && abs(x - 14) < 13.5 ? icing : 0;
    };
  })()],
  ['Breakfast', 30, 28, (() => {
    const rim = ground(pillow(sky, 1.5)), plate = ground(pillow(cream, 3)), white = pillow(cream, 1.6), yolk = yel, bacon = pool(pillow(mat('R', 'P', 'D'), 1.2)), toast = pillow(tan, 1.6), crust = pillow(caraM, 1), sausage = pool(cara), butterM = butter;
    return (x: number, y: number) => {
      const r = ((x - 15) / 14.3) ** 2 + ((y - 14) / 13.3) ** 2;
      if (r > 1) return 0;
      if (ell(x, y, 10, 10, 5.4, 4.6) || ell(x, y, 12.6, 12.4, 3.6, 3)) return dist(x, y, 10.4, 10.4) < 2.4 ? yolk : white;
      for (let k = 0; k < 2; k++) {
        const yy = 16.8 + k * 3.5 + sin(x * 0.5 + k * 2) * 0.55, v = y - yy;
        if (abs(v) < 1.5 && x > 3.6 && x < 17.4) return abs(v + 0.1) < 0.36 ? [bacon(k), 'A'] : bacon(k);
      }
      if (rrect(x, y, 17.5, 6, 25.5, 14.5, 1.6)) {
        if (!rrect(x, y, 18.6, 7.2, 24.4, 13.4, 1)) return crust;
        return rrect(x, y, 19.8, 8.6, 22.8, 11.2, 0.6) ? butterM : toast;
      }
      for (let k = 0; k < 2; k++) if (rell(x, y, 21.6 - k * 0.6, 18.6 + k * 3.2, 3.8, 1.4, -0.15)) return sausage(k);
      return r > 0.8 ? rim : plate;
    };
  })()],
  ['Picnic basket', 30, 28, (() => {
    const weave = mat('T', 'A', 'M'), rim = pillow(caraM, 1.2), handle = pillow(caraM, 1), cloth = pillow(cream, 2.5), bread = pillow(mat('T', 'A', 'M'), 2), apple = red, bottle = mat('G', 'N', 'F', 'L'), cork = pillow(caraM, 1), label = pillow(cream, 1);
    return (x: number, y: number) => {
      // baguette leaning left, with slashes
      const c = cos(-0.42), s = sin(-0.42), u = (x - 9.4) * c + (y - 7.6) * s, v = -(x - 9.4) * s + (y - 7.6) * c;
      if ((u / 2.3) ** 2 + (v / 7.2) ** 2 <= 1 && y < 13) return abs(v - u * 0.7 - Math.round((v - u * 0.7) / 2.6) * 2.6) < 0.35 && abs(u) < 1.5 ? [bread, 'A'] : bread;
      if (rect(x, y, 20.4, 2.2, 22.2, 6.6)) return y < 3.6 ? cork : bottle;
      if (rrect(x, y, 18.8, 5.6, 23.8, 13, 1.4)) return y > 8.2 && y < 10.6 ? label : bottle;
      if (dist(x, y, 15, 9.8) < 3.1) return apple;
      if (seg(x, y, 15, 7, 15.6, 5.4) < 0.5) return stem;
      const hd = dist(x, y, 15, 13);
      if (y < 13 && hd > 10.4 && hd < 12.2) return handle;
      if (y >= 12.2 && y < 15.2 + 0.7 * sin(x * 1.1) && abs(x - 15) < 13.8) {
        const a = Math.floor(x / 1.8) % 2, b = Math.floor((y - 12.2) / 1.8) % 2;
        return [cloth, a && b ? 'D' : a || b ? 'R' : 'W'];
      }
      if (y >= 13.6 && y < 27) {
        const hw = 13.4 - (y - 13.6) * 0.15;
        if (abs(x - 15) > hw) return 0;
        if (y > 25.4) return rim;
        const row = Math.floor((y - 15) / 2), col = Math.floor((x - 1 + (row % 2) * 1.1) / 2.2);
        if ((y - 15) % 2 < 0.45) return [weave, 'M'];
        return [weave, (row + col) % 2 ? 'base' : 'hi'];
      }
      return 0;
    };
  })()],
];

export const FOODS: Food[] = DEFS.map(([name, w, h, fn, fixed], i) => {
  const t = i / (DEFS.length - 1), s = fixed ?? Math.min(1.45, Math.max(1.1, (24 + 10 * t) / Math.max(w, h)));
  return { name, art: () => limitColours(paint(Math.round(w * s), Math.round(h * s), fn, s), Math.round(5 + 9 * t)) };
});

import Phaser from 'phaser';
import { PAL, shade } from '../core/palette';
import { artOf } from '../core/levels';

// Every picture in the game is drawn here with the 2D canvas API and handed to
// Phaser as a texture, so the APK ships no image files.

export const BLK = 48;      // block top face, px
export const BLK_D = 14;    // block front face (the voxel's depth), px
export const ANT = 64;      // ant frame, px
export const TILE_W = 200, TILE_H = 124;
export const POD = 160;
export const ICON = 96;

type G = CanvasRenderingContext2D;
export function makeCanvas(w: number, h: number): [HTMLCanvasElement, G] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  return [c, c.getContext('2d')!];
}
export function rr(g: G, x: number, y: number, w: number, h: number, r: number) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
const ell = (g: G, x: number, y: number, rx: number, ry: number, rot = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); };

/** Lay frames out on one canvas (max 16 per row) and register them on a texture. */
function sheet(s: Phaser.Scene, key: string, fw: number, fh: number, names: string[], draw: (g: G, name: string, i: number) => void) {
  const per = Math.min(names.length, 16), rows = Math.ceil(names.length / per);
  const [cv, g] = makeCanvas(per * fw, rows * fh);
  names.forEach((n, i) => {
    g.save(); g.translate((i % per) * fw, Math.floor(i / per) * fh);
    g.beginPath(); g.rect(0, 0, fw, fh); g.clip();
    draw(g, n, i); g.restore();
  });
  if (s.textures.exists(key)) s.textures.remove(key);
  const tex = s.textures.addCanvas(key, cv)!;
  names.forEach((n, i) => tex.add(n, 0, (i % per) * fw, Math.floor(i / per) * fh, fw, fh));
}

// ---------- food blocks: a little voxel cube per colour ----------
function block(g: G, hex: string) {
  // the food art carries its own lighting now: keep each cube's bevel soft so
  // the blocks read as one picture, not a grid of tiles
  const s = BLK, b = 4, d = BLK_D;
  // front face (only visible where nothing sits below)
  const fg = g.createLinearGradient(0, s, 0, s + d);
  fg.addColorStop(0, shade(hex, -0.38)); fg.addColorStop(1, shade(hex, -0.6));
  g.fillStyle = fg; g.fillRect(0, s / 2, s, s / 2 + d);
  g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, s + d - 3, s, 3);
  // top face with bevels
  g.fillStyle = hex; g.fillRect(0, 0, s, s);
  const quad = (pts: number[], col: string) => { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); g.fillStyle = col; g.fill(); };
  quad([0, 0, s, 0, s - b, b, b, b], shade(hex, 0.16));
  quad([0, 0, b, b, b, s - b, 0, s], shade(hex, 0.08));
  quad([s, 0, s, s, s - b, s - b, s - b, b], shade(hex, -0.07));
  quad([0, s, b, s - b, s - b, s - b, s, s], shade(hex, -0.13));
  const rg = g.createRadialGradient(s * 0.3, s * 0.28, 1, s * 0.4, s * 0.4, s * 0.75);
  rg.addColorStop(0, 'rgba(255,255,255,0.1)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = rg; g.fillRect(b, b, s - 2 * b, s - 2 * b);
}

// ---------- ants: 4 walking frames per colour, facing +x ----------
export const antColors = (hex: string) => {
  const dark = shade(hex, -0.55);
  return { body: hex, mid: shade(hex, -0.18), dark, line: shade(hex, -0.72) };
};
function ant(g: G, hex: string, f: number, carry = false) {
  const { body, mid, line } = antColors(hex);
  const cx = ANT / 2 - 2, cy = ANT / 2;
  g.save();
  // soft shadow
  g.filter = 'blur(2.5px)'; g.fillStyle = 'rgba(0,0,0,0.32)';
  ell(g, cx + 2, cy + 5, 23, 10); g.fill(); g.filter = 'none';
  // legs: three pairs, alternating tripod gait
  g.strokeStyle = line; g.lineWidth = 3.2; g.lineCap = 'round'; g.lineJoin = 'round';
  const ph = (f / 4) * Math.PI * 2;
  [-6, 1, 8].forEach((lx, k) => {
    for (const side of [-1, 1]) {
      const sw = Math.sin(ph + (k % 2 ? Math.PI : 0) + (side > 0 ? Math.PI : 0)) * 5;
      const kx = cx + lx + sw * 0.5, ky = cy + side * 9, fx = cx + lx + (k - 1) * 5 + sw, fy = cy + side * 17;
      g.beginPath(); g.moveTo(cx + lx * 0.6, cy); g.lineTo(kx, ky); g.lineTo(fx, fy); g.stroke();
    }
  });
  // antennae
  g.lineWidth = 2.4;
  for (const side of [-1, 1]) {
    const w = Math.sin(ph * 2 + side) * 1.5;
    g.beginPath(); g.moveTo(cx + 17, cy + side * 3); g.quadraticCurveTo(cx + 24, cy + side * (10 + w), cx + 30, cy + side * (8 + w)); g.stroke();
    g.fillStyle = line; ell(g, cx + 30, cy + side * (8 + w), 2, 2); g.fill();
  }
  const blob = (x: number, y: number, rx: number, ry: number, fill: string) => {
    g.fillStyle = fill; ell(g, x, y, rx, ry); g.fill();
    g.lineWidth = 2.6; g.strokeStyle = line; g.stroke();
    const hg = g.createRadialGradient(x - rx * 0.35, y - ry * 0.45, 0.5, x - rx * 0.2, y - ry * 0.3, rx);
    hg.addColorStop(0, 'rgba(255,255,255,0.55)'); hg.addColorStop(0.45, 'rgba(255,255,255,0.08)'); hg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = hg; ell(g, x, y, rx - 1, ry - 1); g.fill();
  };
  const bob = f % 2 ? 0.6 : -0.6;
  blob(cx - 13, cy + bob, 12.5, 9.5, body);   // abdomen, in the colony colour
  blob(cx + 2, cy, 6.5, 5, mid);              // thorax
  blob(cx + 14, cy - bob * 0.5, 7.5, 7, mid); // head
  // eyes looking forward
  for (const side of [-1, 1]) {
    g.fillStyle = '#fff'; ell(g, cx + 17, cy + side * 3.3, 2.6, 2.4); g.fill();
    g.fillStyle = '#1a1010'; ell(g, cx + 18.2, cy + side * 3.3, 1.3, 1.3); g.fill();
  }
  if (carry) { /* drawn by the game as a separate block sprite */ }
  g.restore();
}

/** A friendly ant face peeking out of a chamber. */
function antHead(g: G, hex: string, w: number, h: number) {
  const { body, mid, line } = antColors(hex);
  const x = w / 2, y = h * 0.62;
  g.lineCap = 'round'; g.strokeStyle = line; g.lineWidth = 4;
  for (const side of [-1, 1]) {
    g.beginPath(); g.moveTo(x + side * 10, y - 16); g.quadraticCurveTo(x + side * 16, y - 34, x + side * 26, y - 36); g.stroke();
    g.fillStyle = line; ell(g, x + side * 26, y - 36, 3.6, 3.6); g.fill();
  }
  g.fillStyle = mid; ell(g, x, y, 22, 19); g.fill(); g.lineWidth = 4; g.stroke();
  const hg = g.createRadialGradient(x - 8, y - 9, 1, x - 4, y - 4, 22);
  hg.addColorStop(0, 'rgba(255,255,255,0.5)'); hg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = hg; ell(g, x, y, 20, 17); g.fill();
  for (const side of [-1, 1]) {
    g.fillStyle = '#fff'; ell(g, x + side * 8, y - 2, 6, 6.5); g.fill();
    g.fillStyle = '#1a1010'; ell(g, x + side * 7, y - 1, 3, 3.4); g.fill();
    g.fillStyle = '#fff'; ell(g, x + side * 6, y - 3, 1.1, 1.1); g.fill();
  }
  g.fillStyle = 'rgba(255,120,120,0.45)'; ell(g, x - 14, y + 7, 4, 2.5); g.fill(); ell(g, x + 14, y + 7, 4, 2.5); g.fill();
  g.strokeStyle = line; g.lineWidth = 2.6; g.beginPath(); g.arc(x, y + 6, 5, 0.2, Math.PI - 0.2); g.stroke();
  void body;
}

// ---------- supply tiles ----------
function tile(g: G, hex: string | null) {
  const w = TILE_W, h = TILE_H, r = 30, d = 12;
  g.fillStyle = 'rgba(0,0,0,0.35)'; rr(g, 4, d + 4, w - 8, h - d - 6, r); g.fill();
  const base = hex ?? '#7b5a8f';
  g.fillStyle = shade(base, -0.4); rr(g, 4, d, w - 8, h - d - 6, r); g.fill();
  const gr = g.createLinearGradient(0, 4, 0, h - d);
  gr.addColorStop(0, shade(base, 0.22)); gr.addColorStop(1, shade(base, -0.06));
  g.fillStyle = gr; rr(g, 4, 2, w - 8, h - d - 8, r); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.28)'; rr(g, 16, 8, w - 32, (h - d) * 0.32, 14); g.fill();
  g.lineWidth = 4; g.strokeStyle = shade(base, -0.5); rr(g, 4, 2, w - 8, h - d - 8, r); g.stroke();
  if (!hex) {
    // mystery: a leafy wrapper with a question mark
    g.save(); rr(g, 4, 2, w - 8, h - d - 8, r); g.clip();
    g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 10;
    for (let x = -h; x < w; x += 26) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h, 0); g.stroke(); }
    g.restore();
    g.font = `700 74px Fredoka, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 10; g.strokeStyle = '#3a2147'; g.strokeText('?', w / 2, (h - d) / 2 + 2);
    g.fillStyle = '#ffe9a8'; g.fillText('?', w / 2, (h - d) / 2 + 2);
    return;
  }
  // a small stack of blocks on the left shows the colour as food
  const bs = 22, x0 = 22, y0 = (h - d) / 2 - bs;
  const cube = (x: number, y: number) => {
    g.fillStyle = shade(hex, -0.45); g.fillRect(x, y + bs * 0.5, bs, bs * 0.5 + 5);
    g.fillStyle = shade(hex, 0.05); g.fillRect(x, y, bs, bs);
    g.fillStyle = shade(hex, 0.4); g.fillRect(x, y, bs, 4); g.fillRect(x, y, 4, bs);
    g.strokeStyle = shade(hex, -0.6); g.lineWidth = 2.5; g.strokeRect(x, y, bs, bs + 5);
  };
  cube(x0, y0 + bs); cube(x0 + bs + 1, y0 + bs); cube(x0 + bs / 2, y0 + 1);
}

// ---------- dock chambers ----------
function podEmpty(g: G) {
  const c = POD / 2, R = POD / 2 - 6;
  const rg = g.createRadialGradient(c, c - 8, 4, c, c, R);
  rg.addColorStop(0, '#1b0f08'); rg.addColorStop(0.75, '#26160c'); rg.addColorStop(1, '#3d2615');
  g.fillStyle = rg; ell(g, c, c, R, R); g.fill();
  g.lineWidth = 6; g.strokeStyle = '#6b4429'; ell(g, c, c, R, R); g.stroke();
  g.lineWidth = 3; g.strokeStyle = 'rgba(255,220,170,0.18)'; g.setLineDash([8, 10]); ell(g, c, c, R - 14, R - 14); g.stroke(); g.setLineDash([]);
  g.lineWidth = 3; g.strokeStyle = 'rgba(255,220,170,0.25)'; g.beginPath(); g.arc(c, c, R + 1, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
}
function pod(g: G, hex: string) {
  const c = POD / 2, R = POD / 2 - 6;
  g.fillStyle = '#26160c'; ell(g, c, c, R, R); g.fill();
  g.fillStyle = shade(hex, -0.42); ell(g, c, c + 4, R - 7, R - 7); g.fill();
  const rg = g.createRadialGradient(c - 16, c - 22, 4, c, c, R - 8);
  rg.addColorStop(0, shade(hex, 0.35)); rg.addColorStop(0.7, hex); rg.addColorStop(1, shade(hex, -0.12));
  g.fillStyle = rg; ell(g, c, c - 2, R - 9, R - 10); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.3)'; ell(g, c - 18, c - 30, 18, 9, -0.5); g.fill();
  g.lineWidth = 6; g.strokeStyle = '#6b4429'; ell(g, c, c, R, R); g.stroke();
  g.lineWidth = 4; g.strokeStyle = shade(hex, -0.6); ell(g, c, c - 1, R - 8, R - 8); g.stroke();
}
function podStuck(g: G) {
  const c = POD / 2, R = POD / 2 - 14;
  g.save(); ell(g, c, c, R, R); g.clip();
  g.fillStyle = 'rgba(40,30,30,0.45)'; g.fillRect(0, 0, POD, POD);
  g.strokeStyle = 'rgba(255,255,255,0.16)'; g.lineWidth = 9;
  for (let x = -POD; x < POD * 2; x += 22) { g.beginPath(); g.moveTo(x, POD); g.lineTo(x + POD, 0); g.stroke(); }
  g.restore();
}

// ---------- icons (white, tinted by the game) ----------
function icon(g: G, name: string) {
  const s = ICON, c = s / 2;
  g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round';
  switch (name) {
    case 'grid':
      for (const [x, y] of [[20, 20], [52, 20], [20, 52], [52, 52]]) { rr(g, x, y, 24, 24, 7); g.fill(); }
      break;
    case 'restart':
      g.lineWidth = 11; g.beginPath(); g.arc(c, c + 2, 27, -0.9 * Math.PI, 0.7 * Math.PI); g.stroke();
      g.beginPath(); g.moveTo(14, 22); g.lineTo(26, 44); g.lineTo(44, 26); g.closePath(); g.fill();
      break;
    case 'play':
      g.beginPath(); g.moveTo(32, 20); g.lineTo(76, c); g.lineTo(32, 76); g.closePath(); g.lineWidth = 8; g.stroke(); g.fill();
      break;
    case 'next':
      g.lineWidth = 12; g.beginPath(); g.moveTo(30, 20); g.lineTo(58, c); g.lineTo(30, 76); g.stroke();
      g.beginPath(); g.moveTo(54, 20); g.lineTo(80, c); g.lineTo(54, 76); g.stroke();
      break;
    case 'back':
      g.lineWidth = 12; g.beginPath(); g.moveTo(60, 18); g.lineTo(30, c); g.lineTo(60, 78); g.stroke();
      break;
    case 'close':
      g.lineWidth = 12; g.beginPath(); g.moveTo(26, 26); g.lineTo(70, 70); g.moveTo(70, 26); g.lineTo(26, 70); g.stroke();
      break;
    case 'lock':
      g.lineWidth = 10; g.beginPath(); g.arc(c, 40, 17, Math.PI, 0); g.lineTo(c + 17, 46); g.moveTo(c - 17, 46); g.lineTo(c - 17, 40); g.stroke();
      rr(g, 22, 42, 52, 40, 9); g.fill();
      g.globalCompositeOperation = 'destination-out'; ell(g, c, 58, 5, 5); g.fill(); g.fillRect(c - 2.5, 58, 5, 12); g.globalCompositeOperation = 'source-over';
      break;
    case 'sound':
    case 'mute':
      g.beginPath(); g.moveTo(14, 38); g.lineTo(30, 38); g.lineTo(50, 18); g.lineTo(50, 78); g.lineTo(30, 58); g.lineTo(14, 58); g.closePath(); g.fill();
      g.lineWidth = 8;
      if (name === 'sound') { g.beginPath(); g.arc(52, c, 16, -0.9, 0.9); g.stroke(); g.beginPath(); g.arc(52, c, 30, -0.85, 0.85); g.stroke(); }
      else { g.beginPath(); g.moveTo(62, 34); g.lineTo(86, 62); g.moveTo(86, 34); g.lineTo(62, 62); g.stroke(); }
      break;
    case 'chamber': case 'grab': case 'recall':
      boostIcon(g, name);
      break;
    case 'hourglass':
      g.lineWidth = 8; g.beginPath(); g.moveTo(24, 12); g.lineTo(72, 12); g.moveTo(24, 84); g.lineTo(72, 84); g.stroke();
      g.lineWidth = 7; g.beginPath(); g.moveTo(30, 14); g.quadraticCurveTo(30, 40, c, 48); g.quadraticCurveTo(66, 56, 66, 82);
      g.moveTo(66, 14); g.quadraticCurveTo(66, 40, c, 48); g.quadraticCurveTo(30, 56, 30, 82); g.stroke();
      g.beginPath(); g.moveTo(36, 24); g.lineTo(60, 24); g.lineTo(c, 42); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(32, 80); g.quadraticCurveTo(c, 58, 64, 80); g.closePath(); g.fill();
      break;
    case 'check':
      g.lineWidth = 14; g.beginPath(); g.moveTo(20, 50); g.lineTo(40, 70); g.lineTo(78, 28); g.stroke();
      break;
    case 'speed':
      for (const x of [16, 46]) { g.beginPath(); g.moveTo(x, 22); g.lineTo(x + 34, c); g.lineTo(x, 74); g.closePath(); g.fill(); }
      break;
  }
}

// ---------- booster icons: full colour, never tinted ----------
/** Shapes drawn as one sticker: a dark rim, thicker underneath, then the fill. */
function sticker(g: G, rim: string, fill: string | CanvasGradient, parts: (() => void)[], lw = 8, drop = 3.5) {
  g.lineJoin = 'round'; g.lineCap = 'round'; g.lineWidth = lw; g.strokeStyle = rim; g.fillStyle = rim;
  for (const dy of [drop, 0]) { g.save(); g.translate(0, dy); for (const p of parts) { p(); g.stroke(); g.fill(); } g.restore(); }
  g.fillStyle = fill;
  for (const p of parts) { p(); g.fill(); }
}
const vgrad = (g: G, y0: number, y1: number, a: string, b: string) => { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, a); q.addColorStop(1, b); return q; };

function boostIcon(g: G, name: string) {
  const c = ICON / 2;
  if (name === 'chamber') {
    // a nest chamber seen from above with a plus in it: one more chamber
    const cy = 45, R = 38, rim = '#123f7d';
    sticker(g, rim, vgrad(g, cy - R, cy + R, '#ffffff', '#cfe2ff'), [() => ell(g, c, cy, R, R)]);
    const hole = g.createRadialGradient(c, cy + 8, 2, c, cy, R - 9);
    hole.addColorStop(0, '#5a361d'); hole.addColorStop(1, '#22130a');
    g.fillStyle = hole; ell(g, c, cy, R - 9, R - 9); g.fill();
    g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.arc(c, cy + 1.5, R - 10.5, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
    const plus = () => { g.beginPath(); g.moveTo(c - 14, cy); g.lineTo(c + 14, cy); g.moveTo(c, cy - 14); g.lineTo(c, cy + 14); };
    g.lineCap = 'round';
    g.lineWidth = 13.5; g.strokeStyle = '#ffd23f'; plus(); g.stroke();
    g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.moveTo(c - 13, cy - 3); g.lineTo(c - 7, cy - 3); g.moveTo(c - 3, cy - 13); g.lineTo(c - 3, cy - 8); g.stroke();
    return;
  }
  if (name === 'grab') {
    // a hand closing over a tile: thumb on one side, fingers over the top
    const rim = '#7a3d00';
    sticker(g, rim, vgrad(g, 62, 88, '#fff4c2', '#ffd45e'), [() => rr(g, 15, 62, 66, 25, 9)], 7);
    g.fillStyle = 'rgba(255,255,255,0.7)'; rr(g, 21, 65.5, 54, 6, 3); g.fill();
    const fw = 10.6, fx = [28, 39.8, 51.6, 63.4], fb = [64, 71, 69, 61];
    sticker(g, rim, vgrad(g, 6, 70, '#ffffff', '#ffe9d2'), [
      () => { g.save(); g.translate(33, 33); g.rotate(2.02); rr(g, -5.8, -5.8, 37, 11.6, 5.8); g.restore(); },  // thumb
      () => rr(g, 28, 6, 46, 38, 15),                                                                          // back of the hand
      ...fx.map((x, k) => () => rr(g, x, 26, fw, fb[k] - 26, fw / 2)),                                          // fingers
    ], 7, 3);
    g.strokeStyle = rim; g.lineWidth = 2.6; g.lineCap = 'round';
    for (let k = 1; k < 4; k++) { const x = fx[k] - 0.6; g.beginPath(); g.moveTo(x, 41); g.lineTo(x, Math.min(fb[k - 1], fb[k]) - 3); g.stroke(); }
    return;
  }
  // recall: a U-turn back down to the stack
  const rim = '#3c1a6b', fill = vgrad(g, 16, 80, '#ffffff', '#e6d6ff');
  const shaft = () => { g.beginPath(); g.moveTo(68, 76); g.lineTo(68, 43); g.arc(47, 43, 21, 0, Math.PI, true); g.lineTo(26, 52); };
  const head = () => { g.beginPath(); g.moveTo(7, 50); g.lineTo(45, 50); g.lineTo(26, 77); g.closePath(); };
  g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = rim; g.fillStyle = rim;
  for (const dy of [3.5, 0]) {
    g.save(); g.translate(0, dy);
    g.lineWidth = 22; shaft(); g.stroke();
    g.lineWidth = 8; head(); g.stroke(); g.fill();
    g.restore();
  }
  g.strokeStyle = fill; g.fillStyle = fill;
  g.lineWidth = 14; shaft(); g.stroke();
  head(); g.fill();
}

function star(g: G, on: boolean) {
  const s = ICON, c = s / 2;
  const path = (R: number, r: number, oy = 0) => {
    g.beginPath();
    for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, q = k % 2 ? r : R; g.lineTo(c + Math.cos(a) * q, c + 3 + oy + Math.sin(a) * q); }
    g.closePath();
  };
  g.lineJoin = 'round';
  if (on) {
    path(42, 20, 4); g.fillStyle = '#b8860b'; g.fill();
    path(42, 20); const gr = g.createLinearGradient(0, 10, 0, 86); gr.addColorStop(0, '#fff3a0'); gr.addColorStop(0.5, '#ffd23f'); gr.addColorStop(1, '#f39a2e');
    g.fillStyle = gr; g.fill(); g.lineWidth = 5; g.strokeStyle = '#8a5a00'; g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.7)'; ell(g, c - 10, c - 8, 7, 4, -0.6); g.fill();
  } else {
    path(42, 20); g.fillStyle = 'rgba(0,0,0,0.28)'; g.fill(); g.lineWidth = 5; g.strokeStyle = 'rgba(255,255,255,0.35)'; g.stroke();
  }
}

/** Food thumbnails for menus and cards: one small voxel picture per level. */
export function thumbKey(i: number) { return 'th' + i; }
export function ensureThumb(s: Phaser.Scene, i: number) {
  const key = thumbKey(i);
  if (s.textures.exists(key)) return key;
  const a = artOf(i), p = 8;
  const [cv, g] = makeCanvas(a.w * p, a.h * p + 3);
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
    const c = a.a[y * a.w + x];
    if (c < 0) continue;
    const hex = PAL[c].hex;
    g.fillStyle = shade(hex, -0.45); g.fillRect(x * p, y * p + 3, p, p);
  }
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
    const c = a.a[y * a.w + x];
    if (c < 0) continue;
    const hex = PAL[c].hex;
    g.fillStyle = hex; g.fillRect(x * p, y * p, p, p);
    g.fillStyle = shade(hex, 0.12); g.fillRect(x * p, y * p, p, 1); g.fillRect(x * p, y * p, 1, p);
    g.fillStyle = shade(hex, -0.1); g.fillRect(x * p, y * p + p - 1, p, 1);
  }
  s.textures.addCanvas(key, cv);
  return key;
}

export function makeTextures(s: Phaser.Scene) {
  const cols = PAL.map((_, i) => String(i));
  sheet(s, 'blk', BLK, BLK + BLK_D, cols, (g, _n, i) => block(g, PAL[i].hex));
  const antNames: string[] = [];
  PAL.forEach((_, c) => { for (let f = 0; f < 4; f++) antNames.push(`${c}_${f}`); });
  sheet(s, 'ant', ANT, ANT, antNames, (g, n) => { const [c, f] = n.split('_').map(Number); ant(g, PAL[c].hex, f); });
  sheet(s, 'head', 96, 84, cols, (g, _n, i) => antHead(g, PAL[i].hex, 96, 84));
  sheet(s, 'tile', TILE_W, TILE_H, [...cols, 'mys'], (g, n) => tile(g, n === 'mys' ? null : PAL[+n].hex));
  sheet(s, 'pod', POD, POD, [...cols, 'empty', 'stuck'], (g, n) => n === 'empty' ? podEmpty(g) : n === 'stuck' ? podStuck(g) : pod(g, PAL[+n].hex));
  const icons = ['grid', 'restart', 'play', 'next', 'back', 'close', 'lock', 'sound', 'mute', 'chamber', 'grab', 'recall', 'hourglass', 'check', 'speed'];
  sheet(s, 'icon', ICON, ICON, [...icons, 'star', 'star_off'], (g, n) => n.startsWith('star') ? star(g, n === 'star') : icon(g, n));
  // particles and effects
  sheet(s, 'fx', 64, 64, ['px', 'spark', 'glow', 'conf', 'ring', 'dust'], (g, n) => {
    const c = 32;
    if (n === 'px') { g.fillStyle = '#fff'; rr(g, 20, 20, 24, 24, 5); g.fill(); }
    if (n === 'spark') { g.fillStyle = '#fff'; g.beginPath(); for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4, q = k % 2 ? 6 : 28; g.lineTo(c + Math.cos(a) * q, c + Math.sin(a) * q); } g.closePath(); g.fill(); }
    if (n === 'glow') { const rg = g.createRadialGradient(c, c, 0, c, c, 32); rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = rg; g.fillRect(0, 0, 64, 64); }
    if (n === 'conf') { g.fillStyle = '#fff'; g.fillRect(24, 14, 16, 36); }
    if (n === 'ring') { g.strokeStyle = '#fff'; g.lineWidth = 5; ell(g, c, c, 26, 26); g.stroke(); }
    if (n === 'dust') { const rg = g.createRadialGradient(c, c, 0, c, c, 30); rg.addColorStop(0, 'rgba(210,170,120,0.9)'); rg.addColorStop(1, 'rgba(210,170,120,0)'); g.fillStyle = rg; g.fillRect(0, 0, 64, 64); }
  });
  // sunburst behind the win card
  {
    const S = 512, c = S / 2, [cv, g] = makeCanvas(S, S);
    const rg = g.createRadialGradient(c, c, 10, c, c, c);
    rg.addColorStop(0, 'rgba(255,255,255,0.9)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      g.beginPath(); g.moveTo(c, c); g.arc(c, c, c, a, a + Math.PI / 16); g.closePath();
      g.fillStyle = rg; g.fill();
    }
    if (s.textures.exists('burst')) s.textures.remove('burst');
    s.textures.addCanvas('burst', cv);
  }
}

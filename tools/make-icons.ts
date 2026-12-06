// Draws the app icon, adaptive-icon layers and splash screens straight into the
// Android project's res/ folders: a voxel strawberry and a cheerful ant on a
// gingham picnic blanket. Run: npx tsx tools/make-icons.ts
import { deflateSync } from 'node:zlib';
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { FOODS } from '../src/art/foods';
import { PAL, shadeNum, hexNum } from '../src/core/palette';

type RGBA = [number, number, number, number];
const RES = 'android/app/src/main/res';
const rgb = (n: number): RGBA => [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
const over = (d: RGBA, s: RGBA): RGBA => {
  const a = s[3] / 255, b = d[3] / 255, o = a + b * (1 - a);
  if (o <= 0) return [0, 0, 0, 0];
  return [0, 1, 2].map(k => (s[k] * a + d[k] * b * (1 - a)) / o).concat(o * 255) as RGBA;
};
const hyp = Math.hypot;

// ---- layers, in unit coordinates (0..1)
const gingham = (u: number, v: number): RGBA => {
  let c: RGBA = rgb(0xfff6ea);
  const p = 1 / 5.5;
  if (Math.floor(u / p) % 2 === 0) c = over(c, [218, 62, 72, 110]);
  if (Math.floor(v / p) % 2 === 0) c = over(c, [218, 62, 72, 110]);
  return c;
};
const soil = (u: number, v: number): RGBA => {
  const t = Math.min(1, Math.max(0, v));
  return [Math.round(0x5b + (0x2b - 0x5b) * t), Math.round(0x37 + (0x1a - 0x37) * t), Math.round(0x20 + (0x10 - 0x20) * t), 255];
};

const art = FOODS[2].art(); // strawberry
const cellAt = (cx: number, cy: number) => (cx < 0 || cy < 0 || cx >= art.w || cy >= art.h ? -1 : art.a[cy * art.w + cx]);
/** Strawberry voxels plus an ant, in a box centred on (0.5, 0.5) of size 1. */
const ANT_PATH = [-1, 1].map(side => Array.from({ length: 9 }, (_, k) => { const t = k / 8; return [0.74 + side * (0.05 + 0.08 * t), 0.73 - 0.12 - 0.14 * Math.sin(t * 1.4)]; }));
const segD = (u: number, v: number, a: number[], b: number[]) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((u - a[0]) * dx + (v - a[1]) * dy) / (dx * dx + dy * dy)));
  return hyp(u - a[0] - t * dx, v - a[1] - t * dy);
};
function content(u: number, v: number): RGBA {
  let out: RGBA = [0, 0, 0, 0];
  if (u < -0.02 || u > 1.02 || v < -0.02 || v > 1.02) return out;
  // strawberry
  const S = 0.78 / art.h, x0 = 0.43 - (art.w * S) / 2, y0 = 0.47 - (art.h * S) / 2;
  const gx = (u - x0) / S, gy = (v - y0) / S, cx = Math.floor(gx), cy = Math.floor(gy), fx = gx - cx, fy = gy - cy;
  // soft shadow
  const sx = Math.floor(gx - 0.5), sy = Math.floor(gy - 0.9);
  if (cellAt(sx, sy) >= 0 && cellAt(cx, cy) < 0) out = over(out, [40, 10, 10, 70]);
  const c = cellAt(cx, cy);
  if (c >= 0) {
    const hex = PAL[c].hex, b = 0.1;
    let f = 0;
    if (fy < b) f = 0.16; else if (fx < b) f = 0.08; else if (fx > 1 - b) f = -0.07; else if (fy > 1 - b) f = -0.13;
    out = over(out, rgb(f ? shadeNum(hex, f) : hexNum(hex)));
  } else if (cellAt(cx, cy - 1) >= 0 && fy < 0.32) {
    out = over(out, rgb(shadeNum(PAL[cellAt(cx, cy - 1)].hex, -0.5)));
  }
  // ant head peeking in from the lower right
  const hx = 0.74, hy = 0.73, R = 0.15, line = rgb(0x3a0c12), red = 0xe8384c;
  if (u < 0.5 || v < 0.38) return out;
  for (const path of ANT_PATH) {
    // antennae ending in knobs
    for (let k = 0; k < path.length - 1; k++) if (segD(u, v, path[k], path[k + 1]) < 0.016) { out = over(out, line); break; }
    const e = path[path.length - 1];
    if (hyp(u - e[0], v - e[1]) < 0.026) out = over(out, line);
  }
  const d = hyp((u - hx) / 1.08, v - hy);
  if (d < R + 0.018) out = over(out, line);
  if (d < R) {
    const lit = Math.max(0, 1 - hyp(u - (hx - 0.05), v - (hy - 0.06)) / R);
    out = over(out, rgb(shadeNum('#e8384c', lit * 0.45 - 0.05)));
    void red;
    for (const side of [-1, 1]) {
      const ex = hx + side * 0.055, ey = hy - 0.01;
      if (hyp((u - ex) / 0.9, v - ey) < 0.042) out = over(out, [255, 255, 255, 255]);
      if (hyp(u - (ex - 0.006), v - (ey + 0.006)) < 0.021) out = over(out, rgb(0x1a1010));
      if (hyp(u - (ex - 0.014), v - (ey - 0.008)) < 0.007) out = over(out, [255, 255, 255, 255]);
      if (hyp((u - (hx + side * 0.1)) / 1.6, v - (hy + 0.05)) < 0.018) out = over(out, [255, 170, 170, 160]);
    }
    const sm = hyp(u - hx, v - (hy + 0.035));
    if (sm > 0.03 && sm < 0.042 && v > hy + 0.045) out = over(out, line);
  }
  return out;
}

function render(w: number, h: number, px: (u: number, v: number) => RGBA): Buffer {
  const buf = Buffer.alloc(w * h * 4), SS = w * h > 400000 ? 2 : 3;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const acc = [0, 0, 0, 0];
    for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) {
      const p = px((x + (i + 0.5) / SS) / w, (y + (j + 0.5) / SS) / h);
      const a = p[3] / 255;
      acc[0] += p[0] * a; acc[1] += p[1] * a; acc[2] += p[2] * a; acc[3] += a;
    }
    const o = (y * w + x) * 4, n = SS * SS;
    buf[o + 3] = Math.round((acc[3] / n) * 255);
    for (let k = 0; k < 3; k++) buf[o + k] = acc[3] > 0 ? Math.round(acc[k] / acc[3]) : 0;
  }
  return buf;
}
const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc = (b: Buffer) => { let c = -1; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (t: string, d: Buffer) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
function png(path: string, w: number, h: number, px: (u: number, v: number) => RGBA) {
  const rgba = render(w, h, px), raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  writeFileSync(path, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
}

const inRound = (u: number, v: number, r: number) => { const dx = Math.max(Math.abs(u - 0.5) - (0.5 - r), 0), dy = Math.max(Math.abs(v - 0.5) - (0.5 - r), 0); return hyp(dx, dy) <= r; };
const scaled = (s: number) => (u: number, v: number) => content(0.5 + (u - 0.5) / s, 0.5 + (v - 0.5) / s);

const dens: [string, number][] = [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]];
const ONLY = process.argv[2];
if (ONLY !== 'splash') for (const [d, k] of dens) {
  const s = Math.round(48 * k), f = Math.round(108 * k), dir = `${RES}/mipmap-${d}`;
  const legacy = (round: boolean) => (u: number, v: number): RGBA => {
    if (round ? hyp(u - 0.5, v - 0.5) > 0.5 : !inRound(u, v, 0.2)) return [0, 0, 0, 0];
    return over(gingham(u, v), scaled(0.92)(u, v));
  };
  png(`${dir}/ic_launcher.png`, s, s, legacy(false));
  png(`${dir}/ic_launcher_round.png`, s, s, legacy(true));
  png(`${dir}/ic_launcher_foreground.png`, f, f, scaled(0.62));
  png(`${dir}/ic_launcher_background.png`, f, f, gingham);
  console.log('icons', d);
}
writeFileSync(`${RES}/mipmap-anydpi-v26/ic_launcher.xml`, `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`);
if (existsSync(`${RES}/mipmap-anydpi-v26/ic_launcher_round.xml`)) writeFileSync(`${RES}/mipmap-anydpi-v26/ic_launcher_round.xml`, readFileSync(`${RES}/mipmap-anydpi-v26/ic_launcher.xml`));

// splash screens: the same picture on dark soil
const splash = (w: number, h: number) => (u: number, v: number): RGBA => {
  const m = Math.min(w, h) * 0.42, cu = 0.5 + ((u - 0.5) * w) / m, cv = 0.5 + ((v - 0.5) * h) / m;
  return over(soil(u, v), content(cu, cv));
};
const sp: [string, number, number][] = [['drawable', 480, 320], ['drawable-land-mdpi', 480, 320], ['drawable-land-hdpi', 800, 480], ['drawable-land-xhdpi', 1280, 720],
  ['drawable-land-xxhdpi', 1600, 960], ['drawable-land-xxxhdpi', 1920, 1280], ['drawable-port-mdpi', 320, 480], ['drawable-port-hdpi', 480, 800],
  ['drawable-port-xhdpi', 720, 1280], ['drawable-port-xxhdpi', 960, 1600], ['drawable-port-xxxhdpi', 1280, 1920]];
for (const [d, w, h] of sp) { png(`${RES}/${d}/splash.png`, w, h, splash(w, h)); }
console.log('splash screens done');
// a preview of the icon for checking
png('icon-preview.png', 256, 256, (u, v) => (inRound(u, v, 0.2) ? over(gingham(u, v), scaled(0.92)(u, v)) : [40, 40, 40, 255]));

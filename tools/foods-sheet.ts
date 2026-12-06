// Renders every food into one PNG contact sheet (for checking the art).
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { FOODS as ALL } from '../src/art/foods';
// optional 4th arg: comma list of 1-based indices/ranges, e.g. 4,31-35
const pick = process.argv[4] ? process.argv[4].split(',').flatMap(r => { const [a, b = a] = r.split('-').map(Number); return Array.from({ length: b - a + 1 }, (_, k) => a + k); }) : null;
const FOODS = pick ? pick.map(n => ALL[n - 1]) : ALL;
import { PAL, hexNum } from '../src/core/palette';
const S = +(process.argv[3] || 5), COLS = Math.min(10, (process.argv[4] ? 6 : 10)), CW = 38 * S, CH = 38 * S;
const W = COLS * CW, H = Math.ceil(FOODS.length / COLS) * CH;
const px = Buffer.alloc(W * H * 3, 0xf4);
FOODS.forEach((f, i) => {
  const a = f.art(), ox = (i % COLS) * CW + Math.floor(((38 - a.w) * S) / 2), oy = Math.floor(i / COLS) * CH + Math.floor(((38 - a.h) * S) / 2);
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
    const c = a.a[y * a.w + x]; if (c < 0) continue;
    const v = hexNum(PAL[c].hex);
    for (let dy = 0; dy < S; dy++) for (let dx = 0; dx < S; dx++) {
      const edge = dx === S - 1 || dy === S - 1;
      const o = ((oy + y * S + dy) * W + ox + x * S + dx) * 3;
      const m = edge ? 0.85 : 1;
      px[o] = ((v >> 16) & 255) * m; px[o + 1] = ((v >> 8) & 255) * m; px[o + 2] = (v & 255) * m;
    }
  }
});
const crc = (b: Buffer) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
const chunk = (t: string, d: Buffer) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
const raw = Buffer.alloc((W * 3 + 1) * H);
for (let y = 0; y < H; y++) px.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3);
const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 2;
writeFileSync(process.argv[2] || 'foods.png', Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
console.log('ok', W, H);

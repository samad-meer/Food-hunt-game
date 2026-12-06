import { FOODS } from '../src/art/foods';
import { PAL } from '../src/core/palette';
const only = process.argv[2] ? process.argv[2].split(',').map(Number) : null;
FOODS.forEach((f, i) => {
  if (only && !only.includes(i + 1)) return;
  const a = f.art();
  const cnt: Record<string, number> = {};
  let s = '';
  for (let y = 0; y < a.h; y++) {
    for (let x = 0; x < a.w; x++) { const c = a.a[y * a.w + x]; const k = c < 0 ? '.' : PAL[c].k; s += k; if (c >= 0) cnt[k] = (cnt[k] || 0) + 1; }
    s += '\n';
  }
  const tot = Object.values(cnt).reduce((p, q) => p + q, 0);
  console.log(`#${i + 1} ${f.name} ${a.w}x${a.h} blocks=${tot} colors=${Object.keys(cnt).length} ${JSON.stringify(cnt)}`);
  console.log(s);
});

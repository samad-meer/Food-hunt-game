import { LEVELS, base, makeCols } from '../src/core/levels';
import { jamRate, solve } from '../src/core/solver';
const n = +process.argv[2], i = n - 1, d = LEVELS[i], { b } = base(i), T0 = d.tiles;
for (const [slots, tm] of [[5, 1], [5, 1.5], [4, 1], [4, 1.5]]) {
  d.slots = slots; d.tiles = Math.round(T0 * tm);
  const c: { sm: number; rj: number; tr: number }[] = [];
  for (let tr = 0; tr < 300; tr++) {
    const cols = makeCols(i, i * 1013 + tr * 7919 + 1, d.noise * (0.5 + (tr % 10) * 0.5));
    c.push({ sm: jamRate(b, cols, d.slots, 40, tr, true), rj: jamRate(b, cols, d.slots, 40, tr), tr });
  }
  c.sort((p, q) => q.sm - p.sm);
  let found = 0; const out: string[] = [];
  for (const x of c) {
    const cols = makeCols(i, i * 1013 + x.tr * 7919 + 1, d.noise * (0.5 + (x.tr % 10) * 0.5));
    if (solve(b, cols, d.slots, 20000)) { out.push(`${x.sm.toFixed(2)}/${x.rj.toFixed(2)}`); if (++found >= 5) break; }
  }
  const med = c[150].sm;
  console.log(`#${n} slots ${slots} tiles ${d.tiles}: median smart ${med.toFixed(2)} | top solvable smart/random: ${out.join(' ')}`);
}

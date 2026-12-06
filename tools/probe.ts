import { LEVELS, base, makeCols } from '../src/core/levels';
import { jamRate, solve } from '../src/core/solver';
for (const n of process.argv.slice(2).map(Number)) {
  const i = n - 1, d = LEVELS[i], { b } = base(i);
  const rows: string[] = [];
  for (const mul of [0.25, 0.5, 1, 2, 3, 5]) {
    let s = 0, R = 0, S = 0, k = 0;
    for (let tr = 0; tr < 12; tr++) {
      const cols = makeCols(i, i * 1013 + tr * 7919 + 1, d.noise * mul);
      const ok = solve(b, cols, d.slots, 20000); if (!ok) continue;
      s++; R += jamRate(b, cols, d.slots, 100, tr); S += jamRate(b, cols, d.slots, 100, tr, true); k++;
    }
    rows.push(`noise x${mul}: solvable ${s}/12 random ${(R / (k || 1)).toFixed(2)} smart ${(S / (k || 1)).toFixed(2)}`);
  }
  console.log(`#${n} ${d.name} noise ${d.noise.toFixed(1)}\n  ` + rows.join('\n  '));
}

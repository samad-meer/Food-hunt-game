// Plays every level through the real-time Session (ants, timing and all).
// "careful" bot: waits for the nest to settle, then re-solves from the live state.
// "greedy" bot: taps reachable colours first as soon as a chamber is free.
import { LEVELS, loadLevel } from '../src/core/levels';
import { Session } from '../src/core/session';
import { solvePath } from '../src/core/solver';
import { rng32 } from '../src/core/rng';

const only = process.argv[2] ? process.argv[2].split('-').map(Number) : [1, LEVELS.length];
const DT = 1 / 30;
let fails = 0;
for (let i = only[0] - 1; i < (only[1] ?? only[0]); i++) {
  const L = loadLevel(i);
  // careful
  const S = new Session(L);
  let note = '';
  while (!S.over && S.time < 1500) {
    if (S.settled()) {
      const path = solvePath(S.b, S.cols.map(c => c.slice()), S.dock.length, 60000, S.dock.filter(d => !!d).map(d => ({ c: d!.c, n: d!.n })));
      if (!path) { note = 'no path from live state'; break; }
      if (path.length) { const code = S.tapTile(path[0][0], 0); if (code !== 'ok') { note = 'tap ' + code; break; } }
    }
    S.update(DT);
  }
  // greedy real-time players
  let gj = 0; const N = 20;
  for (let k = 0; k < N; k++) {
    const r = rng32(k + 1), G = new Session(L);
    while (!G.over && G.time < 1500) {
      if (G.canTap()) {
        const f = G.free(), moves: number[] = [];
        G.cols.forEach((c, j) => { const t = c[0]; if (t && (t.link ? G.partner(j, t) >= 0 && f >= 2 : f >= 1)) moves.push(j); });
        const good = moves.filter(j => G.b.pick(G.cols[j][0].c) >= 0 || G.ants.some(a => a.c === G.cols[j][0].c));
        const pick = (good.length ? good : moves)[(r() * (good.length || moves.length)) | 0];
        if (good.length || G.settled()) G.tapTile(pick, 0);
      }
      G.update(DT);
    }
    if (G.over === 'fail') gj++;
  }
  const ok = S.over === 'win';
  if (!ok) fails++;
  const d = LEVELS[i];
  console.log(`${String(d.n).padStart(2)} ${d.name.padEnd(18)} careful: ${ok ? 'WIN ' : 'FAIL'} ${S.time.toFixed(0).padStart(4)}s ${String(S.taps).padStart(2)} taps ${note.padEnd(10)} | greedy real-time jam ${(gj / N).toFixed(2)} (offline ${L.jam.toFixed(2)})`);
}
console.log(fails ? `${fails} level(s) not won by the careful bot` : 'all levels won by the careful bot');

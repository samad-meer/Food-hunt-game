// Offline level tuner. Usage:
//   tsx tools/gen-levels.ts 1-50 [tries]   -> writes .gen/<range>.json
//   tsx tools/gen-levels.ts merge          -> merges .gen/*.json into src/data/levels.json
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { LEVELS, base, generate, pack, type Baked, type Level } from '../src/core/levels';
import { Session } from '../src/core/session';
import { solvePath, type Tile } from '../src/core/solver';

/** Accept a deal only if a bot that re-plans after every settle wins it in real time (ants, timing and all). */
function winsRealTime(i: number, cols: Tile[][]): boolean {
  // test the deal exactly as the game will load it: baked tiles keep no peel-layer hint (t = 0)
  const bs = base(i), plain = cols.map(col => col.map(t => ({ ...t, t: 0 })));
  const L: Level = { i, def: LEVELS[i], base: bs, cols: plain, jam: 0, total: bs.b.left, baked: true };
  const S = new Session(L);
  while (!S.over && S.time < 1500) {
    if (S.settled()) {
      const path = solvePath(S.b, S.cols.map(c => c.slice()), S.dock.length, 60000, S.dock.filter(d => !!d).map(d => ({ c: d!.c, n: d!.n })));
      if (!path) return false;
      if (path.length && S.tapTile(path[0][0], 0) !== 'ok') return false;
    }
    S.update(1 / 30);
  }
  return S.over === 'win';
}

const OUT = 'src/data/levels.json', GEN = '.gen';
const arg = process.argv[2] || '1-50';
if (arg === 'merge') {
  const all: (Baked | null)[] = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : [];
  for (const f of readdirSync(GEN)) {
    const part: Record<string, Baked> = JSON.parse(readFileSync(`${GEN}/${f}`, 'utf8'));
    for (const [k, v] of Object.entries(part)) all[+k] = v;
  }
  for (let i = 0; i < LEVELS.length; i++) all[i] ??= null;
  writeFileSync(OUT, '[\n' + all.map(v => JSON.stringify(v)).join(',\n') + '\n]\n');
  console.log('merged', all.filter(Boolean).length, 'levels into', OUT);
  process.exit(0);
}
const [a, z] = arg.split('-').map(Number), tries = +(process.argv[3] || 400);
mkdirSync(GEN, { recursive: true });
const res: Record<number, Baked> = {};
for (let i = a - 1; i < (z || a); i++) {
  const d = LEVELS[i], t0 = Date.now(), g = generate(i, { tries, plays: 160, limit: 40000, accept: cols => winsRealTime(i, cols) });
  res[i] = pack(i, g);
  const nt = g.cols.reduce((s, c) => s + c.length, 0), mys = g.cols.flat().filter(t => t.mys).length;
  console.log(`${String(d.n).padStart(2)} ${d.name.padEnd(18)} ${d.tag.padEnd(10)} blocks ${String(base(i).b.left).padStart(3)} tiles ${String(nt).padStart(2)} mys ${String(mys).padStart(2)} slots ${d.slots} target ${d.target.toFixed(2)}/${d.careful.toFixed(2)} smart-jam ${g.jam.toFixed(2)} careful-jam ${g.careful.toFixed(2)} random-jam ${g.rand.toFixed(2)} ${g.solved ? 'solved' : 'NOT SOLVED'} tries ${g.tries} ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  writeFileSync(`${GEN}/${arg}.json`, JSON.stringify(res));
}

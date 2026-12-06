// Screen layout in CSS pixels. Above ground: the picnic blanket and the plate
// with the food. Below ground: the nest's chambers (dock), the pantry (supply
// stacks) and the booster stones.

export interface Lay {
  W: number; H: number; cx0: number; cw: number;
  hudY: number; hudH: number;
  progY: number;
  topY: number;                 // top of the area the plate may use
  cs: number; bx: number; by: number; PW: number; PH: number;
  holeX: number; holeY: number; groundY: number;
  dockY: number; dockH: number; pod: number; podGap: number;
  supY: number; supH: number; colW: number; tileW: number; tileH: number; rowH: number; R: number;
  boostY: number; boostH: number; boost: number;   // boost = diameter of a booster stone
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** Tiles shown per pantry stack: the front one and the one behind it. */
export const SHOW_ROWS = 2;

export function layout(W: number, H: number, PW: number, PH: number, nx: number, ny: number): Lay {
  const cw = Math.min(W, 500), cx0 = (W - cw) / 2;
  const hudY = 8, hudH = 46, progY = hudY + hudH + 6, topY = progY + 22;
  // Everything below ground is kept compact: each pixel saved here goes to the
  // plate, and most foods are sized by the height left above ground.
  const boost = 46, boostH = boost + 19, boostY = H - boostH - 6;   // stone + its label
  const R = SHOW_ROWS;
  const colW = (cw - 28 - 30) / 4, tileW = colW, tileH = clamp(colW * 0.58, 36, 56), rowH = tileH + 7;
  const supH = R * rowH + 26, supY = boostY - supH - 2;
  // three chambers (four with the booster): sized so four still fit the tunnel
  const pod = clamp((cw - 40) / 6, 44, 66), podGap = clamp(pod * 0.3, 10, 20), dockH = pod + 18, dockY = supY - dockH - 8;
  const groundY = dockY - 14, holeY = groundY - 3;
  const cs = Math.min((cw - 10) / PW, (holeY - topY) / ny, 26);
  const by = holeY - ny * cs, bx = cx0 + (cw - PW * cs) / 2;
  return {
    W, H, cx0, cw, hudY, hudH, progY, topY, cs, bx, by, PW, PH, holeX: bx + nx * cs, holeY, groundY,
    dockY, dockH, pod, podGap, supY, supH, colW, tileW, tileH, rowH, R, boostY, boostH, boost,
  };
}

/** Centre of chamber i of n. */
export function podPos(L: Lay, i: number, n: number) {
  const w = n * L.pod + (n - 1) * L.podGap;
  return { x: L.W / 2 - w / 2 + L.pod / 2 + i * (L.pod + L.podGap), y: L.dockY + L.dockH / 2 + 1 };
}
/** Centre of the tile in stack k, row r (row 0 is the front, nearest the chambers). */
export function tilePos(L: Lay, k: number, r: number) {
  return { x: L.cx0 + 14 + L.colW / 2 + k * (L.colW + 10), y: L.supY + 8 + L.tileH / 2 + r * L.rowH };
}

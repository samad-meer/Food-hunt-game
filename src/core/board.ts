// The food on the plate as a grid of colour indices (-1 = empty), padded with a
// margin the ants walk in. "out" marks empty cells connected to the outside:
// a block is reachable (exposed) only if it touches one of those.
export class Board {
  W: number; H: number;
  cells: Int8Array; out: Uint8Array; claim: Uint8Array;
  left = 0;
  byColor: number[][] = [];   // block indices per colour, nearest to the nest first
  start: number[] = [];       // per colour, index of the first block that may still exist

  constructor(W: number, H: number) {
    this.W = W; this.H = H;
    this.cells = new Int8Array(W * H).fill(-1);
    this.out = new Uint8Array(W * H);
    this.claim = new Uint8Array(W * H);
  }

  clone(): Board {
    const b = Object.create(Board.prototype) as Board;
    b.W = this.W; b.H = this.H;
    b.cells = this.cells.slice(); b.out = this.out.slice(); b.claim = this.claim.slice();
    b.left = this.left; b.byColor = this.byColor; b.start = this.start.slice();
    return b;
  }

  /** Spread "outside" from cell i through every connected empty cell. */
  fill(i: number) {
    const { W, H, out: o, cells: c } = this, st = [i];
    o[i] = 1;
    while (st.length) {
      const j = st.pop()!, x = j % W, y = (j / W) | 0;
      if (x > 0 && !o[j - 1] && c[j - 1] < 0) { o[j - 1] = 1; st.push(j - 1); }
      if (x < W - 1 && !o[j + 1] && c[j + 1] < 0) { o[j + 1] = 1; st.push(j + 1); }
      if (y > 0 && !o[j - W] && c[j - W] < 0) { o[j - W] = 1; st.push(j - W); }
      if (y < H - 1 && !o[j + W] && c[j + W] < 0) { o[j + W] = 1; st.push(j + W); }
    }
  }
  initOut() { this.out.fill(0); this.fill(0); }

  exposed(i: number): boolean {
    const o = this.out, W = this.W;
    return !!(o[i - 1] || o[i + 1] || o[i - W] || o[i + W]);
  }

  /** Nearest exposed, unclaimed block of colour c, or -1. */
  pick(c: number): number {
    const L = this.byColor[c];
    if (!L) return -1;
    let s = this.start[c];
    while (s < L.length && this.cells[L[s]] < 0) s++;
    this.start[c] = s;
    for (let k = s; k < L.length; k++) {
      const i = L[k];
      if (this.cells[i] >= 0 && !this.claim[i] && this.exposed(i)) return i;
    }
    return -1;
  }

  remove(i: number) {
    const ex = this.exposed(i);
    this.cells[i] = -1; this.claim[i] = 0; this.left--;
    if (ex) this.fill(i);
  }
}

/** Small seeded PRNG (mulberry32) so level generation is repeatable. */
export const rng32 = (seed: number) => {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** Integer hash of a grid cell, for sprinkles, speckles and other scattered detail. */
export const hash2 = (a: number, b: number) => (((a * 73856093) ^ (b * 19349663)) >>> 0);

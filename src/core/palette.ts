// Shared colour palette. Every food is drawn from these swatches, and every
// ant colony and tile is one of them. `ink` is the text colour that reads on it.
export interface Swatch { k: string; name: string; hex: string; ink: string }

export const PAL: Swatch[] = [
  { k: 'K', name: 'Dark', hex: '#2f2b3a', ink: '#ffffff' },
  { k: 'R', name: 'Red', hex: '#e8384c', ink: '#ffffff' },
  { k: 'G', name: 'Green', hex: '#3d9f4a', ink: '#ffffff' },
  { k: 'L', name: 'Mint', hex: '#a6e3a0', ink: '#24160d' },
  { k: 'Y', name: 'Yellow', hex: '#ffd23f', ink: '#24160d' },
  { k: 'P', name: 'Pink', hex: '#ff8dc4', ink: '#24160d' },
  { k: 'B', name: 'Blue', hex: '#3d9bff', ink: '#ffffff' },
  { k: 'T', name: 'Tan', hex: '#e4a564', ink: '#24160d' },
  { k: 'O', name: 'Orange', hex: '#f39a2e', ink: '#24160d' },
  { k: 'M', name: 'Caramel', hex: '#a8683c', ink: '#ffffff' },
  { k: 'W', name: 'Cream', hex: '#fffaf0', ink: '#24160d' },
  { k: 'C', name: 'Chocolate', hex: '#6b3a1f', ink: '#ffffff' },
  { k: 'V', name: 'Purple', hex: '#8d4fd6', ink: '#ffffff' },
  { k: 'A', name: 'Peach', hex: '#ffb48a', ink: '#24160d' },
  { k: 'S', name: 'Grey', hex: '#a9b5bf', ink: '#24160d' },
  { k: 'U', name: 'Sky', hex: '#8fd3ff', ink: '#24160d' },
  { k: 'N', name: 'Lime', hex: '#a3d63a', ink: '#24160d' },
  { k: 'D', name: 'Crimson', hex: '#a3203f', ink: '#ffffff' },
  { k: 'E', name: 'Butter', hex: '#fff08a', ink: '#24160d' },
  { k: 'F', name: 'Forest', hex: '#23663a', ink: '#ffffff' },
  { k: 'H', name: 'Rose', hex: '#d94f86', ink: '#ffffff' },
  { k: 'J', name: 'Plum', hex: '#5b2b8f', ink: '#ffffff' },
  { k: 'Z', name: 'Navy', hex: '#22509e', ink: '#ffffff' },
  { k: 'Q', name: 'Mustard', hex: '#d6a312', ink: '#24160d' },
];

export const CI: Record<string, number> = {};
PAL.forEach((p, i) => { CI[p.k] = i; });

/** Mix a colour toward white (f > 0) or black (f < 0). */
export function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16), t = f > 0 ? 255 : 0, k = Math.abs(f);
  const m = (v: number) => Math.round(v + (t - v) * k);
  return `rgb(${m(n >> 16)},${m((n >> 8) & 255)},${m(n & 255)})`;
}
export function shadeNum(hex: string, f: number): number {
  const n = parseInt(hex.slice(1), 16), t = f > 0 ? 255 : 0, k = Math.abs(f);
  const m = (v: number) => Math.round(v + (t - v) * k);
  return (m(n >> 16) << 16) | (m((n >> 8) & 255) << 8) | m(n & 255);
}
export const hexNum = (hex: string) => parseInt(hex.slice(1), 16);

import Phaser from 'phaser';

/** Device pixel ratio the game renders at. Scenes lay out in CSS pixels and zoom their camera by this. */
export const DPR = Math.min(Math.max(window.devicePixelRatio || 1, 1), 3);
export const FONT = 'Fredoka, "Trebuchet MS", system-ui, sans-serif';

export const C = {
  soil: 0x2b1a10, soilMid: 0x4a2e1c, soilLight: 0x6b4429,
  cream: 0xfff4dc, creamDark: 0xe9d3a6, ink: 0x3b2414,
  green: 0x5cc451, greenDark: 0x3a8f34,
  orange: 0xff9f1c, orangeDark: 0xc96f00,
  red: 0xe8384c, redDark: 0xa3203f,
  blue: 0x3d9bff, blueDark: 0x1f63b8,
  purple: 0x8d4fd6, purpleDark: 0x5c2c99,
  gold: 0xffd23f, grey: 0x9a8f86, greyDark: 0x6b625b,
};
export const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

type TextOpts = { color?: string; stroke?: string; strokeThickness?: number; weight?: string; align?: string; wrap?: number; shadow?: boolean };
export function txt(s: Phaser.Scene, x: number, y: number, str: string, size: number, o: TextOpts = {}): Phaser.GameObjects.Text {
  const t = s.add.text(x, y, str, {
    fontFamily: FONT, fontSize: `${Math.round(size)}px`, fontStyle: o.weight ?? '600',
    color: o.color ?? '#ffffff', align: o.align ?? 'center',
    stroke: o.stroke, strokeThickness: o.strokeThickness ?? (o.stroke ? Math.max(2, size / 7) : 0),
    wordWrap: o.wrap ? { width: o.wrap, useAdvancedWrap: true } : undefined,
    resolution: DPR,
  }).setOrigin(0.5);
  if (o.shadow) t.setShadow(0, Math.max(1, size / 14), 'rgba(0,0,0,0.35)', 0, true, true);
  return t;
}

import Phaser from 'phaser';
import { C, txt } from './theme';
import { sfx } from '../sfx';

export interface Btn {
  c: Phaser.GameObjects.Container;
  label?: Phaser.GameObjects.Text;
  icon?: Phaser.GameObjects.Image;
  setEnabled(on: boolean): void;
  setColors(face: number, dark: number): void;
}
export interface BtnOpts {
  label?: string; icon?: string; size?: number; color?: number; dark?: number; text?: string;
  radius?: number; onClick: () => void; iconTint?: number; iconScale?: number; silent?: boolean;
}

/** A chunky 3D button: a face over a darker base that sinks when pressed. */
export function button(s: Phaser.Scene, x: number, y: number, w: number, h: number, o: BtnOpts): Btn {
  const c = s.add.container(x, y), g = s.add.graphics();
  let face = o.color ?? C.green, dark = o.dark ?? C.greenDark, enabled = true, pressed = false;
  const r = o.radius ?? Math.min(h / 2, 16), d = Math.max(3, h * 0.09);
  const draw = () => {
    g.clear();
    const off = pressed ? d * 0.7 : 0, f = enabled ? face : C.grey, k = enabled ? dark : C.greyDark;
    g.fillStyle(0x000000, 0.25); g.fillRoundedRect(-w / 2, -h / 2 + d + 2, w, h, r);
    g.fillStyle(k, 1); g.fillRoundedRect(-w / 2, -h / 2 + d, w, h, r);
    g.fillStyle(f, 1); g.fillRoundedRect(-w / 2, -h / 2 + off, w, h, r);
    g.fillStyle(0xffffff, 0.22); g.fillRoundedRect(-w / 2 + 5, -h / 2 + off + 3, w - 10, h * 0.38, Math.max(2, r - 4));
    g.lineStyle(2, k, 0.9); g.strokeRoundedRect(-w / 2, -h / 2 + off, w, h, r);
    inner.y = off;
  };
  const inner = s.add.container(0, 0);
  c.add([g, inner]);
  const out: Btn = { c, setEnabled: v => { enabled = v; draw(); c.setAlpha(v ? 1 : 0.75); }, setColors: (f, k) => { face = f; dark = k; draw(); } };
  const size = o.size ?? Math.min(22, h * 0.42);
  if (o.icon) {
    const isz = h * (o.iconScale ?? 0.56);
    out.icon = s.add.image(o.label ? -w / 2 + isz * 0.5 + 12 : 0, 0, 'icon', o.icon).setDisplaySize(isz, isz).setTint(o.iconTint ?? 0xffffff);
    inner.add(out.icon);
  }
  if (o.label) {
    out.label = txt(s, o.icon ? h * 0.28 : 0, -1, o.label, size, { color: o.text ?? '#ffffff', weight: '700', shadow: !o.text });
    inner.add(out.label);
  }
  draw();
  const zone = s.add.zone(0, d / 2, w, h + d).setInteractive({ useHandCursor: true });
  c.add(zone);
  zone.on('pointerdown', () => { if (!enabled) return; pressed = true; draw(); });
  zone.on('pointerout', () => { if (pressed) { pressed = false; draw(); } });
  zone.on('pointerup', () => {
    if (!pressed) return;
    pressed = false; draw();
    if (!o.silent) sfx.tap();
    o.onClick();
  });
  return out;
}

/** A small rounded label such as "Hard". */
export function chip(s: Phaser.Scene, x: number, y: number, label: string, color: number, size = 13) {
  const t = txt(s, 0, 0, label, size, { weight: '700' });
  const w = t.width + size * 1.3, h = size * 1.75, g = s.add.graphics();
  g.fillStyle(0x000000, 0.25); g.fillRoundedRect(-w / 2, -h / 2 + 2, w, h, h / 2);
  g.fillStyle(color, 1); g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
  g.fillStyle(0xffffff, 0.2); g.fillRoundedRect(-w / 2 + 3, -h / 2 + 2, w - 6, h * 0.4, h / 4);
  return s.add.container(x, y, [g, t]).setSize(w, h);
}

/** Cream card panel used by every dialog. */
export function panel(s: Phaser.Scene, w: number, h: number, ribbon?: number) {
  const g = s.add.graphics();
  g.fillStyle(0x000000, 0.3); g.fillRoundedRect(-w / 2 + 2, -h / 2 + 8, w, h, 26);
  g.fillStyle(0x8a5a35, 1); g.fillRoundedRect(-w / 2, -h / 2, w, h, 26);
  g.fillStyle(C.cream, 1); g.fillRoundedRect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12, 21);
  g.fillStyle(0xffffff, 0.5); g.fillRoundedRect(-w / 2 + 14, -h / 2 + 10, w - 28, 10, 5);
  if (ribbon !== undefined) {
    const rw = Math.min(w * 0.8, 300), rh = 44, y = -h / 2 - 6;
    g.fillStyle(0x000000, 0.25); g.fillRoundedRect(-rw / 2, y - rh / 2 + 4, rw, rh, 14);
    g.fillStyle(ribbon, 1); g.fillRoundedRect(-rw / 2, y - rh / 2, rw, rh, 14);
    g.fillStyle(0xffffff, 0.2); g.fillRoundedRect(-rw / 2 + 6, y - rh / 2 + 4, rw - 12, rh * 0.35, 8);
  }
  return g;
}

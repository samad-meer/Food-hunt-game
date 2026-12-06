import Phaser from 'phaser';
import { LEVELS } from '../core/levels';
import { ensureThumb } from '../gfx/textures';
import { C, DPR, txt } from '../ui/theme';
import { button } from '../ui/widgets';
import { persist, save, totalStars, unlocked } from '../save';
import { sfx } from '../sfx';

/** The menu: 50 food cards in a scrolling grid, with stars and locks. */
export class SelectScene extends Phaser.Scene {
  grid!: Phaser.GameObjects.Container;
  scrollY = 0; minY = 0; topY = 0;
  drag = { on: false, y0: 0, s0: 0, moved: 0, v: 0, ly: 0 };

  constructor() { super('select'); }

  create() {
    this.cameras.main.setOrigin(0, 0).setZoom(DPR);
    this.scrollY = NaN;
    this.build();
    const onResize = () => this.time.delayedCall(30, () => this.build());
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => this.scale.off('resize', onResize));
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => { this.drag = { on: true, y0: p.y / DPR, s0: this.scrollY, moved: 0, v: 0, ly: p.y / DPR }; });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.drag.on || !p.isDown) return;
      const y = p.y / DPR;
      this.drag.moved = Math.max(this.drag.moved, Math.abs(y - this.drag.y0));
      this.drag.v = y - this.drag.ly; this.drag.ly = y;
      if (this.drag.moved > 8) this.setScroll(this.drag.s0 + (y - this.drag.y0));
    });
    this.input.on('pointerup', () => { this.drag.on = false; });
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => this.setScroll(this.scrollY - dy * 0.6));
    (window as unknown as { __fh: unknown }).__fh = { scene: this };
  }

  update() {
    if (!this.drag.on && Math.abs(this.drag.v) > 0.3) { this.setScroll(this.scrollY + this.drag.v); this.drag.v *= 0.92; }
  }

  setScroll(y: number) {
    this.scrollY = Math.max(this.minY, Math.min(0, y));
    if (this.grid) this.grid.y = this.topY + this.scrollY;
  }

  build() {
    this.children.removeAll(true);
    const W = this.scale.width / DPR, H = this.scale.height / DPR, cw = Math.min(W, 520), cx0 = (W - cw) / 2;
    // background: soil with a grass strip on top
    const bg = this.add.graphics();
    bg.fillGradientStyle(0x5b3720, 0x5b3720, 0x2b1a10, 0x2b1a10, 1); bg.fillRect(0, 0, W, H);
    for (let k = 0; k < 140; k++) {
      const x = (k * 97.3) % W, y = (k * 53.7 * 7) % H;
      bg.fillStyle(k % 2 ? 0x000000 : 0xffd9a8, k % 2 ? 0.14 : 0.06); bg.fillEllipse(x, y, 4 + (k % 5), 3 + (k % 3));
    }
    // grid of cards
    const cols = cw > 470 ? 5 : 4, gap = 10, pad = 14, cardW = (cw - 2 * pad - (cols - 1) * gap) / cols, cardH = cardW * 1.22;
    const headH = 150;
    this.topY = headH + 8;
    this.grid = this.add.container(0, this.topY);
    LEVELS.forEach((d, i) => {
      const x = cx0 + pad + (i % cols) * (cardW + gap) + cardW / 2, y = Math.floor(i / cols) * (cardH + gap) + cardH / 2;
      this.grid.add(this.card(i, x, y, cardW, cardH, d.tag));
    });
    const rows = Math.ceil(LEVELS.length / cols), contentH = rows * (cardH + gap) + 30;
    this.minY = Math.min(0, H - this.topY - contentH);
    if (Number.isNaN(this.scrollY)) {
      const r = Math.floor(Math.min(save.last, LEVELS.length - 1) / cols);
      this.scrollY = -(r * (cardH + gap)) + (H - this.topY) / 2 - cardH / 2;
    }
    this.setScroll(this.scrollY);
    // header drawn last so cards scroll underneath it
    const hd = this.add.graphics();
    hd.fillGradientStyle(0x9bd873, 0x9bd873, 0x5da447, 0x5da447, 1); hd.fillRect(0, 0, W, headH);
    for (let x = -4; x < W + 4; x += 6) { hd.fillStyle(x % 12 ? 0x4f9a3d : 0x62b04a, 1); hd.fillTriangle(x - 3, headH - 1, x + 3, headH - 1, x, headH + 7); }
    hd.fillStyle(0x4f9a3d, 1); hd.fillRect(0, headH - 3, W, 3);
    const title = txt(this, W / 2, 50, 'Food Hunt', 44, { weight: '700', stroke: '#6b2e12', strokeThickness: 9 });
    title.setShadow(0, 4, 'rgba(0,0,0,0.35)', 0, true, true);
    this.tweens.add({ targets: title, scale: 1.04, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const ant = this.add.image(W / 2 - title.width / 2 - 26, 46, 'ant', '1_0').setDisplaySize(52, 52).setAngle(-20);
    const ant2 = this.add.image(W / 2 + title.width / 2 + 26, 54, 'ant', '4_1').setDisplaySize(46, 46).setAngle(200);
    this.tweens.add({ targets: [ant, ant2], y: '-=4', duration: 300, yoyo: true, repeat: -1 });
    const stars = totalStars();
    const sc = this.add.container(W / 2, 108);
    const sg = this.add.graphics();
    sg.fillStyle(0x2b1a10, 0.75); sg.fillRoundedRect(-70, -16, 140, 32, 16);
    sc.add([sg, this.add.image(-46, 0, 'icon', 'star').setDisplaySize(28, 28), txt(this, 10, -1, `${stars} / ${LEVELS.length * 3}`, 17, { weight: '700' })]);
    const snd = button(this, cx0 + 34, 108, 44, 40, {
      icon: save.sound ? 'sound' : 'mute', color: C.cream, dark: C.creamDark, iconTint: 0x6b4429,
      onClick: () => { save.sound = !save.sound; persist(); snd.icon!.setFrame(save.sound ? 'sound' : 'mute'); },
    });
    const all = button(this, cx0 + cw - 58, 108, 92, 40, {
      label: save.all ? 'Lock' : 'Unlock all', size: 13, color: save.all ? C.orange : C.cream, dark: save.all ? C.orangeDark : C.creamDark, text: save.all ? '#ffffff' : '#6b4429',
      onClick: () => { save.all = !save.all; persist(); this.build(); },
    });
    void all; void snd;
  }

  card(i: number, x: number, y: number, w: number, h: number, tag: string) {
    const open = unlocked(i), st = save.stars[i] ?? 0, cur = i === save.last;
    const c = this.add.container(x, y), g = this.add.graphics();
    const edge = tag === 'Super hard' ? C.red : tag === 'Hard' ? C.orange : 0x8a5a35;
    g.fillStyle(0x000000, 0.3); g.fillRoundedRect(-w / 2, -h / 2 + 4, w, h, 14);
    g.fillStyle(open ? edge : 0x3a2416, 1); g.fillRoundedRect(-w / 2, -h / 2, w, h, 14);
    g.fillStyle(open ? C.cream : 0x4a2e1c, 1); g.fillRoundedRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8, 11);
    if (cur && open) { g.lineStyle(3, 0xffd23f, 1); g.strokeRoundedRect(-w / 2 - 3, -h / 2 - 3, w + 6, h + 6, 16); }
    c.add(g);
    const key = ensureThumb(this, i), fr = this.textures.getFrame(key), s = Math.min((w * 0.7) / fr.width, (h * 0.46) / fr.height);
    const th = this.add.image(0, -h * 0.06, key).setScale(s);
    if (!open) th.setTint(0x1a0f08).setAlpha(0.55);
    c.add(th);
    const nb = this.add.graphics(), r = Math.max(11, w * 0.14);
    nb.fillStyle(open ? 0x6b4429 : 0x2b1a10, 1); nb.fillCircle(-w / 2 + r + 2, -h / 2 + r + 2, r);
    c.add([nb, txt(this, -w / 2 + r + 2, -h / 2 + r + 1, String(i + 1), r * 1.05, { weight: '700', color: open ? '#ffffff' : '#8a6a50' })]);
    if (tag && open) c.add(txt(this, w / 2 - 8, -h / 2 + 13, tag === 'Hard' ? 'HARD' : 'SUPER', 9, { weight: '700', color: tag === 'Hard' ? '#c96f00' : '#c0263a' }).setOrigin(1, 0.5));
    if (open) {
      for (let k = 0; k < 3; k++) {
        const sx = (k - 1) * w * 0.24, sy = h * 0.33 - (k === 1 ? 3 : 0);
        c.add(this.add.image(sx, sy, 'icon', k < st ? 'star' : 'star_off').setDisplaySize(w * 0.24, w * 0.24));
      }
    } else c.add(this.add.image(0, h * 0.06, 'icon', 'lock').setDisplaySize(w * 0.32, w * 0.32).setTint(0xc9a27a));
    const zone = this.add.zone(0, 0, w, h).setInteractive({ useHandCursor: open });
    zone.on('pointerup', () => {
      if (this.drag.moved > 8) return;
      if (!open) { sfx.err(); this.tweens.add({ targets: c, angle: { from: -4, to: 4 }, duration: 60, yoyo: true, repeat: 2, onComplete: () => c.setAngle(0) }); return; }
      sfx.tap();
      this.scene.start('game', { i });
    });
    c.add(zone);
    return c;
  }
}

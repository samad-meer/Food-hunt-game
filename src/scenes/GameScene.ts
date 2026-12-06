import Phaser from 'phaser';
import { LEVELS, loadLevel } from '../core/levels';
import { Session, type Ant, type Boost, type Docked, type TapCode } from '../core/session';
import type { Tile } from '../core/solver';
import { PAL, hexNum, shade } from '../core/palette';
import { layout, podPos, tilePos, type Lay } from '../gfx/layout';
import { paintBackdrop } from '../gfx/backdrop';
import { BLK, BLK_D, ensureThumb } from '../gfx/textures';
import { C, DPR, txt } from '../ui/theme';
import { attention, button, chip, panel, type Btn } from '../ui/widgets';
import { persist, save } from '../save';
import { sfx } from '../sfx';
import { solvePath } from '../core/solver';

const Q = new URLSearchParams(location.search);

type Img = Phaser.GameObjects.Image;
type Ctr = Phaser.GameObjects.Container;
type Txt = Phaser.GameObjects.Text;
interface TileView { c: Ctr; img: Img; num: Txt; t: Tile; k: number; r: number; mys: boolean }
interface PodView { c: Ctr; img: Img; head: Img; badge: Ctr; num: Txt; stuck: Img; glass: Img; key: string }
interface BoostView { b: Btn; badge: Ctr; num: Txt; ring: Phaser.GameObjects.Graphics; x: number; y: number }

const MSG: Record<Exclude<TapCode, 'ok' | 'over' | 'empty'>, string> = {
  busy: 'All chambers are busy — wait for a colony to head out.',
  notFront: 'Only the front tile of a stack can move.',
  tiedWait: 'Its roped partner isn’t at the front yet.',
  tiedSlots: 'Roped tiles need two free chambers.',
  tiedGrab: 'Roped tiles can’t be grabbed.',
};
const fmt = (s: number) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

export class GameScene extends Phaser.Scene {
  i = 0;
  S!: Session;
  L!: Lay;
  paused = true;
  modalKind: '' | 'start' | 'win' | 'fail' = '';
  modal: Ctr | null = null;
  // views
  bgKey = '';
  blocks: (Img | null)[] = [];
  antV = new Map<number, { spr: Img; carry?: Img }>();
  pods: PodView[] = [];
  tiles = new Map<Tile, TileView>();
  arriving = new Set<number>();
  fromPos = new Map<Tile, { x: number; y: number }>();
  flip = new Set<Tile>();
  more: Txt[] = [];
  emitters = new Map<number, Phaser.GameObjects.Particles.ParticleEmitter>();
  boosts = {} as Record<Boost, BoostView>;
  lBoard!: Phaser.GameObjects.Layer; lAnts!: Phaser.GameObjects.Layer; lFx!: Phaser.GameObjects.Layer;
  lUi!: Phaser.GameObjects.Layer; lFly!: Phaser.GameObjects.Layer; lTop!: Phaser.GameObjects.Layer;
  rope!: Phaser.GameObjects.Graphics;
  progFill!: Phaser.GameObjects.Graphics; progAnt!: Img; progTxt!: Txt;
  speedBtn!: Btn;
  toastC: Ctr | null = null; toastTimer?: Phaser.Time.TimerEvent; modeToast = '';
  lastProg = -1;

  constructor() { super('game'); }

  init(d: { i?: number }) {
    this.i = Math.max(0, Math.min(LEVELS.length - 1, d.i ?? save.last ?? 0));
  }

  create() {
    this.cameras.main.setOrigin(0, 0).setZoom(DPR);
    save.last = this.i; persist();
    this.newSession();
    this.build();
    this.openStart();
    const onResize = () => this.time.delayedCall(30, () => this.build(true));
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => this.scale.off('resize', onResize));
    (window as unknown as { __fh: unknown }).__fh = { scene: this };
    // test hooks: ?auto plays with the solver, ?show=win|fail opens a dialog
    if (Q.has('auto')) { this.closeModal(); this.paused = false; }
    const show = Q.get('show');
    if (show === 'win') { this.S.used = Number(Q.get('used') ?? 0); this.closeModal(); this.openWin(true); }
    if (show === 'fail') { this.S.over = 'fail'; this.closeModal(); this.openFail(); }
  }

  autoplay() {
    const S = this.S;
    if (S.over || !S.settled()) return;
    const path = solvePath(S.b, S.cols.map(c => c.slice()), S.dock.length, 20000, S.dock.filter(d => !!d).map(d => ({ c: d!.c, n: d!.n })));
    if (path?.length) { S.tapTile(path[0][0], 0); this.syncSupply(); }
  }

  // ---------------------------------------------------------------- session
  newSession() {
    const lv = loadLevel(this.i);
    this.S = new Session(lv, {
      docked: m => this.onDocked(m),
      spawn: a => this.onSpawn(a),
      pickup: (a, cell, c) => this.onPickup(a, cell, c),
      home: a => this.onHome(a),
      colonyGone: i => this.onColonyGone(i),
      recalled: (slot, col) => { const t = this.S.cols[col][0]; const p = podPos(this.L, slot, this.S.dock.length); this.fromPos.set(t, p); sfx.boost(); },
      reveal: col => { const t = this.S.cols[col][0]; if (t) this.flip.add(t); },
      slotAdded: () => { this.buildDock(); sfx.boost(); },
      win: () => this.onWin(),
      fail: () => this.time.delayedCall(250, () => this.openFail()),
    });
  }

  restart() {
    this.closeModal();
    this.newSession();
    this.build();
    this.paused = false;
  }

  // ---------------------------------------------------------------- build
  build(keepModal = false) {
    const kind = this.modalKind;
    this.tweens.killAll();
    this.children.removeAll(true);
    this.tiles.clear(); this.antV.clear(); this.emitters.clear(); this.pods = []; this.more = [];
    this.modal = null; this.toastC = null;
    const W = this.scale.width / DPR, H = this.scale.height / DPR, lv = this.S.L;
    this.L = layout(W, H, lv.base.b.W, lv.base.b.H, this.S.nx, this.S.ny);
    const L = this.L;
    // backdrop
    if (this.bgKey && this.textures.exists(this.bgKey)) this.textures.remove(this.bgKey);
    this.bgKey = 'bg' + Date.now();
    this.textures.addCanvas(this.bgKey, paintBackdrop(L, DPR));
    this.add.image(0, 0, this.bgKey).setOrigin(0).setDisplaySize(W, H);
    this.lBoard = this.add.layer(); this.lAnts = this.add.layer(); this.lFx = this.add.layer();
    this.lUi = this.add.layer(); this.lFly = this.add.layer(); this.lTop = this.add.layer();
    this.buildBoard(); this.buildHud(); this.buildDock(); this.buildBoosters();
    this.rope = this.add.graphics(); this.lFly.add(this.rope);
    this.syncSupply(false);
    this.syncAnts();
    if (keepModal && kind) { this.modalKind = ''; if (kind === 'start') this.openStart(); else if (kind === 'win') this.openWin(false); else this.openFail(); }
  }

  buildBoard() {
    const { cs, bx, by } = this.L, b = this.S.b, W = b.W;
    this.blocks = new Array(b.cells.length).fill(null);
    // The renderer snaps each sprite's position to whole pixels. With blocks
    // placed at bx + n * cs that left a hairline gap (the plate showing through)
    // every few cells whenever cs wasn't a whole number. So the blocks sit on a
    // whole-number grid, one cell = BLK, inside a container that carries the
    // scale: snapping can then move a block by half a screen pixel at most, and
    // each block overlaps the next by more than that.
    const k = cs / BLK, ov = Math.max(0.35, 0.6 / DPR) / k;
    const board = this.add.container(bx, by).setScale(k);
    this.lBoard.add(board);
    for (let i = 0; i < b.cells.length; i++) {
      const c = b.cells[i];
      if (c < 0) continue;
      const img = this.add.image((i % W) * BLK, ((i / W) | 0) * BLK, 'blk', String(c)).setOrigin(0).setDisplaySize(BLK + ov, BLK + BLK_D + ov);
      board.add(img); this.blocks[i] = img;
    }
  }

  emitter(c: number) {
    let e = this.emitters.get(c);
    if (!e) {
      const cs = this.L.cs;
      e = this.add.particles(0, 0, 'fx', {
        frame: 'px', speed: { min: cs * 2, max: cs * 6 }, angle: { min: 200, max: 340 }, gravityY: cs * 26,
        lifespan: { min: 300, max: 520 }, scale: { start: cs / 34, end: 0 }, rotate: { min: 0, max: 180 },
        tint: hexNum(PAL[c].hex), emitting: false,
      });
      this.lFx.add(e); this.emitters.set(c, e);
    }
    return e;
  }

  // ---------------------------------------------------------------- HUD
  buildHud() {
    const L = this.L, y = L.hudY + L.hudH / 2, d = this.S.L.def;
    const menu = button(this, L.cx0 + 12 + 23, y, 46, 44, { icon: 'grid', color: C.cream, dark: C.creamDark, iconTint: 0x6b4429, onClick: () => this.toMenu() });
    const rs = button(this, L.cx0 + L.cw - 12 - 23, y, 46, 44, { icon: 'restart', color: C.cream, dark: C.creamDark, iconTint: 0x6b4429, onClick: () => this.restart() });
    this.speedBtn = button(this, L.cx0 + L.cw - 12 - 46 - 8 - 25, y, 50, 44, {
      label: save.speed + '×', color: C.cream, dark: C.creamDark, text: '#6b4429', size: 19,
      onClick: () => { save.speed = save.speed >= 3 ? 1 : save.speed + 1; persist(); this.speedBtn.label!.setText(save.speed + '×'); },
    });
    this.lUi.add([menu.c, rs.c, this.speedBtn.c]);
    // title plate
    const tw = Math.min(L.cw - 2 * (12 + 46 + 8) - 58, 230), tx = L.cx0 + 12 + 46 + 8 + tw / 2 + 2;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.22); g.fillRoundedRect(tx - tw / 2, L.hudY + 3, tw, L.hudH, 14);
    g.fillStyle(0x6b4429, 1); g.fillRoundedRect(tx - tw / 2, L.hudY, tw, L.hudH, 14);
    g.fillStyle(0x8a5a35, 1); g.fillRoundedRect(tx - tw / 2 + 3, L.hudY + 3, tw - 6, L.hudH - 6, 11);
    this.lUi.add(g);
    const lvT = txt(this, tx, L.hudY + 13, `LEVEL ${d.n}`, 11, { color: '#ffe3b0', weight: '700' }).setLetterSpacing(1.5);
    const name = txt(this, tx, L.hudY + 30, d.name, d.name.length > 14 ? 16 : 19, { weight: '700', shadow: true });
    this.lUi.add([lvT, name]);
    if (d.tag) {
      const ch = chip(this, tx + tw / 2 - 4, L.hudY + 2, d.tag === 'Hard' ? 'HARD' : 'SUPER HARD', d.tag === 'Hard' ? C.orange : C.red, 9.5);
      ch.x -= ch.width / 2; this.lUi.add(ch);
    }
    // progress bar
    const px = L.cx0 + 22, pw = L.cw - 44 - 44, py = L.progY + 8;
    const tr = this.add.graphics();
    tr.fillStyle(0x000000, 0.28); tr.fillRoundedRect(px, py - 7 + 2, pw, 14, 7);
    tr.fillStyle(0x3a2416, 0.9); tr.fillRoundedRect(px, py - 7, pw, 14, 7);
    this.progFill = this.add.graphics();
    this.progAnt = this.add.image(px, py - 1, 'ant', '1_0').setDisplaySize(30, 30);
    this.progTxt = txt(this, px + pw + 24, py, '0%', 14, { weight: '700', stroke: '#3a2416', strokeThickness: 4 });
    this.lUi.add([tr, this.progFill, this.progAnt, this.progTxt]);
    this.lastProg = -1;
    this.syncProgress();
  }

  syncProgress() {
    const p = this.S.progress;
    if (Math.abs(p - this.lastProg) < 0.002) return;
    this.lastProg = p;
    const L = this.L, px = L.cx0 + 22, pw = L.cw - 44 - 44, py = L.progY + 8, w = Math.max(14, pw * p);
    const g = this.progFill; g.clear();
    g.fillStyle(0x3d9f4a, 1); g.fillRoundedRect(px, py - 7, w, 14, 7);
    g.fillStyle(0xa6e3a0, 1); g.fillRoundedRect(px + 2, py - 6, w - 4, 6, 3);
    this.progAnt.x = px + w - 4;
    this.progTxt.setText(Math.floor(p * 100) + '%');
  }

  // ---------------------------------------------------------------- dock
  buildDock() {
    for (const p of this.pods) p.c.destroy();
    this.pods = [];
    const L = this.L, n = this.S.dock.length, s = L.pod;
    for (let i = 0; i < n; i++) {
      const { x, y } = podPos(L, i, n);
      const img = this.add.image(0, 0, 'pod', 'empty').setDisplaySize(s, s);
      const head = this.add.image(0, -s * 0.06, 'head', '0').setDisplaySize(s * 0.74, s * 0.65).setVisible(false);
      const stuck = this.add.image(0, 0, 'pod', 'stuck').setDisplaySize(s, s).setVisible(false);
      const bg = this.add.graphics(), bw = s * 0.56, bh = s * 0.34;
      bg.fillStyle(0x2b1a10, 1); bg.fillRoundedRect(-bw / 2, -bh / 2, bw, bh, bh / 2);
      bg.lineStyle(2, 0xffe3b0, 0.9); bg.strokeRoundedRect(-bw / 2, -bh / 2, bw, bh, bh / 2);
      const num = txt(this, 0, -1, '', s * 0.26, { weight: '700' });
      const badge = this.add.container(0, s * 0.38, [bg, num]).setVisible(false);
      const glass = this.add.image(s * 0.36, -s * 0.34, 'icon', 'hourglass').setDisplaySize(s * 0.34, s * 0.34).setTint(0xffe3b0).setVisible(false);
      const c = this.add.container(x, y, [img, head, stuck, badge, glass]);
      const zone = this.add.zone(0, 0, s, s).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => this.tapPod(i));
      c.add(zone);
      this.lUi.add(c);
      this.pods.push({ c, img, head, badge, num, stuck, glass, key: '' });
      this.tweens.add({ targets: glass, angle: { from: -12, to: 12 }, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    this.syncPods(true);
  }

  syncPods(force = false) {
    this.S.dock.forEach((d, i) => {
      const v = this.pods[i];
      if (!v) return;
      const show = d && !this.arriving.has(d.uid);
      const key = show ? `${d.c}|${d.n}|${d.stuck ? 1 : 0}` : '';
      if (key === v.key && !force) return;
      const was = v.key;
      v.key = key;
      if (!show) {
        v.img.setFrame('empty'); v.head.setVisible(false); v.badge.setVisible(false); v.stuck.setVisible(false); v.glass.setVisible(false);
        if (was) this.puff(v.c.x, v.c.y);
        return;
      }
      v.img.setFrame(String(d.c));
      v.head.setFrame(String(d.c)).setVisible(true).setTint(d.stuck ? 0xb0a8a0 : 0xffffff);
      v.num.setText(String(d.n)); v.badge.setVisible(true);
      v.stuck.setVisible(d.stuck); v.glass.setVisible(d.stuck);
    });
  }

  tapPod(i: number) {
    if (this.paused || this.modal) return;
    if (this.S.mode === 'recall') {
      if (this.S.tapColony(i)) { this.clearModeToast(); this.syncPods(true); this.syncSupply(); }
      return;
    }
    if (this.S.dock[i]) this.toast('Colonies head out on their own. Use Recall to send one back.');
  }

  puff(x: number, y: number) {
    const e = this.add.particles(x, y, 'fx', { frame: 'dust', speed: { min: 20, max: 60 }, lifespan: 420, scale: { start: 0.5, end: 1.1 }, alpha: { start: 0.7, end: 0 }, emitting: false });
    this.lFx.add(e); e.explode(6); this.time.delayedCall(600, () => e.destroy());
  }

  // ---------------------------------------------------------------- supply
  makeTile(t: Tile, k: number): TileView {
    const L = this.L;
    const img = this.add.image(0, 0, 'tile', t.mys ? 'mys' : String(t.c)).setDisplaySize(L.tileW, L.tileH);
    const ink = PAL[t.c].ink;
    const num = txt(this, L.tileW * 0.2, -L.tileH * 0.07, String(t.n), L.tileH * 0.44, { weight: '700', color: ink, stroke: ink === '#ffffff' ? shade(PAL[t.c].hex, -0.55) : 'rgba(255,255,255,0.6)', strokeThickness: 3 });
    num.setVisible(!t.mys);
    const c = this.add.container(0, 0, [img, num]);
    const v: TileView = { c, img, num, t, k, r: 0, mys: !!t.mys };
    const zone = this.add.zone(0, 0, L.tileW, L.tileH).setInteractive({ useHandCursor: true });
    zone.on('pointerdown', () => this.tapTile(v));
    c.add(zone);
    this.lUi.add(c);
    return v;
  }

  syncSupply(animate = true) {
    const L = this.L, seen = new Set<Tile>(), grab = this.S.mode === 'grab';
    this.S.cols.forEach((col, k) => {
      for (let r = 0; r < Math.min(col.length, L.R); r++) {
        const t = col[r];
        seen.add(t);
        let v = this.tiles.get(t);
        const p = tilePos(L, k, r);
        if (!v) {
          v = this.makeTile(t, k);
          this.tiles.set(t, v);
          const from = this.fromPos.get(t);
          this.fromPos.delete(t);
          if (from && animate) { v.c.setPosition(from.x, from.y).setScale(0.6); }
          else if (animate) { const q = tilePos(L, k, r + 1); v.c.setPosition(q.x, q.y).setAlpha(0); }
          else v.c.setPosition(p.x, p.y);
          v.r = -1;
        }
        v.k = k;
        const sc = r > 0 ? 0.93 : 1;
        if (v.r !== r) {
          v.r = r;
          if (animate) this.tweens.add({ targets: v.c, x: p.x, y: p.y, alpha: 1, scale: sc, duration: 220, ease: 'Back.easeOut' });
          else v.c.setPosition(p.x, p.y).setAlpha(1).setScale(sc);
        }
        const dim = r > 0 && !(grab && !t.link);
        v.img.setTint(dim ? 0xc4c4c4 : 0xffffff);
        v.num.setAlpha(dim ? 0.8 : 1);
        if (v.mys !== !!t.mys) {
          v.mys = !!t.mys;
          const face = () => { v!.img.setFrame(t.mys ? 'mys' : String(t.c)); v!.num.setVisible(!t.mys); };
          if (this.flip.has(t) && animate) {
            this.flip.delete(t);
            const sx = v.c.scaleX;
            this.tweens.add({ targets: v.c, scaleX: 0, duration: 110, onComplete: () => { face(); this.tweens.add({ targets: v!.c, scaleX: sx || sc, duration: 140, ease: 'Back.easeOut' }); } });
            sfx.reveal();
          } else face();
        }
      }
    });
    for (const [t, v] of this.tiles) {
      if (seen.has(t)) continue;
      this.tiles.delete(t);
      if (animate) this.tweens.add({ targets: v.c, alpha: 0, y: v.c.y + L.rowH * 0.5, duration: 160, onComplete: () => v.c.destroy() });
      else v.c.destroy();
    }
    this.flip.clear();
    // "+N more" under each stack
    for (const m of this.more) m.destroy();
    this.more = [];
    this.S.cols.forEach((col, k) => {
      const extra = col.length - L.R, p = tilePos(L, k, L.R - 1);
      const t = txt(this, p.x, p.y + L.tileH / 2 + 10, extra > 0 ? `+${extra} more` : col.length === 0 ? 'empty' : '', 11, { color: '#ffe3b0', weight: '600' }).setAlpha(0.8);
      this.lUi.add(t); this.more.push(t);
    });
  }

  tapTile(v: TileView) {
    if (this.paused || this.modal) return;
    const code = this.S.tapTile(v.k, v.r);
    if (code === 'ok') { this.clearModeToast(); this.syncSupply(); this.syncPods(); return; }
    if (code === 'over' || code === 'empty') return;
    sfx.err();
    this.toast(MSG[code]);
    this.tweens.add({ targets: v.c, x: v.c.x + 5, duration: 45, yoyo: true, repeat: 2 });
  }

  onDocked(m: Docked[]) {
    const n = this.S.dock.length;
    for (const d of m) {
      const col = this.S.dock[d.slot]!;
      this.arriving.add(col.uid);
      let v = this.tiles.get(d.tile);
      if (v) this.tiles.delete(d.tile);
      else { v = this.makeTile(d.tile, d.col); const q = tilePos(this.L, d.col, this.L.R); v.c.setPosition(q.x, q.y); }
      v.img.setFrame(String(d.tile.c)).setTint(0xffffff); v.num.setVisible(true).setAlpha(1);
      this.lUi.remove(v.c); this.lFly.add(v.c);
      const p = podPos(this.L, d.slot, n), uid = col.uid, view = v;
      this.tweens.add({
        targets: v.c, x: p.x, y: p.y, scale: (this.L.pod / this.L.tileW) * 0.9, duration: 230, ease: 'Quad.easeIn',
        onComplete: () => {
          view.c.destroy();
          this.arriving.delete(uid);
          this.syncPods();
          const pv = this.pods[d.slot];
          if (pv) this.tweens.add({ targets: pv.c, scale: { from: 1.18, to: 1 }, duration: 260, ease: 'Back.easeOut' });
          sfx.dock();
        },
      });
    }
  }

  // ---------------------------------------------------------------- ants
  antPos(x: number, y: number) { return { x: this.L.bx + x * this.L.cs, y: this.L.by + y * this.L.cs }; }

  onSpawn(a: Ant) {
    const p = this.antPos(a.x, a.y), cs = this.L.cs;
    const spr = this.add.image(p.x, p.y, 'ant', `${a.c}_0`).setDisplaySize(cs * 2.1, cs * 2.1).setRotation(a.a);
    this.lAnts.add(spr);
    this.antV.set(a.uid, { spr });
  }
  onPickup(a: Ant, cell: number, c: number) {
    const b = this.blocks[cell], cs = this.L.cs;
    if (b) { b.destroy(); this.blocks[cell] = null; }
    const W = this.S.b.W, x = this.L.bx + ((cell % W) + 0.5) * cs, y = this.L.by + (((cell / W) | 0) + 0.5) * cs;
    this.emitter(c).explode(4, x, y);
    const v = this.antV.get(a.uid);
    if (v) { v.carry = this.add.image(x, y, 'blk', String(c)).setDisplaySize(cs * 0.82, cs * 0.82 * (BLK + BLK_D) / BLK); this.lAnts.add(v.carry); }
    sfx.pop();
  }
  onHome(a: Ant) {
    const v = this.antV.get(a.uid);
    if (v) { v.spr.destroy(); v.carry?.destroy(); this.antV.delete(a.uid); }
  }
  onColonyGone(_i: number) { /* the pod empties on the next sync */ }

  syncAnts() {
    const cs = this.L.cs;
    for (const a of this.S.ants) {
      let v = this.antV.get(a.uid);
      if (!v) { this.onSpawn(a); v = this.antV.get(a.uid)!; }
      const p = this.antPos(a.x, a.y);
      v.spr.setPosition(p.x, p.y).setRotation(a.a).setFrame(`${a.c}_${((a.ph * 0.4) | 0) % 4}`);
      if (v.carry) v.carry.setPosition(p.x + Math.cos(a.a) * cs * 0.62, p.y + Math.sin(a.a) * cs * 0.62 - cs * 0.15);
    }
    if (this.antV.size > this.S.ants.length) {
      const live = new Set(this.S.ants.map(a => a.uid));
      for (const [k, v] of this.antV) if (!live.has(k)) { v.spr.destroy(); v.carry?.destroy(); this.antV.delete(k); }
    }
  }

  // ---------------------------------------------------------------- boosters
  buildBoosters() {
    const L = this.L, s = L.boost, y = L.boostY + 1 + s / 2, sp = Math.min(110, L.cw / 3.3);
    const defs: [Boost, string, string, number, number][] = [
      ['slot', 'chamber', 'Chamber', C.blue, C.blueDark],
      ['grab', 'grab', 'Grab', C.orange, C.orangeDark],
      ['recall', 'recall', 'Recall', C.purple, C.purpleDark],
    ];
    defs.forEach(([k, icon, label, col, dark], n) => {
      const x = L.W / 2 + (n - 1) * sp;
      const ring = this.add.graphics();
      ring.lineStyle(3.5, 0xffe066, 1); ring.strokeCircle(x, y + 2, s / 2 + 5); ring.setVisible(false);
      const b = button(this, x, y, s, s, { icon, color: col, dark, radius: s / 2, iconScale: 0.78, onClick: () => this.useBoost(k) });
      b.icon!.y -= 1;   // the icon art carries its own shadow underneath
      const lbl = txt(this, x, y + s / 2 + 13, label, 11, { color: '#ffe3b0', weight: '700' });
      const bg = this.add.graphics();
      bg.fillStyle(C.red, 1); bg.fillCircle(0, 0, 9.5); bg.lineStyle(2, 0xffffff, 1); bg.strokeCircle(0, 0, 9.5);
      const num = txt(this, 0, -1, '1', 12, { weight: '700' });
      const badge = this.add.container(x + s * 0.4, y - s * 0.38, [bg, num]);
      this.lUi.add([ring, b.c, lbl, badge]);
      this.boosts[k] = { b, badge, num, ring, x, y };
      this.tweens.add({ targets: ring, alpha: { from: 1, to: 0.35 }, duration: 450, yoyo: true, repeat: -1 });
    });
    this.syncBoosters();
  }

  syncBoosters() {
    for (const k of ['slot', 'grab', 'recall'] as Boost[]) {
      const v = this.boosts[k];
      if (!v) continue;
      const n = this.S.bo[k], active = this.S.mode === k;
      v.num.setText(String(n));
      v.badge.setVisible(n > 0);
      v.ring.setVisible(active);
      v.b.setEnabled(active || this.S.canBoost(k));
    }
  }

  useBoost(k: Boost) {
    if (this.paused || this.modal) return;
    const was = this.S.mode;
    if (!this.S.boost(k)) {
      sfx.err();
      const why = this.S.bo[k] <= 0 ? 'Already used on this level.' : k === 'slot' ? 'The nest has no room for another chamber.' : k === 'grab' ? 'Grab needs a free chamber.' : 'No colony to recall.';
      this.toast(why);
      return;
    }
    if (k !== 'slot') {
      if (was === k) this.clearModeToast();
      else { sfx.tap(); this.toast(k === 'grab' ? 'Tap any tile to grab it. Tap Grab again to cancel.' : 'Tap a colony to send it back. Tap Recall again to cancel.', true); }
    }
    this.syncSupply(); this.syncBoosters();
  }

  // ---------------------------------------------------------------- toast
  toast(msg: string, sticky = false) {
    this.toastC?.destroy();
    this.toastTimer?.remove();
    const L = this.L, t = txt(this, 0, 0, msg, 14, { weight: '600', wrap: L.cw - 70 });
    const w = t.width + 30, h = t.height + 16, g = this.add.graphics();
    g.fillStyle(0x000000, 0.3); g.fillRoundedRect(-w / 2, -h / 2 + 3, w, h, 14);
    g.fillStyle(0x2b1a10, 0.94); g.fillRoundedRect(-w / 2, -h / 2, w, h, 14);
    g.lineStyle(2, sticky ? 0xffd23f : 0xffe3b0, 0.8); g.strokeRoundedRect(-w / 2, -h / 2, w, h, 14);
    const c = this.add.container(L.W / 2, L.groundY - h / 2 - 12, [g, t]).setAlpha(0);
    this.lTop.add(c);
    this.tweens.add({ targets: c, alpha: 1, y: c.y - 4, duration: 150 });
    this.toastC = c; this.modeToast = sticky ? msg : '';
    if (!sticky) this.toastTimer = this.time.delayedCall(2000, () => { this.tweens.add({ targets: c, alpha: 0, duration: 200, onComplete: () => c.destroy() }); if (this.toastC === c) this.toastC = null; });
  }
  clearModeToast() {
    if (this.modeToast && this.toastC) { const c = this.toastC; this.tweens.add({ targets: c, alpha: 0, duration: 150, onComplete: () => c.destroy() }); this.toastC = null; }
    this.modeToast = '';
  }

  // ---------------------------------------------------------------- frame
  update(_t: number, delta: number) {
    const dt = Math.min(delta / 1000, 0.05);
    if (!this.paused && !this.modal) {
      if (Q.has('auto')) this.autoplay();
      let rem = dt * save.speed;
      while (rem > 1e-6) { const s = Math.min(rem, 1 / 30); this.S.update(s); rem -= s; }
    }
    this.syncAnts();
    this.syncPods();
    this.syncProgress();
    this.syncBoosters();
    if (this.modeToast && !this.S.mode) this.clearModeToast();
    this.drawRopes();
  }

  drawRopes() {
    const g = this.rope; g.clear();
    const seenL = new Map<number, TileView>();
    for (const v of this.tiles.values()) {
      const id = v.t.link;
      if (!id) continue;
      const o = seenL.get(id);
      if (!o) { seenL.set(id, v); continue; }
      seenL.delete(id);
      const [a, b] = o.c.x < v.c.x ? [o, v] : [v, o];
      this.ropeBetween(a.c.x + this.L.tileW / 2 - 3, a.c.y, b.c.x - this.L.tileW / 2 + 3, b.c.y);
    }
    for (const v of seenL.values()) { // partner hidden deeper in its stack: show a rope stub pointing at it
      const pk = this.S.cols.findIndex((c, j) => j !== v.k && c.some(t => t.link === v.t.link));
      const dir = pk > v.k ? 1 : -1;
      this.ropeBetween(v.c.x + dir * (this.L.tileW / 2 - 3), v.c.y, v.c.x + dir * (this.L.tileW / 2 + 6), v.c.y + this.L.tileH * 0.5);
    }
  }
  ropeBetween(x0: number, y0: number, x1: number, y1: number) {
    const g = this.rope, n = 10, sag = Math.min(5, Math.abs(x1 - x0) * 0.3), pts: { x: number; y: number }[] = [];
    for (let k = 0; k <= n; k++) { const t = k / n; pts.push({ x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * sag }); }
    g.lineStyle(6, 0x5a3a1c, 1); g.strokePoints(pts);
    g.lineStyle(3.5, 0xd9a868, 1); g.strokePoints(pts);
    g.lineStyle(2, 0x7a522c, 1);
    for (let k = 1; k < n; k += 2) { const p = pts[k]; g.lineBetween(p.x - 2, p.y - 2, p.x + 2, p.y + 2); }
    g.fillStyle(0x5a3a1c, 1); g.fillCircle(x0, y0, 5); g.fillCircle(x1, y1, 5);
    g.fillStyle(0xd9a868, 1); g.fillCircle(x0, y0, 3.2); g.fillCircle(x1, y1, 3.2);
  }

  // ---------------------------------------------------------------- dialogs
  openModal(kind: 'start' | 'win' | 'fail', w: number, h: number, ribbon: number, title: string) {
    this.closeModal();
    this.modalKind = kind;
    const L = this.L;
    const dim = this.add.rectangle(0, 0, L.W, L.H, 0x120a05, 0.62).setOrigin(0).setInteractive();
    const cx = L.W / 2, cy = L.H / 2;
    const card = this.add.container(cx, cy);
    card.add(panel(this, w, h, ribbon));
    card.add(txt(this, 0, -h / 2 - 7, title, 24, { weight: '700', shadow: true }));
    const root = this.add.container(0, 0, [dim, card]);
    this.lTop.add(root);
    this.modal = root;
    dim.setAlpha(0); this.tweens.add({ targets: dim, alpha: 1, duration: 200 });
    card.setScale(0.7).setAlpha(0);
    this.tweens.add({ targets: card, scale: 1, alpha: 1, duration: 320, ease: 'Back.easeOut' });
    return card;
  }
  closeModal() {
    this.modal?.destroy();
    this.modal = null; this.modalKind = '';
  }

  thumb(card: Ctr, y: number, maxW: number, maxH: number) {
    const key = ensureThumb(this, this.i), fr = this.textures.getFrame(key);
    const s = Math.min(maxW / fr.width, maxH / fr.height);
    const img = this.add.image(0, y, key).setScale(s);
    card.add(img);
    return img;
  }

  openStart() {
    this.paused = true;
    const d = this.S.L.def, L = this.L, w = Math.min(330, L.cw - 30);
    const tiles = this.S.cols.reduce((s, c) => s + c.length, 0);
    // lay the card out top to bottom, measuring the hint first so the card grows
    // to fit it and the Play button never sits on the text
    const hint = txt(this, 0, 0, d.hint, 14, { color: '#3b2414', weight: '500', wrap: w - 50 });
    const thumbH = Math.min(120, L.H * 0.16), btnH = 50;
    let y = 30;                                     // running top edge, from the card's top
    const nameY = y + 12; y += 38;
    const thumbY = y + thumbH / 2; y += thumbH + 14;
    const chipY = y + 12; if (d.tag) y += 32;
    const statY = y + 8; y += 24;
    const hintY = y + 4 + hint.height / 2; y += 4 + hint.height + 20;
    const btnY = y + btnH / 2; y += btnH + 26;
    const h = y, top = -h / 2;
    const card = this.openModal('start', w, h, d.tag === 'Super hard' ? C.red : d.tag === 'Hard' ? C.orange : C.green, `Level ${d.n}`);
    card.add(txt(this, 0, top + nameY, d.name, 26, { color: '#3b2414', weight: '700' }));
    const th = this.thumb(card, top + thumbY, w * 0.55, thumbH);
    this.tweens.add({ targets: th, y: th.y - 5, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    if (d.tag) card.add(chip(this, 0, top + chipY, d.tag === 'Hard' ? 'Hard level' : 'Super hard level', d.tag === 'Hard' ? C.orange : C.red, 13));
    card.add(txt(this, 0, top + statY, `${this.S.L.total} blocks · ${tiles} tiles · ${d.slots} chambers`, 13, { color: '#8a5a35', weight: '600' }));
    hint.setY(top + hintY); card.add(hint);
    const play = button(this, 0, top + btnY, 170, btnH, { label: 'Play', icon: 'play', size: 22, onClick: () => { this.closeModal(); this.paused = false; } });
    card.add(play.c);
    attention(this, play, 170, btnH, 260);
  }

  onWin() {
    const st = this.S.stars;
    save.stars[this.i] = Math.max(save.stars[this.i] ?? 0, st);
    if (this.i + 1 < LEVELS.length) save.last = this.i + 1;
    persist();
    this.time.delayedCall(450, () => this.openWin(true));
  }

  openWin(fresh: boolean) {
    const L = this.L, w = Math.min(330, L.cw - 30), h = 380, last = this.i === LEVELS.length - 1, st = this.S.stars;
    if (fresh) sfx.win();
    const burst = this.add.image(L.W / 2, L.H / 2 - 40, 'burst').setDisplaySize(w * 1.9, w * 1.9).setTint(0xffd23f).setAlpha(0.55);
    const card = this.openModal('win', w, h, C.green, 'Delicious!');
    this.modal!.addAt(burst, 1);
    this.tweens.add({ targets: burst, angle: 360, duration: 14000, repeat: -1 });
    card.add(txt(this, 0, -h / 2 + 40, `${this.S.L.def.name} cleared`, 20, { color: '#3b2414', weight: '700' }));
    this.thumb(card, -56, w * 0.45, 92);
    for (let k = 0; k < 3; k++) {
      const x = (k - 1) * 62, y = k === 1 ? 26 : 34;
      card.add(this.add.image(x, y, 'icon', 'star_off').setDisplaySize(58, 58));
      if (k < st) {
        const s = this.add.image(x, y, 'icon', 'star').setDisplaySize(58, 58);
        card.add(s);
        if (fresh) {
          s.setScale(0).setAngle(-40);
          this.tweens.add({ targets: s, scale: 58 / 96, angle: 0, delay: 350 + k * 260, duration: 380, ease: 'Back.easeOut', onStart: () => sfx.star(k) });
        }
      }
    }
    const used = this.S.used;
    card.add(txt(this, 0, 78, `${fmt(this.S.time)} · ${this.S.taps} taps · ${used ? used + ' booster' + (used > 1 ? 's' : '') : 'no boosters'}`, 13, { color: '#8a5a35' }));
    if (st < 3) card.add(txt(this, 0, 98, 'Win without boosters for 3 stars', 12, { color: '#b0835a' }));
    if (last) card.add(txt(this, 0, 120, 'You finished all 50 foods!', 15, { color: '#3d9f4a', weight: '700' }));
    const by = h / 2 - 42;
    if (!last) card.add(button(this, 0, by - 2, 150, 48, { label: 'Next', icon: 'next', onClick: () => this.scene.restart({ i: this.i + 1 }) }).c);
    card.add(button(this, last ? -60 : -118, by, 52, 46, { icon: 'restart', color: C.blue, dark: C.blueDark, onClick: () => this.restart() }).c);
    card.add(button(this, last ? 60 : 118, by, 52, 46, { icon: 'grid', color: C.cream, dark: C.creamDark, iconTint: 0x6b4429, onClick: () => this.toMenu() }).c);
    if (fresh) this.confetti();
  }

  confetti() {
    const L = this.L, tints = [0xe8384c, 0xffd23f, 0x3d9bff, 0x3d9f4a, 0xff8dc4, 0x8d4fd6, 0xf39a2e];
    const e = this.add.particles(0, -10, 'fx', {
      frame: 'conf', x: { min: 0, max: L.W }, speedY: { min: 80, max: 220 }, speedX: { min: -60, max: 60 },
      rotate: { start: 0, end: 540 }, gravityY: 120, lifespan: 3200, scale: { min: 0.25, max: 0.45 }, tint: tints, emitting: false,
    });
    this.modal?.add(e);
    e.explode(90);
  }

  openFail() {
    if (this.S.over !== 'fail') return;
    sfx.fail();
    const L = this.L, w = Math.min(330, L.cw - 30), opts: [Boost, string, string, number, number][] = [];
    if (this.S.canBoost('slot')) opts.push(['slot', 'Add a chamber', 'chamber', C.blue, C.blueDark]);
    if (this.S.canBoost('recall')) opts.push(['recall', 'Recall a colony', 'recall', C.purple, C.purpleDark]);
    if (this.S.canBoost('grab')) opts.push(['grab', 'Grab a tile', 'grab', C.orange, C.orangeDark]);
    const h = 250 + opts.length * 58;
    const card = this.openModal('fail', w, h, C.red, 'Nest jammed!');
    const head = this.add.image(0, -h / 2 + 76, 'head', String(this.S.dock.find(d => d)?.c ?? 0)).setDisplaySize(86, 76);
    card.add(head);
    const drop = this.add.ellipse(30, -h / 2 + 52, 9, 13, 0x8fd3ff).setStrokeStyle(2, 0x3d6fa8);
    card.add(drop);
    this.tweens.add({ targets: drop, y: drop.y + 14, alpha: 0, duration: 900, repeat: -1 });
    this.tweens.add({ targets: head, angle: { from: -6, to: 6 }, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    card.add(txt(this, 0, -h / 2 + 140, 'No colony can reach its colour and no tile can move.', 14, { color: '#3b2414', weight: '500', wrap: w - 50 }));
    let y = -h / 2 + 196;
    for (const [k, label, icon, col, dark] of opts) {
      card.add(button(this, 0, y, w - 70, 46, { label, icon, color: col, dark, size: 17, onClick: () => { this.closeModal(); this.useBoost(k); } }).c);
      y += 58;
    }
    card.add(button(this, -50, h / 2 - 40, 140, 48, { label: 'Retry', icon: 'restart', color: C.red, dark: C.redDark, onClick: () => this.restart() }).c);
    card.add(button(this, 80, h / 2 - 40, 52, 48, { icon: 'grid', color: C.cream, dark: C.creamDark, iconTint: 0x6b4429, onClick: () => this.toMenu() }).c);
  }

  toMenu() { this.scene.start('select'); }
}

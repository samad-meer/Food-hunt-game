import Phaser from 'phaser';
import { makeTextures } from '../gfx/textures';
import { LEVELS } from '../core/levels';

/** Draws every texture once, then opens the menu (or a level, with ?lv=N). */
export class BootScene extends Phaser.Scene {
  constructor() { super('boot'); }
  create() {
    makeTextures(this);
    document.getElementById('boot')?.remove();
    const lv = Number(new URLSearchParams(location.search).get('lv'));
    if (lv >= 1 && lv <= LEVELS.length) this.scene.start('game', { i: lv - 1 });
    else this.scene.start('select');
  }
}

import Phaser from 'phaser';
import '@fontsource/fredoka/500.css';
import '@fontsource/fredoka/600.css';
import '@fontsource/fredoka/700.css';
import { BootScene } from './scenes/BootScene';
import { SelectScene } from './scenes/SelectScene';
import { GameScene } from './scenes/GameScene';
import { DPR } from './ui/theme';
import { unlockAudio } from './sfx';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';

const test = new URLSearchParams(location.search).has('test');

async function start() {
  // the canvas draws text with the bundled font, so wait for it (but never hang on it)
  try {
    await Promise.race([
      Promise.all(['500', '600', '700'].map(w => document.fonts.load(`${w} 20px Fredoka`))),
      new Promise(r => setTimeout(r, 2500)),
    ]);
  } catch { /* fall back to system fonts */ }

  const size = () => [Math.round(window.innerWidth * DPR), Math.round(window.innerHeight * DPR)];
  const [w, h] = size();
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    backgroundColor: '#2b1a10',
    width: w, height: h,
    scale: { mode: Phaser.Scale.NONE, zoom: 1 / DPR },
    render: { antialias: true, preserveDrawingBuffer: test },
    fps: test ? { forceSetTimeOut: true, target: 60 } : undefined,
    banner: false,
    scene: [BootScene, SelectScene, GameScene],
  });
  let t = 0;
  window.addEventListener('resize', () => {
    clearTimeout(t);
    t = window.setTimeout(() => { const [nw, nh] = size(); game.scale.resize(nw, nh); game.scale.setZoom(1 / DPR); }, 60);
  });
  window.addEventListener('pointerdown', unlockAudio, { once: true });
  (window as unknown as { __game: Phaser.Game }).__game = game;

  // Android back button: from a level go back to the menu, from the menu leave the app
  if (Capacitor.isNativePlatform()) {
    void App.addListener('backButton', () => {
      const g = game.scene.getScene('game');
      if (g && game.scene.isActive('game')) g.scene.start('select');
      else void App.exitApp();
    });
  }
}
void start();

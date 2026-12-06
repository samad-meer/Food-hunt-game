import { save } from './save';

// Tiny synthesized sound effects with the Web Audio API, so no audio files ship.
let ac: AudioContext | null = null;
let lastPop = 0;
const ctx = () => {
  if (!ac) { try { ac = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)(); } catch { return null; } }
  if (ac.state === 'suspended') void ac.resume();
  return ac;
};
export const unlockAudio = () => { ctx(); };

function tone(f0: number, f1: number, dur: number, type: OscillatorType = 'sine', vol = 0.18, delay = 0) {
  if (!save.sound) return;
  const a = ctx(); if (!a) return;
  const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
}

export const sfx = {
  tap: () => tone(520, 760, 0.08, 'triangle', 0.14),
  dock: () => { tone(300, 160, 0.14, 'sine', 0.22); tone(900, 1300, 0.06, 'triangle', 0.06, 0.02); },
  pop: () => { const n = performance.now(); if (n - lastPop < 45) return; lastPop = n; tone(700 + Math.random() * 500, 1500, 0.05, 'sine', 0.05); },
  err: () => { tone(220, 150, 0.16, 'square', 0.06); },
  boost: () => { [523, 659, 784].forEach((f, k) => tone(f, f * 1.01, 0.14, 'triangle', 0.12, k * 0.06)); },
  reveal: () => tone(400, 900, 0.12, 'sine', 0.1),
  win: () => { [523, 659, 784, 1046, 1318].forEach((f, k) => tone(f, f, 0.22, 'triangle', 0.14, k * 0.09)); },
  star: (k: number) => tone(660 + k * 220, 990 + k * 330, 0.18, 'triangle', 0.14),
  fail: () => { [392, 330, 262].forEach((f, k) => tone(f, f * 0.97, 0.24, 'sine', 0.14, k * 0.14)); },
};

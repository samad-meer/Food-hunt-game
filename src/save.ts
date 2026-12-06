// Progress kept in localStorage (works in the Android WebView too).
export interface SaveData { stars: number[]; last: number; all: boolean; sound: boolean; speed: number }
const KEY = 'foodhunt.v2';
export const save: SaveData = { stars: [], last: 0, all: false, sound: true, speed: 1 };
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* fresh start */ }
export const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* storage full or blocked */ } };
export const unlocked = (i: number) => save.all || i === 0 || (save.stars[i - 1] ?? 0) > 0 || (save.stars[i] ?? 0) > 0;
export const totalStars = () => save.stars.reduce((s, v) => s + (v || 0), 0);

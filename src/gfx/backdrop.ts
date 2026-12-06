import { rng32 } from '../core/rng';
import type { Lay } from './layout';
import { makeCanvas, rr } from './textures';

type G = CanvasRenderingContext2D;
const ell = (g: G, x: number, y: number, rx: number, ry: number) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); };

/** Paint everything that doesn't move into one canvas at device resolution. */
export function paintBackdrop(L: Lay, dpr: number): HTMLCanvasElement {
  const [cv, g] = makeCanvas(L.W * dpr, L.H * dpr);
  g.scale(dpr, dpr);
  const r = rng32(1234);
  const { W, H, cs, groundY } = L;

  // --- grass above ground
  const sky = g.createLinearGradient(0, 0, 0, groundY);
  sky.addColorStop(0, '#9bd873'); sky.addColorStop(1, '#5da447');
  g.fillStyle = sky; g.fillRect(0, 0, W, groundY + 2);
  g.lineCap = 'round';
  for (let k = 0; k < (W * groundY) / 260; k++) {
    const x = r() * W, y = r() * groundY, h = 4 + r() * 6;
    g.strokeStyle = r() < 0.5 ? 'rgba(40,110,40,0.35)' : 'rgba(200,255,160,0.3)'; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 4, y - h); g.stroke();
  }
  for (let k = 0; k < W / 40; k++) { // tiny flowers
    const x = r() * W, y = 20 + r() * (groundY - 40);
    const col = ['#fff7e0', '#ffd23f', '#ff8dc4'][k % 3];
    for (let p = 0; p < 5; p++) { const a = (p / 5) * Math.PI * 2; g.fillStyle = col; ell(g, x + Math.cos(a) * 2.6, y + Math.sin(a) * 2.6, 2, 2); g.fill(); }
    g.fillStyle = '#f39a2e'; ell(g, x, y, 1.6, 1.6); g.fill();
  }

  // --- gingham picnic blanket under the plate
  const bx0 = Math.max(4, L.cx0 + 4), bx1 = Math.min(W - 4, L.cx0 + L.cw - 4);
  const by0 = L.hudY + L.hudH + 2, by1 = groundY - 12;
  g.save();
  g.fillStyle = 'rgba(0,0,0,0.22)'; rr(g, bx0 + 3, by0 + 5, bx1 - bx0, by1 - by0, 10); g.fill();
  rr(g, bx0, by0, bx1 - bx0, by1 - by0, 10); g.clip();
  g.fillStyle = '#fff6ea'; g.fillRect(bx0, by0, bx1 - bx0, by1 - by0);
  const st = 22;
  g.fillStyle = 'rgba(218,62,72,0.42)';
  for (let x = bx0 - 4; x < bx1; x += st * 2) g.fillRect(x, by0, st, by1 - by0);
  for (let y = by0 - 4; y < by1; y += st * 2) g.fillRect(bx0, y, bx1 - bx0, st);
  g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 1;
  for (let x = bx0; x < bx1; x += 4) { g.beginPath(); g.moveTo(x, by0); g.lineTo(x, by1); g.stroke(); }
  g.restore();
  g.strokeStyle = 'rgba(160,40,50,0.5)'; g.lineWidth = 2; g.setLineDash([5, 4]);
  rr(g, bx0 + 5, by0 + 5, bx1 - bx0 - 10, by1 - by0 - 10, 7); g.stroke(); g.setLineDash([]);

  // --- the plate
  const pw = L.PW * cs, ph = L.PH * cs, px = L.bx, py = L.by;
  const prad = Math.min(pw, ph) * 0.32;
  g.save(); g.filter = `blur(${Math.max(3, cs * 0.5)}px)`; g.fillStyle = 'rgba(60,20,20,0.35)';
  rr(g, px + cs * 0.2, py + cs * 0.6, pw, ph, prad); g.fill(); g.restore();
  const pg = g.createLinearGradient(0, py, 0, py + ph);
  pg.addColorStop(0, '#ffffff'); pg.addColorStop(1, '#e4e9ef');
  g.fillStyle = pg; rr(g, px, py, pw, ph, prad); g.fill();
  g.strokeStyle = '#b9c6d3'; g.lineWidth = 2; rr(g, px, py, pw, ph, prad); g.stroke();
  const ins = cs * 1.15;
  const ig = g.createRadialGradient(px + pw / 2, py + ph * 0.42, 4, px + pw / 2, py + ph / 2, Math.max(pw, ph) * 0.7);
  ig.addColorStop(0, '#fbfcfe'); ig.addColorStop(1, '#e8eef4');
  g.fillStyle = ig; rr(g, px + ins, py + ins, pw - 2 * ins, ph - 2 * ins, Math.max(4, prad - ins)); g.fill();
  g.strokeStyle = '#8fb8dd'; g.lineWidth = Math.max(1.5, cs * 0.22);
  rr(g, px + ins * 0.5, py + ins * 0.5, pw - ins, ph - ins, Math.max(4, prad - ins * 0.5)); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 2;
  g.beginPath(); g.arc(px + prad, py + prad, prad - 3, Math.PI * 1.05, Math.PI * 1.45); g.stroke();

  // --- soil below ground
  const sg = g.createLinearGradient(0, groundY, 0, H);
  sg.addColorStop(0, '#7a4e2e'); sg.addColorStop(0.25, '#5b3720'); sg.addColorStop(1, '#2f1b0f');
  g.fillStyle = sg; g.fillRect(0, groundY, W, H - groundY);
  for (let k = 0; k < 6; k++) { // strata
    const y = groundY + 30 + k * ((H - groundY) / 6);
    g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 2; g.beginPath();
    for (let x = 0; x <= W; x += 12) g.lineTo(x, y + Math.sin(x * 0.03 + k) * 4);
    g.stroke();
  }
  for (let k = 0; k < (W * (H - groundY)) / 500; k++) { // pebbles
    const x = r() * W, y = groundY + 8 + r() * (H - groundY), s = 1.5 + r() * 4;
    g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.18)' : 'rgba(255,220,170,0.12)';
    ell(g, x, y, s * 1.3, s); g.fill();
  }
  g.strokeStyle = 'rgba(180,130,80,0.35)'; g.lineWidth = 2.2; // roots
  for (let k = 0; k < W / 70; k++) {
    let x = r() * W, y = groundY;
    g.beginPath(); g.moveTo(x, y);
    for (let s = 0; s < 6; s++) { x += (r() - 0.5) * 18; y += 6 + r() * 8; g.lineTo(x, y); }
    g.stroke();
  }
  // grass fringe hanging over the edge
  for (let x = -4; x < W + 4; x += 5) {
    const h = 5 + r() * 7;
    g.fillStyle = r() < 0.5 ? '#4f9a3d' : '#62b04a';
    g.beginPath(); g.moveTo(x - 3, groundY - 1); g.lineTo(x + 3, groundY - 1); g.lineTo(x + (r() - 0.5) * 3, groundY + h * 0.6); g.closePath(); g.fill();
  }
  g.fillStyle = '#4f9a3d'; g.fillRect(0, groundY - 3, W, 3);

  // tunnel from the nest down to the chambers
  const hx = L.holeX;
  g.fillStyle = 'rgba(25,12,6,0.55)';
  g.beginPath(); g.moveTo(hx - 9, groundY); g.bezierCurveTo(hx - 10, groundY + 8, hx - 14, L.dockY - 6, hx - 18, L.dockY + 4);
  g.lineTo(hx + 18, L.dockY + 4); g.bezierCurveTo(hx + 14, L.dockY - 6, hx + 10, groundY + 8, hx + 9, groundY); g.closePath(); g.fill();

  // ant hill around the entrance
  const mr = Math.max(26, cs * 3.4), mh = Math.max(14, cs * 1.7);
  const mg = g.createLinearGradient(0, groundY - mh, 0, groundY + 4);
  mg.addColorStop(0, '#b07a48'); mg.addColorStop(1, '#7a4e2e');
  g.fillStyle = mg; g.beginPath(); g.ellipse(hx, groundY + 2, mr, mh, 0, Math.PI, Math.PI * 2); g.closePath(); g.fill();
  for (let k = 0; k < 40; k++) {
    const a = Math.PI + r() * Math.PI, d = r();
    g.fillStyle = r() < 0.5 ? 'rgba(60,30,10,0.3)' : 'rgba(255,230,190,0.3)';
    ell(g, hx + Math.cos(a) * mr * d, groundY + Math.sin(a) * mh * d, 1.4, 1.1); g.fill();
  }
  const hr = Math.max(7, cs * 0.95);
  g.fillStyle = '#5a361d'; ell(g, L.holeX, L.holeY + 1, hr + 3, hr * 0.62 + 2); g.fill();
  g.fillStyle = '#1a0d06'; ell(g, L.holeX, L.holeY + 2, hr, hr * 0.58); g.fill();

  // chambers' tunnel
  const tx = L.cx0 + 8, tw = L.cw - 16;
  g.fillStyle = 'rgba(20,10,4,0.5)'; rr(g, tx, L.dockY, tw, L.dockH, L.dockH / 2); g.fill();
  const tg = g.createLinearGradient(0, L.dockY, 0, L.dockY + 12);
  tg.addColorStop(0, 'rgba(0,0,0,0.45)'); tg.addColorStop(1, 'rgba(0,0,0,0)');
  g.save(); rr(g, tx, L.dockY, tw, L.dockH, L.dockH / 2); g.clip(); g.fillStyle = tg; g.fillRect(tx, L.dockY, tw, 12); g.restore();
  g.strokeStyle = 'rgba(255,210,160,0.18)'; g.lineWidth = 2; rr(g, tx, L.dockY, tw, L.dockH, L.dockH / 2); g.stroke();

  // pantry with four stack lanes
  g.fillStyle = 'rgba(20,10,4,0.42)'; rr(g, tx, L.supY, tw, L.supH, 16); g.fill();
  g.strokeStyle = 'rgba(255,210,160,0.14)'; rr(g, tx, L.supY, tw, L.supH, 16); g.stroke();
  for (let k = 0; k < 4; k++) {
    const x = L.cx0 + 14 + k * (L.colW + 10);
    g.fillStyle = 'rgba(255,220,180,0.06)'; rr(g, x - 2, L.supY + 5, L.colW + 4, L.supH - 10, 12); g.fill();
  }
  return cv;
}

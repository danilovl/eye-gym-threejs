import * as THREE from 'three';
import { TAU, rng } from '../core/math.js';

export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const rnd = rng(7);

/** Iris: stromal fibres, crypts, collarette, dark limbal ring. */
export const irisTex = canvasTex(1024, 1024, (g, w) => {
  const c = w / 2, gr = g.createRadialGradient(c, c, 60, c, c, c);
  gr.addColorStop(0, '#3b3520'); gr.addColorStop(.24, '#7d7a42'); gr.addColorStop(.36, '#5f8a8c');
  gr.addColorStop(.62, '#4b8196'); gr.addColorStop(.86, '#355f70'); gr.addColorStop(.95, '#17262d'); gr.addColorStop(1, '#0b1215');
  g.fillStyle = gr; g.fillRect(0, 0, w, w);
  for (let i = 0; i < 2600; i++) {
    const a = rnd() * TAU, r0 = 110 + rnd() * 90, r1 = 280 + rnd() * 210, a2 = a + (rnd() - .5) * .12;
    g.strokeStyle = rnd() < .5 ? `rgba(220,232,212,${.04 + rnd() * .13})` : `rgba(12,28,34,${.06 + rnd() * .18})`;
    g.lineWidth = .6 + rnd() * 2.2;
    g.beginPath(); g.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0);
    g.quadraticCurveTo(c + Math.cos(a + .03) * (r0 + r1) / 2, c + Math.sin(a + .03) * (r0 + r1) / 2, c + Math.cos(a2) * r1, c + Math.sin(a2) * r1);
    g.stroke();
  }
  for (let i = 0; i < 46; i++) { // crypts
    const a = rnd() * TAU, r = 200 + rnd() * 200;
    g.fillStyle = `rgba(10,22,26,${.25 + rnd() * .25})`;
    g.beginPath(); g.ellipse(c + Math.cos(a) * r, c + Math.sin(a) * r, 5 + rnd() * 12, 2 + rnd() * 5, a, 0, TAU); g.fill();
  }
  g.strokeStyle = 'rgba(205,180,110,.38)'; g.lineWidth = 12;
  g.beginPath(); for (let i = 0; i <= 120; i++) { const a = i / 120 * TAU, r = 185 + Math.sin(a * 9) * 9; g[i ? 'lineTo' : 'moveTo'](c + Math.cos(a) * r, c + Math.sin(a) * r); } g.stroke();
  g.strokeStyle = 'rgba(6,12,15,.92)'; g.lineWidth = 30; g.beginPath(); g.arc(c, c, c - 15, 0, TAU); g.stroke();
});

/** Sclera: texture top is the limbus, bottom is the posterior pole. */
export const scleraTex = canvasTex(2048, 1024, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, '#f6f1ea'); gr.addColorStop(.45, '#efe4d8'); gr.addColorStop(1, '#dcc2b6');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  const lim = g.createLinearGradient(0, 0, 0, 34);
  lim.addColorStop(0, 'rgba(70,80,90,.55)'); lim.addColorStop(1, 'rgba(70,80,90,0)');
  g.fillStyle = lim; g.fillRect(0, 0, w, 34);
  for (let i = 0; i < 140; i++) {
    let x = rnd() * w, y = h * (.28 + rnd() * .3);
    g.strokeStyle = `rgba(185,38,38,${.08 + rnd() * .22})`; g.lineWidth = .6 + rnd() * 1.6;
    g.beginPath(); g.moveTo(x, y);
    const n = 8 + (rnd() * 14 | 0);
    for (let k = 0; k < n && y > h * .04; k++) { x += (rnd() - .5) * 36; y -= 8 + rnd() * 18; g.lineTo(x, y); }
    g.stroke();
  }
});

/** Muscle fibres: longitudinal fascicles with fine cross-striation (x — along the muscle, y — around it). */
export const fiberTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 3) {   // fascicles: wavy bands along the muscle
    const a = .05 + rnd() * .22, ph = rnd() * TAU, th = 1 + (rnd() < .3);
    g.strokeStyle = `rgba(0,0,0,${a})`; g.lineWidth = th;
    g.beginPath();
    for (let x = 0; x <= w; x += 16) g[x ? 'lineTo' : 'moveTo'](x, y + Math.sin(x / w * TAU * 2 + ph) * 1.2);
    g.stroke();
  }
  for (let x = 0; x < w; x += 4) { g.fillStyle = `rgba(0,0,0,${.03 + rnd() * .05})`; g.fillRect(x, 0, 1, h); }   // cross-striation
  for (let i = 0; i < 260; i++) {   // fascia sheen
    g.fillStyle = `rgba(255,255,255,${.1 + rnd() * .2})`;
    g.fillRect(rnd() * w, rnd() * h, 20 + rnd() * 60, 1);
  }
}, false);
fiberTex.wrapS = fiberTex.wrapT = THREE.RepeatWrapping;

export const glowTex = canvasTex(128, 128, (g, w) => {
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.22, 'rgba(255,150,130,.6)'); r.addColorStop(1, 'rgba(255,90,78,0)');
  g.fillStyle = r; g.fillRect(0, 0, w, w);
});

/** Fine skin-pore relief (tiling). */
export const poreTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) {
    const v = rnd() < .5 ? 60 : 170;
    g.fillStyle = `rgba(${v},${v},${v},${.12 + rnd() * .25})`;
    g.beginPath(); g.arc(rnd() * w, rnd() * h, .6 + rnd() * 1.4, 0, TAU); g.fill();
  }
}, false);
poreTex.wrapS = poreTex.wrapT = THREE.RepeatWrapping;
poreTex.repeat.set(9, 7);

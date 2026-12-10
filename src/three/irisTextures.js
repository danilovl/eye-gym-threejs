import * as THREE from 'three';
import { clamp, lerp } from '../core/math.js';
import { mixRGB } from '../core/eyeOptics.js';

/* Procedural textures of the 3D eye on the near/far page (IrisEye3D). One seeded generator for all of them,
   so the pattern is the same on every load (call order: scleraTexture, then irisBase). */

const TAU = Math.PI * 2;
let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/*
 * Iris texture in polar layout: x = angle around the axis, y = tissue position (bottom row = pupil margin,
 * top row = iris root). Drawn once, after a macro photo of a light-blue iris: dense pale radial fibres, a lacy
 * collarette web of bright ridges around dark crypts, a dark limbal ring. Its brightness doubles as the bump
 * map, so ridges stand up and crypts sink in. Per frame only the furrows and the muscle overlay are redrawn;
 * the bunching/stretching itself comes from the geometry (the tissue coordinate is fixed to the texture).
 */
export const IW = 2048, IH = 512;
export function irisBase() {
  const cv = document.createElement('canvas'); cv.width = IW; cv.height = IH;
  const c = cv.getContext('2d'), W = IW, H = IH, Y = v => (1 - v) * H;
  const g = c.createLinearGradient(0, H, 0, 0);
  g.addColorStop(0, '#041029'); g.addColorStop(0.1, '#0a2d63'); g.addColorStop(0.3, '#174f98');
  g.addColorStop(0.55, '#2466b6'); g.addColorStop(0.8, '#174a8e'); g.addColorStop(1, '#061433');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.lineCap = 'round'; c.lineJoin = 'round';
  // draws at x and x ± W, so shapes crossing the seam continue on the other side
  const wrap = draw => { for (const o of [-W, 0, W]) { c.save(); c.translate(o, 0); draw(); c.restore(); } };

  // dense fine pale fibres over the ciliary zone
  for (let i = 0; i < 2600; i++) {
    const x0 = rnd() * W, v0 = 0.08 + rnd() * 0.35, v1 = Math.min(0.97, v0 + 0.25 + rnd() * 0.6), amp = 2 + rnd() * 6, fr = 2 + rnd() * 5, ph = rnd() * TAU;
    c.strokeStyle = `hsla(${205 + rnd() * 12},${55 + rnd() * 30}%,${70 + rnd() * 18}%,${0.05 + rnd() * 0.13})`;
    c.lineWidth = 0.6 + rnd() * 1.6;
    c.beginPath();
    for (let s = 0; s <= 10; s++) { const v = lerp(v0, v1, s / 10), x = x0 + amp * Math.sin(fr * v * Math.PI + ph); s ? c.lineTo(x, Y(v)) : c.moveTo(x, Y(v)); }
    c.stroke();
  }
  // brighter trabeculae with a soft glow
  c.shadowColor = 'rgba(190,225,255,.8)'; c.shadowBlur = 6;
  for (let i = 0; i < 320; i++) {
    const x0 = rnd() * W, v0 = 0.3 + rnd() * 0.2, v1 = 0.7 + rnd() * 0.28, amp = 3 + rnd() * 8, fr = 1 + rnd() * 3, ph = rnd() * TAU;
    c.strokeStyle = `hsla(205,60%,84%,${0.2 + rnd() * 0.25})`; c.lineWidth = 1.2 + rnd() * 1.5;
    c.beginPath();
    for (let s = 0; s <= 12; s++) { const v = lerp(v0, v1, s / 12), x = x0 + amp * Math.sin(fr * v * Math.PI + ph); s ? c.lineTo(x, Y(v)) : c.moveTo(x, Y(v)); }
    c.stroke();
  }
  c.shadowBlur = 0;

  // pupillary zone: dark and bright radial streaks
  for (let i = 0; i < 520; i++) {
    const x = rnd() * W, v1 = 0.12 + rnd() * 0.14, dx = (rnd() - 0.5) * 6;
    c.strokeStyle = rnd() < 0.6 ? 'rgba(4,14,35,.35)' : 'rgba(150,200,245,.22)'; c.lineWidth = 0.8 + rnd() * 1.4;
    c.beginPath(); c.moveTo(x, Y(0.03)); c.lineTo(x + dx, Y(v1)); c.stroke();
  }

  // crypts: dark lacunae with bright rims, mostly along the collarette
  const crypts = Array.from({ length: 110 }, () => ({
    x: rnd() * W, v: Math.min(0.85, 0.24 + rnd() * 0.32 * (rnd() < 0.7 ? 1 : 1.7)),
    rw: 10 + rnd() * 34, rh: 0.03 + rnd() * 0.08, k: rnd() * TAU, n: 3 + Math.floor(rnd() * 3)
  }));
  const cryptPath = k => {
    c.beginPath();
    for (let i = 0; i <= 24; i++) {
      const a = i / 24 * TAU, wob = 1 + 0.25 * Math.sin(a * k.n + k.k) + 0.1 * Math.sin(a * 7 + k.k * 2);
      const x = k.x + Math.cos(a) * k.rw * wob, y = Y(k.v) + Math.sin(a) * k.rh * H * wob;
      i ? c.lineTo(x, y) : c.moveTo(x, y);
    }
    c.closePath();
  };
  wrap(() => {
    for (const k of crypts) {
      cryptPath(k);
      const gg = c.createRadialGradient(k.x, Y(k.v), 0, k.x, Y(k.v), Math.max(k.rw, k.rh * H));
      gg.addColorStop(0, 'rgba(2,10,28,.92)'); gg.addColorStop(1, 'rgba(10,30,70,.55)');
      c.fillStyle = gg; c.fill();
    }
  });
  wrap(() => {
    c.shadowColor = 'rgba(200,232,255,.7)'; c.shadowBlur = 5; c.strokeStyle = 'rgba(215,236,255,.55)';
    for (const k of crypts) { c.lineWidth = 1 + k.rw / 34 * 1.5; cryptPath(k); c.stroke(); }
    c.shadowBlur = 0;
  });

  // lacy web of bright ridges: branches from the collarette outwards and strands along it
  const lines = [];
  const grow = (x, v, ang, len, wd) => {
    const pts = [[x, v]];
    for (let i = 0; i < len; i++) {
      ang += (rnd() - 0.5) * 0.5;
      x += Math.sin(ang) * 7; v += Math.cos(ang) * 7 / H;
      pts.push([x, v]);
      if (rnd() < 0.07 && wd > 1) grow(x, v, ang + (rnd() < 0.5 ? 0.9 : -0.9), len >> 1, wd * 0.7);
    }
    lines.push({ pts, wd });
  };
  for (let i = 0; i < 70; i++) grow(rnd() * W, 0.28 + rnd() * 0.06, (rnd() - 0.5) * 1.2, 8 + Math.floor(rnd() * 30), 2 + rnd() * 2.5);
  for (let i = 0; i < 26; i++) grow(rnd() * W, 0.3 + rnd() * 0.18, Math.PI / 2 * (rnd() < 0.5 ? 1 : -1) + (rnd() - 0.5) * 0.5, 10 + Math.floor(rnd() * 20), 1.5 + rnd() * 2);
  wrap(() => {
    c.shadowColor = 'rgba(205,235,255,.7)'; c.shadowBlur = 7; c.strokeStyle = 'rgba(220,240,255,.6)';
    for (const l of lines) { c.lineWidth = l.wd * 0.7; c.beginPath(); l.pts.forEach(([x, v], i) => (i ? c.lineTo(x, Y(v)) : c.moveTo(x, Y(v)))); c.stroke(); }
    c.shadowBlur = 0;
  });
  // the collarette ring itself
  c.shadowColor = 'rgba(205,235,255,.9)'; c.shadowBlur = 8; c.strokeStyle = 'rgba(225,242,255,.8)'; c.lineWidth = 3;
  c.beginPath();
  for (let x = 0; x <= W; x += 4) { const v = 0.3 + 0.02 * Math.sin(x / W * TAU * 11) + 0.012 * Math.sin(x / W * TAU * 23 + 1); x ? c.lineTo(x, Y(v)) : c.moveTo(x, Y(v)); }
  c.stroke(); c.shadowBlur = 0;

  // pigment ruff at the pupil margin
  c.fillStyle = '#0d0a10'; c.beginPath(); c.moveTo(0, H);
  for (let x = 0; x <= W; x += 5) c.lineTo(x, Y(0.03 + 0.012 * Math.sin(x * 0.9) + 0.008 * Math.sin(x * 0.37)));
  c.lineTo(W, H); c.closePath(); c.fill();
  // dark limbal ring
  const lg = c.createLinearGradient(0, Y(0.78), 0, 0);
  lg.addColorStop(0, 'rgba(4,12,30,0)'); lg.addColorStop(0.7, 'rgba(4,12,30,.75)'); lg.addColorStop(1, 'rgba(2,6,16,.97)');
  c.fillStyle = lg; c.fillRect(0, 0, W, Y(0.78));
  // fine grain
  for (let i = 0; i < 7000; i++) {
    c.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(0,10,30,.1)';
    c.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 1.5, 1 + rnd() * 1.5);
  }
  return cv;
}

/** Per-frame layer over the base: contraction furrows (deeper when the pupil is wide) and the muscles. */
export function drawIrisTex(c, base, pupil, mus, sph) {
  const W = IW, H = IH, Y = v => (1 - v) * H, cmp = clamp((pupil - 2) / 6, 0, 1);
  c.drawImage(base, 0, 0);
  for (let k = 0; k < 4; k++) {
    const y0 = Y(0.58 + k * 0.1);
    c.beginPath(); for (let x = 0; x <= W; x += 8) { const y = y0 + 3 * Math.sin(x / W * TAU * 9 + k); x ? c.lineTo(x, y) : c.moveTo(x, y); }
    c.strokeStyle = `rgba(3,10,28,${0.06 + 0.42 * cmp})`; c.lineWidth = 2 + cmp * 4; c.stroke();
  }
  if (mus) {   // translucent, so the iris pattern stays visible
    const col = (a, al) => `rgba(${mixRGB(a).map(Math.round).join(',')},${al})`;
    c.fillStyle = col(sph, 0.25 + 0.25 * sph); c.fillRect(0, Y(0.16), W, Y(0) - Y(0.16));
    c.strokeStyle = col(sph, 0.5); c.lineWidth = 1.2;
    for (let k = 1; k < 8; k++) { const y = Y(0.16 * k / 8); c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    c.strokeStyle = col(1 - sph, 0.32); c.lineWidth = 2; c.setLineDash([6, 4]);
    for (let i = 0; i < 180; i++) { const x = (i + 0.5) / 180 * W; c.beginPath(); c.moveTo(x, Y(0.17)); c.lineTo(x, Y(0.96)); c.stroke(); }
    c.setLineDash([]);
  }
}

/** Sclera texture: top row = limbus, bottom = back of the eye. Vessels run from the back towards the cornea. */
export function scleraTexture() {
  const W = 2048, H = 1024, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#d6d8d6'); g.addColorStop(0.03, '#f1ebe3'); g.addColorStop(0.5, '#efe5da'); g.addColorStop(1, '#dcc7b8');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.lineCap = 'round'; c.lineJoin = 'round';
  const vessel = (x, y, ang, n, wd, al) => {
    c.strokeStyle = `rgba(170,42,42,${al})`; c.lineWidth = wd;
    c.beginPath(); c.moveTo(x, y);
    for (let i = 0; i < n && y > 10; i++) {
      ang += (rnd() - 0.5) * 0.6; x += Math.cos(ang) * 9; y += Math.sin(ang) * 9; c.lineTo(x, y);
      if (rnd() < 0.08 && wd > 0.8) { c.stroke(); vessel(x, y, ang + (rnd() < 0.5 ? 0.7 : -0.7), n >> 1, wd * 0.65, al * 0.85); c.strokeStyle = `rgba(170,42,42,${al})`; c.lineWidth = wd; c.beginPath(); c.moveTo(x, y); }
    }
    c.stroke();
  };
  for (let i = 0; i < 26; i++) vessel(rnd() * W, H * (0.35 + rnd() * 0.4), -Math.PI / 2 + (rnd() - 0.5) * 0.8, 25 + rnd() * 40, 0.8 + rnd() * 1.6, 0.1 + rnd() * 0.16);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

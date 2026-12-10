import { t } from '../core/i18n.js';
import { clamp, lerp } from '../core/math.js';
import { mixCol } from '../core/eyeOptics.js';
import { TAU, FONT, fit } from './canvas.js';
import { toU, fmtDist } from './model.js';

/* Small panels in the side column: convergence of the two eyes (top view) and the recent history. */

/** Convergence: both eyes turn in towards the object; the angle grows steeply up close. */
export function drawConv(cv, d, acc) {
  const { c, w, h } = fit(cv);
  c.clearRect(0, 0, w, h);
  const ey = h - 22, ex = 30, cx = w / 2, oy = lerp(h - 58, 14, toU(d));
  const verg = 2 * Math.atan(32 / (d * 1000)) * 180 / Math.PI;
  c.strokeStyle = mixCol(lerp(0.5, 1, acc), 0.9); c.lineWidth = 1.4;
  for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(cx + sx * ex, ey); c.lineTo(cx, oy); c.stroke(); }
  for (const sx of [-1, 1]) {
    const x = cx + sx * ex, a = Math.atan2(oy - ey, cx - x);
    c.fillStyle = '#e8ded3'; c.beginPath(); c.arc(x, ey, 11, 0, TAU); c.fill();
    c.fillStyle = '#3e6c7a'; c.beginPath(); c.arc(x + Math.cos(a) * 8, ey + Math.sin(a) * 8, 4.5, 0, TAU); c.fill();
    c.fillStyle = '#000'; c.beginPath(); c.arc(x + Math.cos(a) * 9, ey + Math.sin(a) * 9, 2, 0, TAU); c.fill();
  }
  const og = c.createRadialGradient(cx, oy, 0, cx, oy, 9);
  og.addColorStop(0, '#fff3c8'); og.addColorStop(1, 'rgba(255,210,100,0)');
  c.fillStyle = og; c.beginPath(); c.arc(cx, oy, 9, 0, TAU); c.fill();
  c.font = FONT(500); c.fillStyle = '#d6d0c8'; c.textAlign = 'left';
  c.fillText(`${t('iris.convAngle')}: ${verg.toFixed(verg < 1 ? 2 : 1)}°`, 10, 18);
  c.textAlign = 'right'; c.fillText(fmtDist(d), w - 10, 18);
}

/** History graph: pupil (mm) and accommodation (D); hist holds up to n samples { p, a }. */
export function drawGraph(cv, hist, n = 240) {
  const { c, w, h } = fit(cv);
  c.clearRect(0, 0, w, h);
  const top = 22, bot = h - 8;
  c.strokeStyle = 'rgba(255,255,255,.07)'; c.lineWidth = 1;
  for (let k = 0; k <= 3; k++) { const y = lerp(top, bot, k / 3); c.beginPath(); c.moveTo(8, y); c.lineTo(w - 8, y); c.stroke(); }
  const line = (get, lo, hi, col) => {
    c.strokeStyle = col; c.lineWidth = 1.8; c.beginPath();
    hist.forEach((p, i) => { const x = lerp(8, w - 8, (i + n - hist.length) / (n - 1)), y = lerp(bot, top, clamp((get(p) - lo) / (hi - lo), 0, 1)); i ? c.lineTo(x, y) : c.moveTo(x, y); });
    c.stroke();
  };
  line(p => p.p, 2, 8, '#f1ebe3');
  line(p => p.a, 0, 4, '#ffcf66');
  c.font = FONT(500); c.textAlign = 'left';
  c.fillStyle = '#f1ebe3'; c.fillText(`— ${t('iris.gPupil')}`, 10, 15);
  c.fillStyle = '#ffcf66'; c.textAlign = 'right'; c.fillText(`— ${t('iris.gAcc')}`, w - 10, 15);
}

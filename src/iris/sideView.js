import { t } from '../core/i18n.js';
import { lerp } from '../core/math.js';
import { CORNEA, corneaX, lensGeom, ciliary, zonuleTargets, irisProfile, sphOf, mixCol, traceRay, RETINA_R } from '../core/eyeOptics.js';
import { TAU, FONT, fit, drawLabels } from './canvas.js';
import { toU, demandOf, fmtDist } from './model.js';

/* Side section of the eye in millimetres, with the light path traced exactly through it. */

/** The object's track in canvas px (left end a, right end b), for dragging the object along it. */
export const track = { a: 0, b: 0 };

/**
 * st: { d, mus, labels } — object distance (m) and the toggles; sim: { acc, pupil } — current lens and pupil;
 * tm — time (s) for the running dashes along the rays.
 */
export function drawSide(cv, st, sim, tm) {
  const { c, w, h } = fit(cv);
  c.clearRect(0, 0, w, h);
  const s = Math.min(w / 36, (h - 120) / 26);
  const gx = w - 15 * s - 6, gy = h / 2 + 2;
  const X = mm => gx + mm * s, Y = mm => gy + mm * s, P = (x, y) => [X(x), Y(y)];
  const acc = sim.acc, sph = sphOf(sim.pupil);
  const L = lensGeom(acc), C = ciliary(acc), I = irisProfile(L, sim.pupil, 24), ZT = zonuleTargets(L);
  const items = [];
  c.lineCap = 'round'; c.lineJoin = 'round';

  // optic nerve with its sheath
  c.fillStyle = '#cdbb9c'; c.strokeStyle = '#8f7d64'; c.lineWidth = 1.5;
  c.beginPath(); c.rect(X(10.8), Y(-0.9), 6 * s, 3.4 * s); c.fill(); c.stroke();
  c.strokeStyle = 'rgba(120,100,80,.5)'; c.lineWidth = 0.8;
  for (let k = 1; k < 4; k++) { c.beginPath(); c.moveTo(X(11), Y(-0.9 + k * 0.85)); c.lineTo(X(16.8), Y(-0.9 + k * 0.85)); c.stroke(); }
  // vitreous with the hyaloid canal
  const vg = c.createRadialGradient(X(2), Y(0), 0, X(0), Y(0), 12 * s);
  vg.addColorStop(0, '#1e2a35'); vg.addColorStop(1, '#141c24');
  c.fillStyle = vg; c.beginPath(); c.arc(X(0), Y(0), 11.4 * s, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(160,190,210,.12)'; c.lineWidth = 1; c.setLineDash([4, 5]);
  c.beginPath(); c.moveTo(X(L.xp), Y(-0.9)); c.quadraticCurveTo(X(5), Y(-1.4), X(10.6), Y(-0.3));
  c.moveTo(X(L.xp), Y(0.9)); c.quadraticCurveTo(X(5), Y(1.6), X(10.6), Y(2)); c.stroke(); c.setLineDash([]);
  // choroid + retina (to the ora serrata), fovea, optic disc
  const a1 = 0.95;
  c.strokeStyle = '#4b211b'; c.lineWidth = 0.4 * s;
  c.beginPath(); c.arc(X(0), Y(0), 11.25 * s, Math.PI + a1, Math.PI - a1); c.stroke();
  c.strokeStyle = '#c4675a'; c.lineWidth = 0.32 * s;
  c.beginPath(); c.arc(X(0), Y(0), 10.9 * s, Math.PI + a1, -0.03); c.stroke();
  c.beginPath(); c.arc(X(0), Y(0), 10.9 * s, 0.2, Math.PI - a1); c.stroke();
  c.fillStyle = '#e0c9a6'; c.beginPath(); c.ellipse(X(10.95), Y(0.8), 0.25 * s, 0.85 * s, 0, 0, TAU); c.fill();
  c.strokeStyle = '#8f2f28'; c.lineWidth = 0.25 * s;
  c.beginPath(); c.arc(X(11.25), Y(0), 0.45 * s, Math.PI * 0.6, Math.PI * 1.4); c.stroke();
  // sclera
  const a0 = Math.asin(5.9 / 12);
  c.strokeStyle = '#e6dccf'; c.lineWidth = 0.6 * s;
  c.beginPath(); c.arc(X(0), Y(0), 11.7 * s, Math.PI + a0, Math.PI - a0); c.stroke();
  // anterior chamber (aqueous)
  c.save(); c.beginPath(); c.rect(0, Y(-6.2), X(-8.3), 12.4 * s); c.clip();
  c.fillStyle = 'rgba(120,175,210,.12)'; c.beginPath(); c.arc(X(CORNEA.cp), Y(0), CORNEA.rp * s, 0, TAU); c.fill();
  c.restore();

  for (const sg of [-1, 1]) {
    const Q = (x, y) => P(x, y * sg);
    // ciliary body (pigmented) and its processes
    c.fillStyle = '#3a2321';
    c.beginPath(); c.moveTo(...Q(...C.Rt)); c.lineTo(...Q(...C.Sp)); c.lineTo(...Q(-2.5, 11.15)); c.lineTo(...Q(-3.2, 10.4)); c.lineTo(...Q(...C.C)); c.closePath(); c.fill();
    c.fillStyle = '#5a332e';
    for (const p of C.tips) { const [x, y] = Q(...p); c.beginPath(); c.ellipse(x, y, 0.3 * s, 0.45 * s, 0, 0, TAU); c.fill(); }
    // ciliary muscle with its longitudinal, radial and circular fibres
    c.fillStyle = mixCol(lerp(0.35, 1, acc), 0.95);
    c.beginPath(); c.moveTo(...Q(...C.Sp)); c.quadraticCurveTo(...Q(-6.9, 9.5), ...Q(...C.B)); c.lineTo(...Q(...C.C)); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255,240,230,.35)'; c.lineWidth = 0.8;
    for (const f of [0.15, 0.4, 0.65]) { c.beginPath(); c.moveTo(...Q(...C.Sp)); c.lineTo(...Q(lerp(C.B[0], C.C[0], f), lerp(C.B[1], C.C[1], f))); c.stroke(); }
    c.fillStyle = 'rgba(255,240,230,.55)';
    for (let k = 0; k < 4; k++) { const [x, y] = Q(lerp(C.C[0], C.Sp[0], 0.2 + k * 0.08) + 0.15 * (k % 2), lerp(C.C[1], C.Sp[1], 0.2 + k * 0.08)); c.beginPath(); c.arc(x, y, 1.6, 0, TAU); c.fill(); }
    // zonules: taut and straight when the muscle is relaxed, slack and bowed when it contracts
    c.strokeStyle = `rgba(235,225,195,${lerp(0.85, 0.5, acc)})`; c.lineWidth = 0.9;
    C.tips.forEach((p, k) => ZT.forEach((q, j) => {
      const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, dx = q[0] - p[0], dy = q[1] - p[1], m = Math.hypot(dx, dy) || 1;
      const sag = acc * 0.4 * ((k + j) % 2 ? 1 : -1);
      c.beginPath(); c.moveTo(...Q(...p)); c.quadraticCurveTo(...Q(mx - dy / m * sag * 2, my + dx / m * sag * 2), ...Q(...q)); c.stroke();
    }));
    if (sg > 0) {
      const [x, y] = Q((C.Sp[0] + C.B[0] + C.C[0]) / 3, (C.Sp[1] + C.B[1] + C.C[1]) / 3);
      items.push({ x, y, text: t('iris.cil'), g: 'b', col: mixCol(lerp(0.35, 1, acc)) });
      const [px, py] = Q(...C.tips[2]); items.push({ x: px, y: py, text: t('iris.ciliaryBody'), g: 'b' });
    } else {
      const q = ZT[1], p = C.tips[1], [x, y] = Q((p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
      items.push({ x, y, text: t('iris.zon'), g: 't' });
    }
  }

  // lens: capsule, cortex, nucleus
  const lensPath = k => {
    const xc = (L.xa + L.xp) / 2, N = 28;
    c.beginPath();
    for (let i = 0; i <= N; i++) { const y = -L.b + 2 * L.b * i / N, x = L.front(y); i ? c.lineTo(X(xc + (x - xc) * k), Y(y * k)) : c.moveTo(X(xc + (x - xc) * k), Y(y * k)); }
    for (let i = N; i >= 0; i--) { const y = -L.b + 2 * L.b * i / N; c.lineTo(X(xc + (L.back(y) - xc) * k), Y(y * k)); }
    c.closePath();
  };
  const lc = X((L.xa + L.xp) / 2);
  const lgr = c.createRadialGradient(lc, Y(0), 0, lc, Y(0), L.b * s);
  lgr.addColorStop(0, 'rgba(240,226,180,.6)'); lgr.addColorStop(0.55, 'rgba(210,222,235,.32)'); lgr.addColorStop(1, 'rgba(200,220,240,.18)');
  lensPath(1); c.fillStyle = lgr; c.fill(); c.strokeStyle = 'rgba(232,242,252,.9)'; c.lineWidth = 1.4; c.stroke();
  c.strokeStyle = 'rgba(240,226,190,.35)'; c.lineWidth = 1;
  for (const k of [0.78, 0.55]) { lensPath(k); c.stroke(); }
  items.push({ x: X(L.xe - 0.3), y: Y(-L.b * 0.55), text: `${t('iris.lens')} ${L.T.toFixed(1)} ${t('iris.mm')}`, g: 't' });

  // iris with the dilator (back) and sphincter (margin)
  for (const sg of [-1, 1]) {
    const Q = (x, y) => P(x, y * sg), N = I.front.length - 1;
    c.beginPath(); I.front.forEach((p, i) => (i ? c.lineTo(...Q(...p)) : c.moveTo(...Q(...p))));
    for (let i = N; i >= 0; i--) c.lineTo(...Q(...I.back[i]));
    c.closePath(); c.fillStyle = '#3e6c7a'; c.fill();
    c.strokeStyle = '#6f9aa6'; c.lineWidth = 1; c.beginPath(); I.front.forEach((p, i) => (i ? c.lineTo(...Q(...p)) : c.moveTo(...Q(...p)))); c.stroke();
    c.strokeStyle = '#2a1408'; c.lineWidth = 2; c.beginPath(); I.back.forEach((p, i) => (i ? c.lineTo(...Q(...p)) : c.moveTo(...Q(...p)))); c.stroke();
    if (st.mus) {
      const at = (f, k) => { const b = I.base(f), d = I.th(f) * k; return [b[0] + I.nx * d, b[1] + I.ny * d]; };
      c.strokeStyle = mixCol(1 - sph); c.lineWidth = 2; c.beginPath();
      for (let i = 4; i < N; i++) { const p = Q(...at(i / N, 0.22)); i > 4 ? c.lineTo(...p) : c.moveTo(...p); }
      c.stroke();
      const sp = Q(...at(0.07, 0.5)), rr = (0.22 + 0.16 * sph) * s;
      c.fillStyle = mixCol(sph); c.beginPath(); c.ellipse(sp[0], sp[1], rr * 0.85, rr * 1.15, 0, 0, TAU); c.fill();
      if (sg > 0) {
        items.push({ x: sp[0], y: sp[1], text: t('iris.sph'), g: 'b', col: mixCol(sph) });
        const dp = Q(...at(0.6, 0.22)); items.push({ x: dp[0], y: dp[1], text: t('iris.dil'), g: 'b', col: mixCol(1 - sph) });
      }
    }
    if (sg < 0) { const [x, y] = Q(...I.front[14]); items.push({ x, y, text: t('iris.irisWord'), g: 't' }); }
  }

  // cornea
  const al = Math.asin(5.9 / CORNEA.ra), be = Math.asin(5.6 / CORNEA.rp);
  c.beginPath(); c.arc(X(CORNEA.ca), Y(0), CORNEA.ra * s, Math.PI - al, Math.PI + al);
  c.arc(X(CORNEA.cp), Y(0), CORNEA.rp * s, Math.PI + be, Math.PI - be, true); c.closePath();
  c.fillStyle = 'rgba(175,215,245,.22)'; c.fill(); c.strokeStyle = 'rgba(195,228,255,.9)'; c.lineWidth = 1.3; c.stroke();
  items.push({ x: X(corneaX(-3.2)), y: Y(-3.2), text: t('iris.cornea'), g: 't' });
  items.push({ x: X(-11.1), y: Y(-1.6), text: t('iris.chamber'), g: 't' });
  items.push({ x: X(4), y: Y(4.5), text: t('iris.vitreous'), g: 'b' });
  items.push({ x: X(10.9 * Math.cos(0.75)), y: Y(10.9 * Math.sin(0.75)), text: t('iris.retina'), g: 'b' });
  items.push({ x: X(14), y: Y(2.5), text: t('iris.nerve'), g: 'b' });

  // light: exact ray tracing — Snell's law at the 4 optical surfaces with real refractive indices
  // (eyeOptics.traceRay). The object is an upright arrow; the eye forms an INVERTED image on the retina, sharp
  // once the lens has accommodated for the distance (while it lags, each bundle smears into a blur patch).
  // Rays outside the pupil are stopped by the iris.
  track.a = X(-14.5); track.b = 18;
  const obx = lerp(track.a, track.b, toU(st.d)), xo = (obx - gx) / s;       // arrow position, mm
  const apex = corneaX(0), Dmm = st.d * 1000, TH = 5 * Math.PI / 180;      // the arrow tip is 5° off the axis
  const NODAL = apex + 7.1;                                                   // rays through the nodal point keep their angle
  const tipH = Math.tan(TH) * (NODAL - xo);                                   // drawn arrow height matching that angle
  const bundles = [
    { O: [apex - Dmm, 0], col: '255,214,110' },                  // from the arrow's base (on the axis)
    { O: [apex - Dmm, -Dmm * Math.tan(TH)], col: '120,210,255' } // from its tip
  ];
  for (const B of bundles) {
    const res = [];
    for (let i = 0; i <= 60; i++) {
      const yc = -5.6 + 11.2 * i / 60, T = [corneaX(yc) - 0.02, yc];
      let dx = T[0] - B.O[0], dy = T[1] - B.O[1]; const m = Math.hypot(dx, dy); dx /= m; dy /= m;
      const r = traceRay(L, T, [dx, dy], sim.pupil);
      r.start = [xo, T[1] + dy * (xo - T[0]) / dx];   // drawn from the arrow's x along the true direction
      res.push(r);
    }
    const pass = res.filter(r => r.ok), i0 = res.indexOf(pass[0]), i1 = res.indexOf(pass[pass.length - 1]);
    B.pass = pass;
    B.show = pass.length ? [0, 0.25, 0.5, 0.75, 1].map(f => pass[Math.round(f * (pass.length - 1))]) : [];
    B.blocked = pass.length ? [res[i0 - 5], res[i1 + 5]].filter(r => r && r.blocked) : [];
    const ys = pass.map(r => r.end[1]);
    B.yMin = Math.min(...ys); B.yMax = Math.max(...ys); B.y = ys.reduce((p, q) => p + q, 0) / (ys.length || 1);
  }
  const drawRay = r => { c.beginPath(); c.moveTo(...P(...r.start)); r.pts.forEach(q => c.lineTo(...P(...q))); c.stroke(); };
  for (const B of bundles) {
    c.strokeStyle = `rgba(${B.col},.25)`; c.lineWidth = 1; c.setLineDash([3, 4]); B.blocked.forEach(drawRay); c.setLineDash([]);
    c.strokeStyle = `rgba(${B.col},.35)`; c.lineWidth = 1.2; B.show.forEach(drawRay);
    c.strokeStyle = `rgba(${B.col},.95)`; c.lineWidth = 1.6; c.setLineDash([5, 15]); c.lineDashOffset = -tm * 70;
    B.show.forEach(drawRay); c.setLineDash([]);
  }
  // the image on the retina: each bundle lands as a point when sharp, as a smear when not; the arrow is inverted
  const retX = y => Math.sqrt(RETINA_R ** 2 - y * y);
  for (const B of bundles) {
    if (!B.pass.length) continue;
    c.strokeStyle = `rgba(${B.col},.95)`; c.lineWidth = 4;
    c.beginPath(); c.moveTo(...P(retX(B.yMin) - 0.05, B.yMin - 0.03)); c.lineTo(...P(retX(B.yMax) - 0.05, B.yMax + 0.03)); c.stroke();
  }
  const [bb, tb] = bundles;
  // in focus = the lens is within the eye's depth of focus (≈ 0.25 D) of what the distance needs
  const ok = Math.abs(sim.acc - demandOf(st.d)) * 4 < 0.25;
  if (bb.pass.length && tb.pass.length) {
    const p0 = P(retX(bb.y) - 0.45, bb.y), p1 = P(retX(tb.y) - 0.45, tb.y), dir = Math.sign(p1[1] - p0[1]) || 1;
    c.strokeStyle = c.fillStyle = ok ? '#fff3c8' : 'rgba(255,243,200,.45)'; c.lineWidth = 2.5;
    c.beginPath(); c.moveTo(...p0); c.lineTo(p1[0], p1[1] - dir * 5); c.stroke();
    c.beginPath(); c.moveTo(...p1); c.lineTo(p1[0] - 4, p1[1] - dir * 8); c.lineTo(p1[0] + 4, p1[1] - dir * 8); c.closePath(); c.fill();
    items.push({ x: p1[0], y: p1[1], text: t('iris.image'), g: 'b', col: '#fff3c8' });
  }

  // the object (an upright arrow) and its distance track
  const ty = Y(9.5);
  c.strokeStyle = 'rgba(241,235,227,.25)'; c.lineWidth = 1;
  c.beginPath(); c.moveTo(track.b, ty); c.lineTo(track.a, ty); c.stroke();
  c.font = FONT(400); c.textAlign = 'center'; c.fillStyle = 'rgba(154,160,168,.95)';
  let lastX = Infinity;
  for (const d of [0.25, 0.5, 1, 2, 5, 10, 30, 100]) {
    const x = lerp(track.a, track.b, toU(d));
    if (lastX - x < 40) continue;   // too tight on a narrow panel
    lastX = x;
    c.beginPath(); c.moveTo(x, ty - 4); c.lineTo(x, ty + 4); c.stroke();
    c.fillText(fmtDist(d), x, ty + 17);
  }
  c.fillText(t('iris.drag'), (track.a + track.b) / 2, ty - 12);
  c.strokeStyle = 'rgba(255,214,110,.35)'; c.setLineDash([2, 4]);
  c.beginPath(); c.moveTo(obx, Y(0) + 6); c.lineTo(obx, ty); c.stroke(); c.setLineDash([]);
  c.strokeStyle = '#f1ebe3'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(obx, Y(0)); c.lineTo(obx, Y(-tipH) + 8); c.stroke();
  c.fillStyle = 'rgb(120,210,255)'; c.beginPath(); c.moveTo(obx, Y(-tipH)); c.lineTo(obx - 6, Y(-tipH) + 11); c.lineTo(obx + 6, Y(-tipH) + 11); c.closePath(); c.fill();
  c.fillStyle = 'rgb(255,214,110)'; c.beginPath(); c.arc(obx, Y(0), 4, 0, TAU); c.fill();
  c.fillStyle = '#fff3c8'; c.beginPath(); c.arc(obx, ty, 4.5, 0, TAU); c.fill();
  c.font = FONT(600); c.fillStyle = '#f1ebe3'; c.fillText(fmtDist(st.d), obx, Y(-tipH) - 10);

  if (st.labels) drawLabels(c, items, w, 46, h - 44);
  c.textAlign = 'center'; c.font = '600 15px "Golos Text", system-ui';
  const msg = `${t('iris.lensPower')} +${(sim.acc * 4).toFixed(1)} ${t('iris.dpt')} · ${ok ? t('iris.focusOk') : t('iris.focusAdj')}`;
  const mw = c.measureText(msg).width;
  if (mw > w - 20) c.font = `600 ${Math.floor(15 * (w - 20) / mw)}px "Golos Text", system-ui`;
  c.fillStyle = ok ? '#f1ebe3' : '#ffcf66';
  c.fillText(msg, w / 2, h - 12);
}

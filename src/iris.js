import './styles/main.css';
import './styles/iris.css';
import { t, setLang, onLang, applyStatic, LOCALES, getLang } from './core/i18n.js';
import { clamp, lerp, damp } from './core/math.js';
import { lensGeom, sphOf, mixCol } from './core/eyeOptics.js';
import { IrisEye3D } from './three/IrisEye3D.js';
import { fit, drawLabels } from './iris/canvas.js';
import { toDist, toU, demandOf, pupilOf, fmtDist } from './iris/model.js';
import { drawSide, track } from './iris/sideView.js';
import { drawConv, drawGraph } from './iris/panels.js';
import { boot } from './ui/boot.js';
import { bindOled, onOled } from './ui/oled.js';

boot.code();

/*
 * Near / far page: the accommodation triad seen up close.
 *  - pupil: sphincter pupillae (ring at the pupil margin) narrows it for near objects and bright light,
 *    dilator pupillae (radial fibres on the back of the iris) widens it for far objects and dim light;
 *  - ciliary muscle contracts for near, the zonules slacken and the lens rounds up (more dioptres);
 *  - both eyes turn in (medial recti).
 * Left: a real 3D eye (three.js). Right: a 2D section with the light path. Red — contracting, blue — stretched.
 */

const $ = s => document.querySelector(s);
const st = { d: 3, light: 0.5, auto: true, mus: true, labels: true, cut: false, view: 'both', autoT: 0 };
const sim = { pupil: 4.5, acc: 0.1, time: 0 };
const HIST = [];
const dom = {
  cv3d: $('#cv3d'), cvLab: $('#cvLab'), cvSide: $('#cvSide'), cvConv: $('#cvConv'), cvGraph: $('#cvGraph'),
  read: $('#read'), explain: $('#explain'), vDist: $('#vDist'), vLight: $('#vLight')
};
const setText = (el, s) => { if (el.textContent !== s) el.textContent = s; };

/* ---------------- 3D eye + its labels ---------------- */
let eye3d = null;
try { eye3d = new IrisEye3D(dom.cv3d); } catch (e) { console.error(e); }
onOled(on => eye3d?.setOled(on));
bindOled($('#tOled'));

function draw3dLabels() {
  const { c, w, h } = fit(dom.cvLab);
  c.clearRect(0, 0, w, h);
  if (eye3d) {
    c.fillStyle = '#f1ebe3'; c.font = '600 15px "Golos Text", system-ui'; c.textAlign = 'center';
    c.fillText(`${t('iris.pupil')} ${sim.pupil.toFixed(1)} ${t('iris.mm')} · ${t('iris.lens')} ${lensGeom(sim.acc).T.toFixed(1)} ${t('iris.mm')}`, w / 2, h - 12);
  }
  if (!st.labels || !eye3d) return;
  const A = eye3d.anchors(), sph = sphOf(sim.pupil), cil = mixCol(lerp(0.35, 1, sim.acc));
  const names = { cornea: t('iris.cornea'), iris: t('iris.irisWord'), lens: t('iris.lens'), cil: t('iris.cil'), zon: t('iris.zon'), retina: t('iris.retina') };
  const cols = { cil };
  if (st.mus) { names.sph = t('iris.sph'); names.dil = t('iris.dil'); cols.sph = mixCol(sph); cols.dil = mixCol(1 - sph); }
  if (!st.cut) { delete names.cil; delete names.zon; delete names.retina; delete names.lens; }
  const items = Object.entries(names).filter(([k]) => A[k]?.vis).map(([k, text]) => ({ x: A[k].x, y: A[k].y, text, g: A[k].y < h / 2 ? 't' : 'b', col: cols[k] }));
  drawLabels(c, items, w, 46, h - 44);
}

/* ---------------- muscle readouts ---------------- */
function readouts() {
  const sph = sphOf(sim.pupil), acc = sim.acc;
  const row = (name, a, word) => `<div class="ir-m"><span>${name}</span><span>${word}</span><div class="bar"><i style="width:${Math.round(a * 100)}%;background:${mixCol(a)}"></i></div></div>`;
  const state = a => (a > 0.6 ? t('iris.contract') : a < 0.35 ? t('iris.stretch') : t('iris.relax'));
  const on = a => (a > 0.25 ? t('iris.contract') : t('iris.relax'));   // 0.25 ≙ 1 m, same split as the text
  const html =
    row(t('iris.sph'), sph, state(sph)) +
    row(t('iris.dil'), 1 - sph, state(1 - sph)) +
    row(t('iris.cil'), acc, on(acc)) +
    row(t('iris.mr'), acc, on(acc));
  if (html !== readouts.html) { readouts.html = html; dom.read.innerHTML = html; }   // DOM only on change
  setText(dom.explain, t(st.d < 1 ? 'iris.howNear' : 'iris.howFar'));
}

/* ---------------- controls ---------------- */
const distEl = $('#dist'), lightEl = $('#light');
distEl.oninput = () => { st.d = toDist(+distEl.value); setAuto(false); };
lightEl.oninput = () => { st.light = +lightEl.value; };
const tog = (id, key) => { const b = $(id); const set = v => { st[key] = v; b.setAttribute('aria-pressed', v); }; b.onclick = () => set(!st[key]); set(st[key]); return set; };
const setAuto = tog('#tAuto', 'auto');
tog('#tMus', 'mus');
tog('#tLab', 'labels');
tog('#tCut', 'cut');
distEl.value = toU(st.d); lightEl.value = st.light;

// layout: both views, only the 3D eye, or only the section — each alone gets the whole width
const viewSeg = $('#viewSeg');
function setView(v) {
  st.view = v;
  $('#ir').dataset.view = v;
  viewSeg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
}
viewSeg.onclick = e => { const b = e.target.closest('[data-v]'); if (b) setView(b.dataset.v); };
setView(st.view);

// drag the object (light source) along its track in the section view
const cvSide = dom.cvSide;
const trackU = e => { const r = cvSide.getBoundingClientRect(), x = e.clientX - r.left; return x > track.a + 20 ? null : clamp((x - track.a) / (track.b - track.a), 0, 1); };
let dragging = false;
cvSide.addEventListener('pointerdown', e => { const u = trackU(e); if (u == null) return; dragging = true; cvSide.setPointerCapture?.(e.pointerId); setAuto(false); st.d = toDist(u); distEl.value = u; });
cvSide.addEventListener('pointermove', e => {
  const u = trackU(e);
  cvSide.style.cursor = u != null || dragging ? 'ew-resize' : 'default';
  if (dragging && u != null) { st.d = toDist(u); distEl.value = u; }
});
for (const ev of ['pointerup', 'pointercancel']) cvSide.addEventListener(ev, () => { dragging = false; });

function buildLang() {
  $('#lang').innerHTML = Object.entries(LOCALES).map(([id, d]) => `<button data-lang="${id}" title="${d.meta.name}">${d.meta.short}</button>`).join('');
  $('#lang').onclick = e => { const b = e.target.closest('[data-lang]'); if (b) setLang(b.dataset.lang); };
}
function texts() {
  applyStatic();
  document.title = t('iris.title');
  document.querySelectorAll('#lang button').forEach(b => b.classList.toggle('on', b.dataset.lang === getLang()));
}
buildLang(); texts(); onLang(texts);

/* ---------------- loop ---------------- */
let last = performance.now(), uiT = 1, histT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (!frame.seen) {
    frame.seen = true; performance.mark('first-frame');
    boot.scene(); requestAnimationFrame(() => boot.done());   // the first frame is drawn: hide the loading screen
  }
  const dt = clamp((now - last) / 1000, 0, 0.05); last = now;
  const tm = (sim.time += dt);
  if (st.auto) {
    // the object comes close, holds, goes far, holds: 16 s cycle
    st.autoT = (st.autoT + dt) % 16;
    const k = st.autoT, u = k < 5 ? 0.5 - 0.5 * Math.cos(Math.PI * k / 5) : k < 8 ? 1 : k < 13 ? 0.5 + 0.5 * Math.cos(Math.PI * (k - 8) / 5) : 0;
    st.d = toDist(1 - u);
    distEl.value = toU(st.d);
  }
  const dem = demandOf(st.d), p = pupilOf(st.light, dem);
  sim.pupil = damp(sim.pupil, p, p < sim.pupil ? 4 : 1.8, dt);   // constriction is quicker than dilation
  sim.acc = damp(sim.acc, dem, 2.6, dt);                          // the lens takes ~0.5–1 s

  setText(dom.vDist, fmtDist(st.d));
  setText(dom.vLight, `${Math.round(st.light * 100)}%`);
  if (st.view !== 'sec' && eye3d) {
    eye3d.update({ pupil: sim.pupil, acc: sim.acc, sph: sphOf(sim.pupil), mus: st.mus, cut: st.cut });
    eye3d.render();   // draws only if something changed
    draw3dLabels();
  }
  if (st.view !== '3d') drawSide(dom.cvSide, st, sim, tm);
  drawConv(dom.cvConv, st.d, sim.acc);
  if ((histT += dt) > 0.05) { histT = 0; HIST.push({ p: sim.pupil, a: sim.acc * 4 }); if (HIST.length > 240) HIST.shift(); drawGraph(dom.cvGraph, HIST); }
  if ((uiT += dt) > 0.1) { uiT = 0; readouts(); }
}
requestAnimationFrame(frame);

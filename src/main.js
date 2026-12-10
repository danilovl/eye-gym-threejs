import './styles/main.css';
import * as THREE from 'three';
import { cfg, setCfg } from './core/store.js';
import { t, setLang, onLang, applyStatic, LOCALES, getLang } from './core/i18n.js';
import { say, beep, hush } from './core/voice.js';
import { createTrainer, PREP } from './core/trainer.js';
import { clamp, lerp, damp } from './core/math.js';
import { MUS, muscleActs } from './data/muscles.js';
import { PATHS, P } from './data/paths.js';
import { PROGRAMS, EXMAP } from './data/exercises.js';
import { FaceScene } from './three/FaceScene.js';
import { AnatomyScene } from './three/AnatomyScene.js';
import { renderSidebar, markActive } from './ui/sidebar.js';
import { MusclePanel } from './ui/musclePanel.js';
import { renderCard } from './ui/card.js';
import { MidText, workingText, setPlayIcon, fmt } from './ui/hud.js';
import { FullscreenDot } from './ui/fullscreen.js';
import { setText, onScreen } from './ui/dom.js';
import { boot } from './ui/boot.js';
import { bindOled, onOled } from './ui/oled.js';

boot.code();

const $ = s => document.querySelector(s);
const ui = { sel: null, tab: 'ex', focus: false, big: false, done: null, resetTrail: true };

/* ---------------- training ---------------- */
const trainer = createTrainer({
  onBegin(r) {
    ui.done = null; ui.resetTrail = true;
    renderHeader(); markActive($('#side'), r.ex.id, r.prog?.id);
    if (!ui.sel) ui.tab = 'ex';
    refreshCard(); refreshPlay();
    say(t(`ex.${r.ex.id}.name`) + '. ' + t(`ex.${r.ex.id}.text`));
  },
  onSkip(dir) { beep(dir > 0 ? 720 : 520); },
  onFinish(r) {
    ui.done = { prog: r.prog?.id || null };
    renderHeader(); markActive($('#side'), null, null);
    beep(880, 0.25); say(t('ui.doneVoice'));
    refreshPlay(); refreshCard();
  },
  onStop() {
    hush(); ui.done = null;
    renderHeader(); markActive($('#side'), null, null);
    refreshPlay(); refreshCard();
  },
  onPause(r) { if (r.paused) hush(); refreshPlay(); }
});
const run = trainer.run;

function startProgram(id) { const p = PROGRAMS.find(x => x.id === id); if (p) trainer.start(p.items, p); }
function startExercise(id) { if (EXMAP[id]) trainer.start([{ id }], null); }

function renderHeader() {
  const set = (sel, v) => { $(sel).textContent = v; };
  if (run.active) {
    const id = run.ex.id;
    set('#exGroup', (run.prog ? t('progs.' + run.prog.id) + ' · ' : '') + t('groups.' + run.ex.group));
    set('#exName', t(`ex.${id}.name`));
    set('#exText', t(`ex.${id}.text`));
    set('#step', run.queue.length > 1 ? t('ui.step', { i: run.qi + 1, n: run.queue.length }) : '');
  } else if (ui.done) {
    set('#exGroup', t('ui.done'));
    set('#exName', ui.done.prog ? t('ui.doneProg', { name: t('progs.' + ui.done.prog) }) : t('ui.doneEx'));
    set('#exText', t('ui.doneText'));
    set('#step', '');
  } else {
    set('#exGroup', t('ui.freeGroup'));
    set('#exName', t('ui.freeTitle'));
    set('#exText', t('ui.freeText'));
    set('#step', '');
  }
}
const refreshPlay = () => setPlayIcon(run.active && !run.paused, run.active);
const refreshCard = () => renderCard($('#card'), { tab: ui.tab, sel: ui.sel, exId: run.ex?.id || null });

/* ---------------- muscle selection ---------------- */
function selectMuscle(k, toggle = true) {
  if (toggle && k && ui.sel === k) k = null;
  ui.sel = k;
  panel.setSelected(k);
  anat?.markSelected(k);
  if (k) ui.tab = 'mus';
  else if (ui.tab === 'mus') ui.tab = run.ex ? 'ex' : 'how';
  refreshCard();
}

/* ---------------- UI ---------------- */
const panel = new MusclePanel($('#bars'), k => selectMuscle(k));
const mid = new MidText($('#mid'));

function buildLangSwitch() {
  $('#lang').innerHTML = Object.entries(LOCALES).map(([id, d]) => `<button data-lang="${id}" title="${d.meta.name}">${d.meta.short}</button>`).join('');
  $('#lang').onclick = e => { const b = e.target.closest('[data-lang]'); if (b) setLang(b.dataset.lang); };
}
function markLang() { document.querySelectorAll('#lang button').forEach(b => b.classList.toggle('on', b.dataset.lang === getLang())); }

function renderAllText() {
  applyStatic();
  markLang();
  renderSidebar($('#side'), { exId: run.ex?.id, progId: run.prog?.id });
  panel.render(); panel.setSelected(ui.sel);
  renderHeader(); refreshCard(); refreshPlay();
  anat?.setLabelTexts((kind, key) => (kind === 'm' ? t(`muscles.${key}.name`) : t(`labels.${key}`)));
  $('#bExpand').setAttribute('aria-label', ui.big ? t('ui.collapse') : t('ui.expand'));
  $('#anatTitle').textContent = t(cfg.anatSide === 'L' ? 'ui.anatTitleL' : 'ui.anatTitleR');
  mid.key = null; anatHint = null;
}
onLang(renderAllText);

document.addEventListener('click', e => {
  if (e.target.closest('[data-free]')) { if (run.active) trainer.stop(); ui.done = null; renderHeader(); return; }
  const c = e.target.closest('[data-cam]'); if (c) { face?.setView(c.dataset.cam); markCam(); return; }
  const p = e.target.closest('[data-prog]'); if (p) { startProgram(p.dataset.prog); return; }
  const x = e.target.closest('[data-ex]'); if (x) startExercise(x.dataset.ex);
});
$('#card').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { ui.tab = b.dataset.tab; refreshCard(); } });
$('#bPlay').onclick = () => (run.active ? trainer.togglePause() : startProgram('full'));
$('#bNext').onclick = () => trainer.next(1);
$('#bPrev').onclick = () => trainer.next(-1);
$('#bStop').onclick = () => trainer.stop();
$('#views').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) anat?.setView(b.dataset.view); });

function bindToggle(sel, key, after) {
  const b = $(sel); b.setAttribute('aria-pressed', cfg[key]);
  b.onclick = () => { setCfg(key, !cfg[key]); b.setAttribute('aria-pressed', cfg[key]); after?.(); };
}
bindToggle('#tVoice', 'voice', () => { if (!cfg.voice) hush(); });
bindToggle('#tXray', 'xray');
bindToggle('#tRays', 'rays');
bindToggle('#tLabels', 'labels');
const applyHints = () => document.body.classList.toggle('no-hints', !cfg.hints);
bindToggle('#tHints', 'hints', applyHints);
applyHints();

/* right / left eye in the anatomy view */
function setAnatSide(side) {
  setCfg('anatSide', side);
  anat?.setSide(side);
  document.querySelectorAll('#anatSide button').forEach(b => b.classList.toggle('on', b.dataset.side === side));
  $('#anatTitle').textContent = t(side === 'L' ? 'ui.anatTitleL' : 'ui.anatTitleR');
}
$('#anatSide').addEventListener('click', e => { const b = e.target.closest('[data-side]'); if (b) setAnatSide(b.dataset.side); });

/* seek bar: click or drag to move within the current exercise */
const seekEl = $('#seek');
function seekTo(clientX) {
  if (!run.active) return;
  const b = seekEl.getBoundingClientRect(), f = clamp((clientX - b.left) / b.width, 0, 1);
  run.t = PREP + Math.min(f * run.dur, run.dur - 0.05);
  ui.resetTrail = true;
}
seekEl.addEventListener('pointerdown', e => { try { seekEl.setPointerCapture(e.pointerId); } catch { /* synthetic event */ } seekEl.classList.add('drag'); seekTo(e.clientX); });
seekEl.addEventListener('pointermove', e => { if (seekEl.classList.contains('drag')) seekTo(e.clientX); });
for (const ev of ['pointerup', 'pointercancel']) seekEl.addEventListener(ev, () => seekEl.classList.remove('drag'));
seekEl.addEventListener('keydown', e => {
  if (!run.active || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
  e.preventDefault(); e.stopPropagation();
  run.t = clamp(Math.max(run.t, PREP) + (e.key === 'ArrowRight' ? 5 : -5), PREP, PREP + run.dur - 0.05);
  ui.resetTrail = true;
});

function toggleFocus() {
  ui.focus = !ui.focus;
  document.body.classList.toggle('focus', ui.focus);
  $('#tFocus').setAttribute('aria-pressed', ui.focus);
}
$('#tFocus').onclick = toggleFocus;

/* full-screen mode: only the dot, over the whole screen */
const fsDot = new FullscreenDot({ onEnter: () => { if (!run.active) startProgram('full'); } });
$('#tFocus').setAttribute('aria-pressed', false);

function toggleBig() {
  ui.big = !ui.big;
  document.body.classList.toggle('anat-big', ui.big);
  $('#bExpand').setAttribute('aria-label', ui.big ? t('ui.collapse') : t('ui.expand'));
}
$('#bExpand').onclick = toggleBig;

const speedSeg = $('#speed');
const markSpeed = () => speedSeg.querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.v === cfg.speed));
speedSeg.onclick = e => { const b = e.target.closest('button'); if (b) { setCfg('speed', +b.dataset.v); markSpeed(); } };
markSpeed();

const opac = $('#opac'); opac.value = cfg.opacity;
opac.oninput = () => setCfg('opacity', +opac.value);

document.addEventListener('keydown', e => {
  if (e.target.closest('input')) return;
  if (e.code === 'Space') { e.preventDefault(); run.active ? trainer.togglePause() : startProgram('full'); }
  else if (e.key === 'ArrowRight') trainer.next(1);
  else if (e.key === 'ArrowLeft') trainer.next(-1);
  else if (e.code === 'KeyF') toggleFocus();
  else if (e.key === 'Escape') { if (fsDot.on) fsDot.set(false); else if (ui.big) toggleBig(); else if (ui.focus) toggleFocus(); else if (ui.sel) selectMuscle(null); }
});

/* cursor anywhere on the page drives free mode */
let pointer = null;
// the canvas rect is read here, on the event, not in every frame (that would force a layout each frame)
window.addEventListener('pointermove', e => {
  if (!face) return;
  const cv = face.r.domElement.getBoundingClientRect();
  pointer = { nx: (e.clientX - cv.left) / cv.width * 2 - 1, ny: -(e.clientY - cv.top) / cv.height * 2 + 1, t: performance.now() };
});

/* ---------------- 3D ---------------- */
let face, anat, anatHint = null;
buildLangSwitch();
try {
  face = new FaceScene($('#faceCv'), { onProgress: (loaded, total) => boot.model(loaded, total) });
  anat = new AnatomyScene($('#anatCv'), $('#labels'), { onSelect: (k, toggle) => selectMuscle(k, toggle) });
} catch (err) {
  console.error(err);
  $('#stage').insertAdjacentHTML('beforeend', `<div class="err">${t('ui.webgl')}</div>`);
  boot.done();
}
// the loading screen stays until the head (or its fallback) is in, its shaders are compiled and a frame is drawn,
// so the page never shows a half-built scene
face?.ready.then(async () => {
  boot.scene();
  try { await face.r.compileAsync(face.scene, face.cam); } catch { /* compiled on the first render instead */ }
  requestAnimationFrame(() => requestAnimationFrame(() => boot.done()));
});
onOled(on => { face?.setOled(on); anat?.setOled(on); });
bindOled($('#tOled'));
renderAllText();
setAnatSide(cfg.anatSide);

function markCam() {
  document.querySelectorAll('#camViews button').forEach(b => b.classList.toggle('on', !!face && !face.moved && b.dataset.cam === face.view));
}
face?.ctl.addEventListener('start', markCam);
markCam();

/* ---------------- gaze model ---------------- */
const eye = n => ({ yaw: 0, pitch: 0, acts: muscleActs(0, 0, n) });
const sim = { R: eye(1), L: eye(-1), A: eye(1), closed: 0, squeeze: 0, acc: 0.45, pupil: 0.17, lids: { R: { up: 0.4, lo: 0.34 }, L: { up: 0.4, lo: 0.34 } } };
const tgt = new THREE.Vector3(0, 0, 5), pw = new THREE.Vector3();
const wander = { x: 0, y: 0, next: 0 };
const blink = { start: -1e9, next: performance.now() + 2500 };   // natural blinking in free mode
let last = performance.now(), uiT = 0;

// elements written every frame, looked up once
const dom = Object.fromEntries(['barFill', 'knob', 'time', 'mid', 'exName', 'exText', 'working', 'anatHint']
  .map(id => [id, document.getElementById(id)]));
const hudCache = {};

function frame(now) {
  requestAnimationFrame(frame);
  if (!frame.seen) { frame.seen = true; performance.mark('first-frame'); }
  // the first rAF timestamp can precede performance.now() at init — dt must not be negative
  const raw = clamp((now - last) / 1000, 0, 0.5); last = now;
  const dt = Math.min(raw, 0.05);   // for motion smoothing
  trainer.tick(raw);                // exercise timer runs on real time

  // target
  let p, phase = 'idle';
  if (run.active) {
    const fn = PATHS[run.ex.id];
    if (run.t < PREP) { p = { ...fn(0), closed: 0, squeeze: 0, rest: false, breath: false }; phase = 'prep'; }
    else { p = fn((run.t - PREP) * cfg.speed); phase = 'go'; }
    face.targetWorld(p, tgt);
  } else {
    p = P(0, 0, { hide: true });
    if (now > blink.next) { blink.start = now; blink.next = now + 2500 + Math.random() * 4500; }
    const bt = (now - blink.start) / 300;
    if (bt < 1) p.closed = Math.sin(Math.PI * bt);
    if (pointer && now - pointer.t < 10000 && face.pointerWorld(pointer.nx, pointer.ny, pw)) {
      tgt.copy(pw);
    } else {
      if (now > wander.next) { wander.x = (Math.random() - 0.5) * 0.8; wander.y = (Math.random() - 0.5) * 0.6; wander.next = now + 1200 + Math.random() * 2200; }
      p.snap = true;
      face.targetWorld({ ...p, x: wander.x, y: wander.y }, tgt);
    }
  }

  // gaze of each eye
  for (const side of ['R', 'L']) {
    const rig = face.rigs[side], e = sim[side];
    let yaw = 0, pitch = 0;
    if (!p.far) {
      const dx = tgt.x - rig.root.position.x, dz = Math.max(0.3, tgt.z);
      yaw = Math.atan2(dx, dz); pitch = Math.atan2(tgt.y, Math.hypot(dx, dz));
    }
    const shut = p.rest ? 1 : p.squeeze;
    if (shut > 0) { yaw = lerp(yaw, 0, shut); pitch = lerp(pitch, 0.28, shut); }
    yaw = clamp(yaw, -0.85, 0.85); pitch = clamp(pitch, -0.62, 0.62);
    const k = p.snap ? 40 : phase === 'idle' ? 16 : 11;
    e.yaw = damp(e.yaw, yaw, k, dt); e.pitch = damp(e.pitch, pitch, k, dt);
    e.acts = muscleActs(e.yaw, e.pitch, rig.n);
  }
  sim.closed = damp(sim.closed, p.closed, 30, dt);
  sim.squeeze = damp(sim.squeeze, p.squeeze, 12, dt);
  const dist = p.far ? 100 : tgt.length();
  sim.acc = damp(sim.acc, clamp((7.5 - dist) / 5.2, 0, 1), 4, dt);
  sim.pupil = damp(sim.pupil, p.rest ? 0.24 : lerp(0.21, 0.1, sim.acc), 3, dt);
  for (const side of ['R', 'L']) {
    const e = sim[side], L = sim.lids[side];
    L.up = lerp(0.4 + e.pitch * 0.45, -0.12, sim.closed);
    L.lo = lerp(0.34 - e.pitch * 0.18, 0.1, sim.closed) - 0.1 * sim.squeeze;
  }

  // big eye: in free mode looks at the cursor over the anatomy view, otherwise mirrors the chosen eye
  const fg = !run.active && anat ? anat.freeGaze() : null, src = sim[cfg.anatSide];
  sim.A.yaw = damp(sim.A.yaw, fg ? fg.yaw : src.yaw, fg ? 14 : 30, dt);
  sim.A.pitch = damp(sim.A.pitch, fg ? fg.pitch : src.pitch, fg ? 14 : 30, dt);
  sim.A.acts = muscleActs(sim.A.yaw, sim.A.pitch, cfg.anatSide === 'L' ? -1 : 1);

  // HUD
  const lang = getLang();
  if (run.active && run.paused) mid.set('pause' + lang, `<span class="sm">${t('ui.pause')}</span><small>${t('ui.pauseHint')}</small>`);
  else if (phase === 'prep') {
    const n = Math.ceil(PREP - run.t), id = run.ex.id;
    mid.set(`prep${n}${id}${lang}`, `${n}<small>${t('ui.prepare', { name: t(`ex.${id}.name`).toLowerCase() })}</small>`);
  } else if (phase === 'go' && p.breath) mid.breathing(((run.t - PREP) % 10) < 4);
  else if (phase === 'go' && p.far) mid.set('far' + lang, `<span class="sm">${t('ui.lookFar')}</span><small>${t('ui.lookFarHint')}</small>`);
  else mid.set('', '');

  // progress bar: DOM writes only when the shown value changes (each write costs a style/layout pass)
  const pc = run.active ? (Math.max(0, run.t - PREP) / run.dur * 100).toFixed(1) + '%' : '0%';
  const timeTxt = run.active ? `${fmt(Math.max(0, run.t - PREP))} / ${fmt(run.dur)}` : '';
  if (pc !== hudCache.pc) {
    hudCache.pc = pc;
    dom.barFill.style.width = pc; dom.knob.style.left = pc;
    seekEl.setAttribute('aria-valuenow', Math.round(Math.max(0, run.t - PREP)));
  }
  if (timeTxt !== hudCache.time) { hudCache.time = timeTxt; dom.time.textContent = timeTxt; }
  if (hudCache.free !== !run.active) { hudCache.free = !run.active; document.body.classList.toggle('free', !run.active); }

  if (fsDot.on) {
    fsDot.frame(p, phase, now, { mid: dom.mid.innerHTML, name: dom.exName.textContent, time: timeTxt, text: run.active ? dom.exText.textContent : '' });
    return;   // the 3D views are hidden: skip their update and render
  }

  // 3D: a view that is off screen (focus mode, scrolled away) is neither rebuilt nor drawn
  const time = now / 1000;
  const eyeState = e => ({ yaw: e.yaw, pitch: e.pitch, acts: e.acts, pupil: sim.pupil, acc: sim.acc });
  const faceOn = onScreen(face.r.domElement), anatOn = onScreen(anat.r.domElement);
  if (faceOn) {
    face.update({
      dt, time, tgt,
      showTarget: phase !== 'idle' && !p.hide,
      targetScale: (1 + p.z * 0.5) * (phase === 'prep' ? 1 + 0.25 * Math.sin(now / 150) : 1),
      snap: p.snap, resetTrail: ui.resetTrail, far: p.far, closed: sim.closed,
      rays: cfg.rays, xray: cfg.xray, free: !run.active,
      eyes: { R: eyeState(sim.R), L: eyeState(sim.L) }, lids: sim.lids, squeeze: sim.squeeze, sel: ui.sel
    });
    ui.resetTrail = false;
    face.render();
  }
  if (!anatOn) return;
  const lev = (1 - sim.closed) * (0.4 + 0.5 * Math.max(0, sim.A.pitch / 0.55));
  anat.update({ ...eyeState(sim.A), sel: ui.sel, time, lev }, { opacity: cfg.opacity, labels: cfg.labels }, now);

  uiT += dt;
  if (uiT > 0.06) {
    uiT = 0;
    const len = {};
    for (const k of MUS) len[k] = (anat.rig.len[k] / anat.rig.len0[k] - 1) * 100;
    const aL = cfg.anatSide === 'L';   // the anatomy eye feeds its own column
    panel.update(aL ? sim.R.acts : sim.A.acts, aL ? sim.A.acts : sim.L.acts, len, {
      cil: sim.acc,
      orb: Math.max(sim.squeeze, sim.closed * 0.45),
      lev: (1 - sim.closed) * (0.4 + 0.5 * Math.max(0, sim.R.pitch / 0.55))
    });
    const work = workingText({ closed: sim.closed, squeeze: sim.squeeze, rest: p.rest, R: sim.R.acts, L: sim.L.acts, acc: sim.acc, idle: !run.active });
    if (work !== hudCache.work) { hudCache.work = work; dom.working.innerHTML = work; }
    const hint = run.active ? 'ui.anatHintDrag' : 'ui.anatHintFree';
    if (hint !== anatHint) { anatHint = hint; dom.anatHint.textContent = t(hint); }
  }

  anat.render();
}

/* deep links: #ex-circle, #prog-full */
function fromHash() {
  const h = location.hash.slice(1);
  if (h.startsWith('ex-')) startExercise(h.slice(3));
  else if (h.startsWith('prog-')) startProgram(h.slice(5));
}

if (face && anat) { requestAnimationFrame(frame); fromHash(); }

// browser-console handle during development (npm run dev)
if (import.meta.env.DEV) window.__eyegym = { face, anat, trainer, sim, cfg, THREE };

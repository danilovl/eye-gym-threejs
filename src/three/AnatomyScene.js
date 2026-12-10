import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { clamp, sstep } from '../core/math.js';
import { MUS } from '../data/muscles.js';
import { makeRenderer, addEnvironment, addLights, observeSize } from './setup.js';
import { EyeRig } from './EyeRig.js';
import { S } from './Band.js';

const V3 = THREE.Vector3;
const VIEWS = { oblique: [-9.4, 4.2, 6.0], front: [0.4, 0.6, 12], side: [-12.6, 0.6, -1.25], top: [0.15, 12.6, -0.9] };
const STRUCTS = ['nerve', 'trochlea', 'annulus', 'lens', 'cornea', 'levator'];

const mirror = v => [-v[0], v[1], v[2]];

/** Anatomy scene: one eye (right or left) in its orbit, mouse orbiting, labels, click to select a muscle. */
export class AnatomyScene {
  constructor(canvas, labelsEl, { onSelect } = {}) {
    this.canvas = canvas;
    this.r = makeRenderer(canvas);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0b0d10');
    this.setOled = on => this.scene.background.set(on ? '#000000' : '#0b0d10');
    addEnvironment(this.r, this.scene, 0.6);
    addLights(this.scene);
    this.cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    this.cam.position.set(...VIEWS.oblique);
    this.rigs = { R: new EyeRig('R', { anat: true }), L: new EyeRig('L', { anat: true }) };
    this.scene.add(this.rigs.R.root, this.rigs.L.root);
    this.side = 'R'; this.rig = this.rigs.R; this.rigs.L.root.visible = false;

    this.ctl = new OrbitControls(this.cam, canvas);
    this.ctl.target.set(0.3, 0, -1.25);
    this.ctl.enableDamping = true;
    this.ctl.minDistance = 3; this.ctl.maxDistance = 22;
    this.ctl.update();
    observeSize(canvas, this.r, (w, h) => { this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); });

    this.raycaster = new THREE.Raycaster();
    this.hover = null;
    let down = null;
    const ndc = e => { const b = canvas.getBoundingClientRect(); return new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1); };
    canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
    canvas.addEventListener('pointermove', e => { this.hover = e.buttons ? null : { p: ndc(e), t: performance.now() }; });
    canvas.addEventListener('pointerleave', () => { this.hover = null; });
    canvas.addEventListener('pointerup', e => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
      this.raycaster.setFromCamera(ndc(e), this.cam);
      const hits = this.raycaster.intersectObjects(MUS.map(k => this.rig.bands[k].mesh));
      onSelect?.(hits.length ? hits[0].object.userData.k : null, true);
    });

    // getters read the current rig, so labels follow the side switch
    const wp = name => () => this.rig[name].getWorldPosition(new V3());
    const getters = {
      nerve: () => this.rig.nervePts[Math.round(S * 0.6)], trochlea: () => this.rig.defs.SO.pul,
      annulus: () => this.rig.apex, lens: wp('lens'), cornea: wp('cornea'),
      levator: () => this.rig.levPts?.[Math.round(S * 0.4)] ?? this.rig.apex
    };
    this.labels = [
      ...MUS.map(k => ({ k, get: () => this.rig.defs[k].pts[Math.round(S * (k === 'SO' ? 0.75 : 0.45))] })),
      ...STRUCTS.map(s => ({ s, get: getters[s] }))
    ];
    for (const l of this.labels) {
      l.el = document.createElement('div');
      l.el.className = 'lb' + (l.k ? '' : ' st');
      if (l.k) l.el.addEventListener('click', () => onSelect?.(l.k, true));
      labelsEl.appendChild(l.el);
    }
  }

  /** text(kind, key): label for a muscle ('m', 'LR') or a structure ('s', 'lens'). */
  setLabelTexts(text) { for (const l of this.labels) l.el.textContent = l.k ? text('m', l.k) : text('s', l.s); }
  markSelected(k) { for (const l of this.labels) l.el.classList.toggle('sel', !!k && l.k === k); }

  /** Free mode: the eye looks at the cursor hovering the scene. Returns {yaw, pitch} or null. */
  freeGaze() {
    if (!this.hover || performance.now() - this.hover.t > 6000) return null;
    this.raycaster.setFromCamera(this.hover.p, this.cam);
    const hit = this.raycaster.ray.intersectSphere(new THREE.Sphere(new V3(), 5), new V3());
    if (!hit) return null;
    return {
      yaw: clamp(Math.atan2(hit.x, hit.z), -0.85, 0.85),
      pitch: clamp(Math.atan2(hit.y, Math.hypot(hit.x, hit.z)), -0.62, 0.62)
    };
  }

  setView(v) {
    const p = VIEWS[v]; if (!p) return;
    this.view = v;
    const from = this.cam.position.clone(), to = new V3(...(this.side === 'L' ? mirror(p) : p)), t0 = performance.now();
    this.tween = now => {
      const u = sstep(0, 1, (now - t0) / 600);
      this.cam.position.lerpVectors(from, to, u);
      if (u >= 1) this.tween = null;
    };
  }

  /** Show the right ('R') or left ('L') eye; the camera is mirrored to keep the same view. */
  setSide(side) {
    if (side === this.side || !this.rigs[side]) return;
    this.side = side;
    this.rigs.R.root.visible = side === 'R';
    this.rigs.L.root.visible = side === 'L';
    this.rig = this.rigs[side];
    this.cam.position.x *= -1;
    this.ctl.target.x *= -1;
    this.tween = null;
    this.ctl.update();
  }

  /** st — right eye state; opt: { opacity, labels }. */
  update(st, opt, now) {
    const m = this.rig.scleraMat;
    m.opacity = opt.opacity;
    m.depthWrite = opt.opacity > 0.95;                          // an opaque globe hides what is behind it
    this.rig.rimMat.uniforms.uAmt.value = 0.35 + 0.55 * (1 - opt.opacity);   // the thinner the sclera, the brighter its contour
    this.rig.update(st);
    if (this.tween) this.tween(now);
    this.ctl.update();
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight, v = new V3();
    // labels: styles are written only when they change (whole-pixel moves), so a still view costs no DOM work
    for (const l of this.labels) {
      let on = false, tr = l.tr;
      if (opt.labels) {
        v.copy(l.get()).project(this.cam);
        on = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05;
        if (on) tr = `translate(${((v.x + 1) / 2 * w + 6).toFixed(0)}px,${((1 - v.y) / 2 * h - 10).toFixed(0)}px)`;
      }
      if (on !== l.on) { l.on = on; l.el.style.display = on ? '' : 'none'; }
      if (on && tr !== l.tr) { l.tr = tr; l.el.style.transform = tr; }
    }
  }

  render() { this.r.render(this.scene, this.cam); }
}

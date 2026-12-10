import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { sstep } from '../core/math.js';
import { makeRenderer, addEnvironment, addLights, observeSize, BG } from './setup.js';
import { EyeRig } from './EyeRig.js';
import { Face, EYE_X } from './Face.js';
import { glowTex } from './textures.js';

const V3 = THREE.Vector3;
const TRAIL = 48;
/* camera presets: azimuth, elevation (rad), what to fit in frame (half height, half width), look-at point */
const VIEWS = {
  front:   { az: 0,    el: 0.04, fit: [8.2, 6.2], at: [0, 0.2, -1] },
  oblique: { az: 0.62, el: 0.1,  fit: [8.2, 6.2], at: [0, 0.2, -2] },
  side:    { az: 1.5,  el: 0.04, fit: [8.2, 6.2], at: [0, 0.2, -4] },
  eyes:    { az: 0,    el: 0.02, fit: [2.6, 4.6], at: [0, 0, 0] }
};
/* area the target dot moves in: plane z = 5 in front of the face, independent of the camera angle */
const TW = 4.2, TH = 2.9;

/** Face scene: head with two eyes, target dot with a trail, and gaze lines. */
export class FaceScene {
  /** onProgress(loaded, total): download progress of the head model (total is 0 if unknown) */
  constructor(canvas, { onProgress } = {}) {
    this.r = makeRenderer(canvas);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(BG);
    this.setOled = on => this.scene.background.set(on ? '#000000' : BG);
    addEnvironment(this.r, this.scene, 0.32);
    addLights(this.scene);
    this.cam = new THREE.PerspectiveCamera(30, 1, 0.1, 500);

    this.rigs = { R: new EyeRig('R'), L: new EyeRig('L') };
    this.rigs.R.root.position.set(-EYE_X, 0, 0);
    this.rigs.L.root.position.set(EYE_X, 0, 0);
    this.scene.add(this.rigs.R.root, this.rigs.L.root);

    // realistic head model; the procedural head is a fallback if the model cannot be loaded
    this.face = null;
    // the loaders (GLTF, KTX2, meshopt) are a separate chunk: the scene starts drawing before they are parsed
    this.ready = import('./FaceCapHead.js').then(m => m.loadFaceCapHead(this.r, onProgress)).catch(err => {
      console.warn('Head model failed to load, using the procedural head', err);
      return new Face();
    }).then(face => {
      this.face = face;
      const ex = face.eyeX ?? EYE_X;
      this.rigs.R.root.position.set(-ex, 0, 0);
      this.rigs.L.root.position.set(ex, 0, 0);
      if (face.box) {
        // our eyes are drawn only inside the model's eye mask (see FaceCapHead), so they never poke through the lids
        for (const rig of Object.values(this.rigs)) {
          rig.root.traverse(o => {
            if (!o.material) return;
            o.renderOrder = 2;
            Object.assign(o.material, { stencilRef: 1, stencilFunc: THREE.EqualStencilFunc });
          });
        }
        this.masked = true;
        // frame the whole head in the full-head views
        const c = face.box.getCenter(new V3()), sz = face.box.getSize(new V3());
        for (const v of ['front', 'oblique', 'side']) {
          VIEWS[v].fit = [sz.y / 2 * 0.98, sz.x / 2 * 1.05];
          VIEWS[v].at = [0, c.y, v === 'front' ? 0 : c.z * 0.5];
        }
        if (!this.moved) this.setView(this.view, false);
      }
      this.scene.add(face.group);
      return face;
    });

    this.target = new THREE.Group();
    this.target.add(new THREE.Mesh(new THREE.SphereGeometry(0.17, 32, 24), new THREE.MeshBasicMaterial({ color: 0xfff6ee })));
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.set(1.5, 1.5, 1);
    this.target.add(glow);
    this.scene.add(this.target);

    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL * 3), 3));
    const tc = new Float32Array(TRAIL * 3);
    for (let i = 0; i < TRAIL; i++) { const a = 1 - i / TRAIL; tc[i * 3] = a; tc[i * 3 + 1] = a * 0.45; tc[i * 3 + 2] = a * 0.4; }
    tg.setAttribute('color', new THREE.BufferAttribute(tc, 3));
    this.trail = new THREE.Line(tg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending }));
    this.trail.frustumCulled = false;
    this.scene.add(this.trail);

    this.rays = [0, 1].map(() => {
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new V3(), new V3()]),
        new THREE.LineBasicMaterial({ color: 0xff8a7f, transparent: true, opacity: 0.4 }));
      l.frustumCulled = false; this.scene.add(l); return l;
    });

    this.ctl = new OrbitControls(this.cam, canvas);
    this.ctl.enableDamping = true;
    this.ctl.minDistance = 5; this.ctl.maxDistance = 90;
    this.ctl.minPolarAngle = 0.25; this.ctl.maxPolarAngle = 2.6;
    this.ctl.addEventListener('start', () => { this.tween = null; this.moved = true; });
    this.view = 'front'; this.moved = false; this.tween = null;

    this.raycaster = new THREE.Raycaster();
    observeSize(canvas, this.r, (w, h) => {
      this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
      if (!this.moved) this.setView(this.view, false);
    });
  }

  /** Move the camera to VIEWS[name]; animate=false snaps immediately. */
  setView(name, animate = true) {
    const v = VIEWS[name]; if (!v) return;
    this.view = name; this.moved = false;
    const t = Math.tan(THREE.MathUtils.degToRad(this.cam.fov / 2));
    const d = Math.max(v.fit[0] / t, v.fit[1] / (t * this.cam.aspect)) + 2;
    const at = new V3(...v.at);
    const pos = at.clone().add(new V3(Math.sin(v.az) * Math.cos(v.el), Math.sin(v.el), Math.cos(v.az) * Math.cos(v.el)).multiplyScalar(d));
    if (!animate) { this.cam.position.copy(pos); this.ctl.target.copy(at); this.ctl.update(); return; }
    const p0 = this.cam.position.clone(), a0 = this.ctl.target.clone(), t0 = performance.now();
    this.tween = now => {
      const u = sstep(0, 1, (now - t0) / 700);
      this.ctl.target.lerpVectors(a0, at, u);
      this.cam.position.lerpVectors(p0, pos, u);
      if (u >= 1) this.tween = null;
    };
  }

  /** Normalized exercise target → world point in front of the face. */
  targetWorld(p, out) {
    if (p.far) return out.set(0, 0, 400);
    const k = 1 - p.z * 0.85;
    return out.set(p.x * TW * k, p.y * TH * k, 5 - 3.1 * p.z);
  }

  /** Cursor (NDC relative to the canvas, may be outside it) → gaze point in free mode. */
  pointerWorld(nx, ny, out) {
    // plane facing the camera, 4 units in front of the face
    this.raycaster.setFromCamera(new THREE.Vector2(nx, ny), this.cam);
    const n = this.cam.getWorldDirection(new V3()).negate();
    const hit = this.raycaster.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n, new V3(0, 0, 4)), out);
    if (hit) out.z = Math.max(out.z, 0.6);
    return hit;
  }

  /**
   * f: { dt, time, tgt, showTarget, targetScale, snap, resetTrail, far, closed, rays, xray, free,
   *      eyes: {R, L} (yaw, pitch, acts, pupil, acc), lids: {R:{up,lo}, L:{up,lo}}, squeeze, sel }
   */
  update(f) {
    if (this.tween) this.tween(performance.now());
    this.ctl.update();

    // see-through head: "Orbits" shows eyeballs, orbits and nerves; "Show muscles" adds the muscles on top
    const see = !!(f.xray || f.inner);
    for (const side of ['R', 'L']) {
      const rig = this.rigs[side];
      rig.showOrbit = see;
      rig.showMuscles = !!f.xray;
      rig.scleraMat.opacity = 1;   // the globe stays solid so the tendon insertions on it are visible
      rig.update({ ...f.eyes[side], sel: f.sel, time: f.time });
      // without the mask (procedural head) the corneal bulge would poke through closed lids
      rig.cornea.visible = this.masked || f.closed < 0.85 || see;
      // the see-through modes show the whole rig through the translucent head, so the mask is lifted
      if (this.masked && this.maskOn !== !see) rig.root.traverse(o => { if (o.material) o.material.stencilWrite = !see; });
    }
    if (this.masked) this.maskOn = !see;
    this.face?.update({ ...f.lids, eyes: f.eyes, closed: f.closed, squeeze: f.squeeze, xray: see });

    const tgt = f.tgt;
    this.target.visible = f.showTarget;
    this.target.position.copy(tgt);
    this.target.scale.setScalar(f.targetScale);

    const pa = this.trail.geometry.attributes.position, a = pa.array;
    if (f.resetTrail || f.snap) for (let i = 0; i < TRAIL; i++) { a[i * 3] = tgt.x; a[i * 3 + 1] = tgt.y; a[i * 3 + 2] = tgt.z; }
    else { a.copyWithin(3, 0, (TRAIL - 1) * 3); a[0] = tgt.x; a[1] = tgt.y; a[2] = tgt.z; }
    pa.needsUpdate = true;
    this.trail.visible = f.showTarget;

    ['R', 'L'].forEach((side, i) => {
      const rig = this.rigs[side], ln = this.rays[i], p = ln.geometry.attributes.position;
      const fwd = new V3(0, 0, 1).applyEuler(rig.ball.rotation), o = rig.root.position.clone().addScaledVector(fwd, 1.15);
      const end = f.far ? o.clone().addScaledVector(fwd, 40) : tgt;
      p.setXYZ(0, o.x, o.y, o.z); p.setXYZ(1, end.x, end.y, end.z); p.needsUpdate = true;
      ln.visible = f.rays && f.closed < 0.5 && (f.showTarget || f.far);
    });
  }

  render() { this.r.render(this.scene, this.cam); }
}

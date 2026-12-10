import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { makeRenderer, addEnvironment, addLights, observeSize } from './setup.js';
import { lerp } from '../core/math.js';
import { CORNEA, lensGeom, ciliary, zonuleTargets, irisProfile, mixRGB } from '../core/eyeOptics.js';
import { IW, IH, irisBase, drawIrisTex, scleraTexture } from './irisTextures.js';
import { lathe } from './lathe.js';

/*
 * A real 3D eye for the near/far page, in millimetres. Built around the optical axis (local +Y = front,
 * turned to world +Z): sclera, cornea, iris (a lathe whose texture is drawn in polar coordinates, so the
 * tissue really bunches up and stretches as the pupil changes), lens (changes shape with accommodation),
 * ciliary body + muscle, zonules, retina. A quarter of the eye can be cut away to show the inside.
 * Rendered on demand: nothing is redrawn while the pupil, the lens and the camera stay still.
 */

const TAU = Math.PI * 2;
const V = (r, a, phi) => new THREE.Vector3(r * Math.sin(phi), a, r * Math.cos(phi));   // lathe space
const lathePts = pts => pts.map(([x, y]) => new THREE.Vector2(Math.max(0, y), -x));    // section (x, y) → (radius, axial)

export class IrisEye3D {
  constructor(canvas) {
    this.r = makeRenderer(canvas);
    this.r.localClippingEnabled = true;
    this.r.setClearColor('#14171b');   // the panel colour
    this.setOled = on => { this.r.setClearColor(on ? '#000000' : '#14171b'); this.dirty = true; };
    this.r.toneMappingExposure = 0.82;
    this.scene = new THREE.Scene();
    addEnvironment(this.r, this.scene, 0.75);
    addLights(this.scene);
    this.cam = new THREE.PerspectiveCamera(30, 1, 1, 500);
    this.cam.position.set(9, 6, 46);
    this.ctl = new OrbitControls(this.cam, canvas);
    this.ctl.target.set(0, 0, 1.5); this.ctl.enableDamping = true; this.ctl.enablePan = false;
    this.ctl.minDistance = 22; this.ctl.maxDistance = 110;
    this.w = 1; this.h = 1;
    // render on demand: a frame is drawn only after something visible changed (camera, shapes, texture, size)
    this.dirty = true;
    this.ctl.addEventListener('change', () => { this.dirty = true; });
    observeSize(canvas, this.r, (w, h) => { this.w = w; this.h = h; this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.dirty = true; });

    this.planes = [new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0), new THREE.Plane(new THREE.Vector3(0, -1, 0), 0)];
    const g = this.g = new THREE.Group(); g.rotation.x = Math.PI / 2; this.scene.add(g);
    this.cutMats = [];
    const cutable = m => { this.cutMats.push(m); return m; };

    // sclera with an opening for the cornea
    const a0 = Math.asin(5.9 / 12);
    this.sclera = new THREE.Mesh(new THREE.SphereGeometry(11.95, 128, 64, 0, TAU, a0, Math.PI - a0),
      cutable(new THREE.MeshPhysicalMaterial({ map: scleraTexture(), roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.25, side: THREE.DoubleSide })));
    g.add(this.sclera);
    // retina/choroid lining (dark through the pupil, visible red in the cut-away)
    this.retinaMat = cutable(new THREE.MeshStandardMaterial({ color: '#2a0d0a', roughness: 0.8, side: THREE.DoubleSide }));
    g.add(new THREE.Mesh(new THREE.SphereGeometry(11.45, 96, 48, 0, TAU, 0.95, Math.PI - 0.95), this.retinaMat));
    // optic nerve
    const nerve = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.8, 7, 32), new THREE.MeshStandardMaterial({ color: '#d8c7a8', roughness: 0.7 }));
    nerve.position.set(1.2, -15, 0); g.add(nerve);
    // cornea: clear (transmission keeps its reflections at full strength, unlike plain opacity), wet, glossy.
    // Kept as transmission here on purpose: in this close-up the iris seen through it is visibly softer and
    // deeper than with the cheap additive shell used in the trainer (EyeRig), and the scene is small.
    const cornea = new THREE.Mesh(new THREE.SphereGeometry(CORNEA.ra, 96, 32, 0, TAU, 0, Math.asin(5.9 / CORNEA.ra)),
      cutable(new THREE.MeshPhysicalMaterial({ color: '#ffffff', transmission: 1, thickness: 0.1, ior: 1.376, roughness: 0, metalness: 0,
        clearcoat: 1, clearcoatRoughness: 0, envMapIntensity: 0.7, specularIntensity: 1 })));
    cornea.position.y = -CORNEA.ca; cornea.renderOrder = 3; g.add(cornea);
    // a small bright light in front for the catch-light on the cornea
    const spot = new THREE.PointLight(0xffffff, 900, 0, 2); spot.position.set(-14, 16, 40); this.scene.add(spot);

    // iris (front stroma + back pigment layer), reshaped from the profile whenever the pupil or the lens moves
    this.irisBaseCv = irisBase();
    this.irisCv = document.createElement('canvas'); this.irisCv.width = IW; this.irisCv.height = IH;
    this.irisTex = new THREE.CanvasTexture(this.irisCv); this.irisTex.colorSpace = THREE.SRGBColorSpace;
    this.irisTex.wrapS = THREE.RepeatWrapping; this.irisTex.anisotropy = 8;
    const bump = new THREE.CanvasTexture(this.irisBaseCv); bump.wrapS = THREE.RepeatWrapping; bump.anisotropy = 8;
    this.irisF = new THREE.Mesh(new THREE.BufferGeometry(), cutable(new THREE.MeshPhysicalMaterial({
      map: this.irisTex, bumpMap: bump, bumpScale: 4, roughness: 0.6, sheen: 0.15, sheenColor: '#bfe0ff', side: THREE.DoubleSide })));
    this.irisB = new THREE.Mesh(new THREE.BufferGeometry(), cutable(new THREE.MeshStandardMaterial({ color: '#1e0f08', roughness: 0.9, side: THREE.DoubleSide })));
    g.add(this.irisF, this.irisB);
    // lens + nucleus
    this.lens = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshPhysicalMaterial({ color: '#f2e2b8', transparent: true, opacity: 0.68, roughness: 0.08, clearcoat: 1, envMapIntensity: 1.4, depthWrite: false }));
    this.nucleus = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: '#e6c77f', transparent: true, opacity: 0.35, roughness: 0.4, depthWrite: false }));
    this.lens.renderOrder = 2; this.nucleus.renderOrder = 1;
    g.add(this.lens, this.nucleus);
    // ciliary body (pigmented) + ciliary muscle + processes
    this.cilBody = new THREE.Mesh(new THREE.BufferGeometry(), cutable(new THREE.MeshStandardMaterial({ color: '#3a2321', roughness: 0.8, side: THREE.DoubleSide })));
    this.cilMus = new THREE.Mesh(new THREE.BufferGeometry(), cutable(new THREE.MeshStandardMaterial({ color: '#888', roughness: 0.55, side: THREE.DoubleSide })));
    g.add(this.cilBody, this.cilMus);
    this.NPROC = 72;
    this.proc = new THREE.InstancedMesh(new THREE.SphereGeometry(0.32, 10, 8), cutable(new THREE.MeshStandardMaterial({ color: '#5a332e', roughness: 0.7 })), this.NPROC * 4);
    g.add(this.proc);
    // zonules
    this.NZ = 120; this.ZSEG = 4;
    this.zPos = new Float32Array(this.NZ * 3 * this.ZSEG * 2 * 3);
    const zg = new THREE.BufferGeometry(); zg.setAttribute('position', new THREE.BufferAttribute(this.zPos, 3));
    this.zon = new THREE.LineSegments(zg, new THREE.LineBasicMaterial({ color: '#efe4c4', transparent: true, opacity: 0.7 }));
    this.zon.frustumCulled = false; g.add(this.zon);

    this.cut = null; this.texKey = '';
  }

  setCut(on) {
    if (this.cut === on) return;
    this.cut = on; this.dirty = true;
    for (const m of this.cutMats) { m.clippingPlanes = on ? this.planes : null; m.clipIntersection = true; m.needsUpdate = true; }
    this.retinaMat.color.set(on ? '#b3503f' : '#000000');   // closed eye: the pupil looks into darkness
    // the lit lens would show as a pale disc in the pupil; inside a closed eye it is in the dark anyway
    this.lens.visible = this.nucleus.visible = on;
  }

  update({ pupil, acc, sph, mus, cut }) {
    this.setCut(cut);
    this.ctl.update();
    const key = `${pupil.toFixed(2)}|${mus}|${sph.toFixed(2)}`;
    if (key !== this.texKey) { this.texKey = key; drawIrisTex(this.irisCv.getContext('2d'), this.irisBaseCv, pupil, mus, sph); this.irisTex.needsUpdate = true; this.dirty = true; }
    // the shapes depend on the pupil and the accommodation only: rebuild them when either has moved visibly
    if (this.L && Math.abs(pupil - this.pupil) < 2e-3 && Math.abs(acc - this.acc) < 5e-4) return;
    this.dirty = true;
    const accMoved = !this.L || Math.abs(acc - this.acc) >= 5e-4;
    const L = lensGeom(acc), I = irisProfile(L, pupil, 24);
    this.L = L; this.I = I; this.acc = acc; this.pupil = pupil;
    // iris
    lathe(this.irisF, lathePts(I.front), 160);
    lathe(this.irisB, lathePts(I.back.map(([x, y]) => [x + 0.03, y])), 160);
    if (!accMoved) return;   // the rest follows the lens only
    // lens: front surface from the apex to the equator, then the back surface back to the axis
    const lp = [], N = 20;
    for (let i = 0; i <= N; i++) { const y = L.b * i / N; lp.push([L.front(y), y]); }
    for (let i = N - 1; i >= 0; i--) { const y = L.b * i / N; lp.push([L.back(y), y]); }
    lathe(this.lens, lathePts(lp), 96);
    const xc = (L.xa + L.xp) / 2;
    lathe(this.nucleus, lathePts(lp.map(([x, y]) => [xc + (x - xc) * 0.6, y * 0.6])), 64);
    // ciliary body and muscle
    const C = ciliary(acc);
    lathe(this.cilBody, lathePts([C.Rt, C.Sp, [-2.5, 11.15], [-3.2, 10.4], C.C, C.Rt]), 128);
    const mid = [-6.9, 9.5];
    lathe(this.cilMus, lathePts([C.Sp, mid, C.B, C.C, C.Sp]), 128);
    const [r, gg, b] = mixRGB(lerp(0.35, 1, acc)); this.cilMus.material.color.setRGB(r / 255, gg / 255, b / 255, THREE.SRGBColorSpace);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1.4, 1);
    let n = 0;
    for (let i = 0; i < this.NPROC; i++) {
      const phi = i / this.NPROC * TAU;
      for (const tp of C.tips) { m4.compose(V(tp[1], -tp[0], phi), q, sc); this.proc.setMatrixAt(n++, m4); }
    }
    this.proc.instanceMatrix.needsUpdate = true;
    // zonules: straight when taut, bowed when the ciliary muscle contracts and they slacken
    const T = zonuleTargets(L), zp = this.zPos; let k = 0;
    for (let i = 0; i < this.NZ; i++) {
      const phi = (i + 0.5) / this.NZ * TAU, tp = C.tips[i % 4];
      T.forEach((tg, j) => {
        const p0 = [tp[0], tp[1]], dx = tg[0] - p0[0], dy = tg[1] - p0[1], m = Math.hypot(dx, dy) || 1;
        const sag = acc * 0.4 * ((i + j) % 2 ? 1 : -1);
        const sp = Math.sin(phi), cp = Math.cos(phi);
        let qx = 0, qy = 0, qz = 0;
        for (let s = 0; s <= this.ZSEG; s++) {
          const f = s / this.ZSEG, bow = 4 * f * (1 - f) * sag;
          const x = p0[0] + dx * f - dy / m * bow, y = p0[1] + dy * f + dx / m * bow;
          const vx = y * sp, vy = -x, vz = y * cp;   // = V(y, −x, phi), without allocating
          if (s) { zp[k] = qx; zp[k + 1] = qy; zp[k + 2] = qz; zp[k + 3] = vx; zp[k + 4] = vy; zp[k + 5] = vz; k += 6; }
          qx = vx; qy = vy; qz = vz;
        }
      });
    }
    this.zon.geometry.attributes.position.needsUpdate = true;
  }

  /** Screen positions (CSS px) of label anchors. */
  anchors() {
    const L = this.L, I = this.I, C = ciliary(this.acc), out = {};
    const put = (key, x, y, phi) => {
      const v = V(y, -x, phi); this.g.localToWorld(v); v.project(this.cam);
      out[key] = { x: (v.x + 1) / 2 * this.w, y: (1 - v.y) / 2 * this.h, vis: v.z < 1 };
    };
    const inCut = this.cut ? 2.36 : -2.36, outCut = -0.8;   // φ inside the cut-away quarter / on the intact side
    put('cornea', CORNEA.ca - Math.sqrt(CORNEA.ra ** 2 - 16), 4, outCut - 0.6);
    const fi = I.front[14]; put('iris', fi[0], fi[1], outCut);
    const sp = I.front[2]; put('sph', sp[0], sp[1], -2.2);
    const dp = I.front[17]; put('dil', dp[0], dp[1], -1.6);
    put('lens', L.xe - 0.4, L.b * 0.6, inCut);
    put('cil', (C.Sp[0] + C.B[0] + C.C[0]) / 3, (C.Sp[1] + C.B[1] + C.C[1]) / 3, inCut + 0.25);
    const tg = zonuleTargets(L)[1], tp = C.tips[1]; put('zon', (tg[0] + tp[0]) / 2, (tg[1] + tp[1]) / 2, inCut - 0.25);
    put('retina', 5, 10.2, Math.PI + 0.5);   // the back wall seen through the cut-away
    return out;
  }

  /** Draws only when something changed since the last frame (the canvas keeps showing the previous one). */
  render() {
    if (!this.dirty) return;
    this.dirty = false;
    this.r.render(this.scene, this.cam);
  }
}

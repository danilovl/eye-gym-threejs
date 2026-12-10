import * as THREE from 'three';
import { TAU, lerp, sstep, damp, clamp } from '../core/math.js';
import { MUS } from '../data/muscles.js';
import { Band, S } from './Band.js';
import { irisTex, scleraTex, fiberTex } from './textures.js';

/*
 * Units: 1 = eyeball radius (≈ 12 mm). The eye looks along +Z, the rig origin is the centre of the globe.
 * n = +1 for the right eye (nasal side is +X), −1 for the left eye.
 *
 * Anatomy modelled here:
 *  - four recti: from the annulus of Zinn at the orbital apex, through connective-tissue pulleys just
 *    behind the equator, wrapping over the globe to flat tendons inserted along the spiral of Tillaux;
 *  - superior oblique: long belly → round tendon → trochlea → reflected tendon fanning out behind the equator;
 *  - inferior oblique: from the anteromedial orbital floor, under the inferior rectus, short tendon;
 *  - levator palpebrae superioris above the superior rectus, ending in the aponeurosis of the upper lid;
 *  - optic nerve with its S-shaped slack, the bony orbit with its rim.
 */
const V3 = THREE.Vector3;
const C_M = new THREE.Color('#982b23'), C_UP = new THREE.Color('#e9412c'), C_DN = new THREE.Color('#5f7fe0');
// tendons are glistening silver-white, a touch cooler than the sclera so their insertions stay visible
const C_T = new THREE.Color('#b7c2cc'), C_NERVE = new THREE.Color('#ead7a2'), C_BONE = new THREE.Color('#dccfb4');
/** Natural muscle colour, tinted red while contracting and blue while stretched (s ∈ [−1, 1]). */
const colorFor = (s, out) => (s >= 0 ? out.copy(C_M).lerp(C_UP, s * 0.8) : out.copy(C_M).lerp(C_DN, -s * 0.7));

/**
 * Muscle wrap: follow a great circle from the insertion until the line to the target becomes tangent.
 * rad — distance from the globe centre: a number, or a function of the arc travelled (rad), so a muscle
 * can start under one muscle and rise over another.
 */
function wrap(I, T, rad) {
  const pts = [], p = I.clone().normalize(), U = T.clone().normalize();
  const R = typeof rad === 'function' ? rad : () => rad;
  const ax = new V3().crossVectors(p, U);
  if (ax.lengthSq() < 1e-8) return [p.multiplyScalar(R(0))];
  ax.normalize();
  if (typeof rad === 'number') {
    // exact tangent point: p(θ) = p·cosθ + q·sinθ, the line to T is tangent where T·p(θ) = rad.
    // Solved exactly (not stepped), so the end of the wrap moves continuously as the eye turns.
    const q = new V3().crossVectors(ax, p), a = T.dot(p), b = T.dot(q), m = Math.hypot(a, b);
    const th = m > rad ? Math.max(0, Math.atan2(b, a) - Math.acos(rad / m)) : 0;
    if (th < 0.02) return [p.multiplyScalar(rad)];   // (no near-duplicate points for the spline)
    const n = Math.max(1, Math.ceil(th / 0.03));
    for (let i = 0; i <= n; i++) pts.push(p.clone().applyAxisAngle(ax, th * i / n).multiplyScalar(rad));
    return pts;
  }
  for (let k = 0; k < 120; k++) {
    const sp = p.clone().multiplyScalar(R(k * 0.03)); pts.push(sp);
    if (T.clone().sub(sp).dot(p) >= 0) break;
    p.applyAxisAngle(ax, 0.03);
  }
  return pts;
}
/** Great-circle arc on the globe at radius rad from direction a to direction b (both from the centre). */
function arc(a, b, rad) {
  const p = a.clone().normalize(), q = b.clone().normalize(), ang = p.angleTo(q), pts = [];
  const ax = new V3().crossVectors(p, q).normalize(), N = Math.max(2, Math.ceil(ang / 0.03));
  for (let i = 0; i <= N; i++) pts.push(p.clone().applyAxisAngle(ax, ang * i / N).multiplyScalar(rad));
  return pts;
}
/** How much the belly strain is exaggerated on screen (real ≈ ±16 % for a 34° turn). */
const EXAG = 2.2;
/** Layer of the inferior oblique under the globe (distance from the centre), outside the inferior rectus' tendon. */
const IO_R = 1.32;
/** Accordion folds along a shortened belly: b — position along the belly (0…1), A — amplitude. */
const folds = (b, A) => A * Math.pow(0.5 + 0.5 * Math.cos(TAU * 6 * b), 2) * sstep(0.06, 0.22, b) * (1 - sstep(0.62, 0.92, b));
const polyLen = a => { let L = 0; for (let i = 1; i < a.length; i++) L += a[i].distanceTo(a[i - 1]); return L; };

/**
 * Bony orbit: a four-sided pyramid with rounded corners from the apex to the orbital rim.
 * The lateral rim sits further back than the medial one. cut — remove the lateral wall for a dissection view.
 */
function buildOrbit(n, apex, cut) {
  const K = 36, M = 120, rimC = new V3(-0.1 * n, 0.12, 0.62);
  const latA = n > 0 ? Math.PI : 0, gap = 0.95;
  const inGap = a => cut && Math.abs(Math.atan2(Math.sin(a - latA), Math.cos(a - latA))) < gap;
  const ring = (u, a) => {
    const e = Math.pow(u, 0.8), c = apex.clone().lerp(rimC, u);
    // inside the head model the eyes sit closer together, so the orbits there are narrower
    const hx = lerp(0.3, cut ? 1.74 : 1.3, e), hy = lerp(0.3, cut ? 1.52 : 1.3, e), ca = Math.cos(a), sa = Math.sin(a);
    const px = Math.sign(ca) * Math.pow(Math.abs(ca), 0.62) * hx, py = Math.sign(sa) * Math.pow(Math.abs(sa), 0.62) * hy;
    const side = -n * px / hx;   // +1 lateral, −1 medial
    const z = c.z - u * (0.62 * Math.max(0, side) - 0.1 * Math.max(0, -side) + 0.12 * Math.max(0, -py / hy));
    return new V3(c.x + px, c.y + py, z);
  };
  const pos = [], uv = [], idx = [];
  for (let k = 0; k <= K; k++) for (let j = 0; j <= M; j++) {
    const p = ring(k / K, j / M * TAU); pos.push(p.x, p.y, p.z); uv.push(j / M * 6, k / K * 3);
  }
  for (let k = 0; k < K; k++) for (let j = 0; j < M; j++) {
    if (inGap((j + 0.5) / M * TAU)) continue;
    const a = k * (M + 1) + j, b = a + M + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const wall = new THREE.BufferGeometry();
  wall.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  wall.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  wall.setIndex(idx);
  wall.computeVertexNormals();

  const rimPts = [];
  const a0 = cut ? latA + gap : 0, span = cut ? TAU - 2 * gap : TAU;
  for (let i = 0; i <= 80; i++) rimPts.push(ring(1.0, a0 + span * i / 80).multiplyScalar(1).add(new V3(0, 0, 0.02)));
  if (!cut) rimPts.pop();
  // in the head the rim is only a hint of the socket's edge; a thick ring there reads as spectacles
  const rim = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rimPts, !cut, 'centripetal'), 160, cut ? 0.11 : 0.04, 12, !cut);
  return { wall, rim };
}

/**
 * Eyeball (radius 1, looking along +Z) with the extraocular muscles, levator, optic nerve and orbit.
 * side: 'R' | 'L'. Options: anat — dissection view (lens, ciliary muscle, visual axis, orbit with the lateral wall removed).
 */
export class EyeRig {
  constructor(side, { anat = false } = {}) {
    const n = this.n = side === 'R' ? 1 : -1;
    this.root = new THREE.Group();
    this.ball = new THREE.Group();
    this.soft = new THREE.Group();   // orbit, optic nerve and muscles — hidden behind an opaque face
    this.root.add(this.ball, this.soft);
    this.showOrbit = true;     // bony orbit, annulus, trochlea, optic nerve
    this.showMuscles = true;   // the six muscles and the levator

    this.scleraMat = new THREE.MeshPhysicalMaterial({
      map: scleraTex, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08, opacity: 1,
      // only the anatomy view fades the sclera; in the head it is opaque, so the see-through skin cannot hide it
      transparent: anat,
      side: anat ? THREE.DoubleSide : THREE.FrontSide   // the inner wall shows through a translucent sclera
    });
    const scl = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96, 0, TAU, 0.42, Math.PI - 0.42), this.scleraMat);
    scl.rotation.x = Math.PI / 2;
    this.ball.add(scl);

    const iris = new THREE.Mesh(new THREE.CircleGeometry(0.43, 128),
      new THREE.MeshPhysicalMaterial({ map: irisTex, bumpMap: irisTex, bumpScale: 1.2, roughness: 0.6 }));
    iris.position.z = 0.9;
    this.ball.add(iris);
    this.pupil = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshBasicMaterial({ color: 0x030303 }));
    this.pupil.position.z = 0.903;
    this.ball.add(this.pupil);

    // cornea — a clear shell that only adds its reflections (black body, additive blending). A transmission
    // material looks the same at this size but makes three.js render the whole scene a second time every frame.
    this.cornea = new THREE.Mesh(new THREE.SphereGeometry(0.5, 64, 24, 0, TAU, 0, 1.0),
      new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: 0, metalness: 0, clearcoat: 1, clearcoatRoughness: 0, envMapIntensity: 1.6,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.cornea.rotation.x = Math.PI / 2;
    this.cornea.position.z = 0.643;
    this.ball.add(this.cornea);

    if (anat) {
      // contour of the globe: a fresnel rim that stays visible at any sclera opacity
      this.rimMat = new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color('#ffe9dc') }, uAmt: { value: 0.6 } },
        vertexShader: `varying vec3 vN; varying vec3 vV;
          void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform vec3 uColor; uniform float uAmt; varying vec3 vN; varying vec3 vV;
          void main() { float f = smoothstep(0.55, 1.0, 1.0 - abs(dot(normalize(vN), normalize(vV)))); gl_FragColor = vec4(uColor, f * uAmt); }`,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
      });
      this.ball.add(new THREE.Mesh(new THREE.SphereGeometry(1.008, 96, 64), this.rimMat));
      // limbus and equator: thin rings that show the globe's shape and the reference for tendon insertions
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xf3e3d3, transparent: true, opacity: 0.55, depthWrite: false });
      const limbus = new THREE.Mesh(new THREE.TorusGeometry(Math.sin(0.42) * 1.004, 0.007, 8, 128), ringMat);
      limbus.position.z = Math.cos(0.42);
      this.ball.add(limbus, new THREE.Mesh(new THREE.TorusGeometry(1.004, 0.005, 8, 160), ringMat));
      this.lens = new THREE.Mesh(new THREE.SphereGeometry(0.34, 48, 24),
        new THREE.MeshPhysicalMaterial({ color: 0xd7ecff, transparent: true, opacity: 0.55, roughness: 0.1 }));
      this.lens.position.z = 0.7;
      this.ball.add(this.lens);
      this.cilMat = new THREE.MeshPhysicalMaterial({ color: 0xa9453b, roughness: 0.5 });
      const cil = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 16, 64), this.cilMat);
      cil.position.z = 0.72; this.ball.add(cil);
      const axis = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new V3(0, 0, 1.15), new V3(0, 0, 6)]),
        new THREE.LineDashedMaterial({ color: 0xff8a7f, dashSize: 0.15, gapSize: 0.1, transparent: true, opacity: 0.7 }));
      axis.computeLineDistances();
      this.ball.add(axis);
    }

    // origins, pulleys and insertions (rig coordinates, eye at the origin)
    // the orbital apex lies medial: the muscle cone diverges from the visual axis (≈23° in a real orbit)
    const A = this.apex = new V3(0.8 * n, 0.05, -3.6);
    const ad = (deg, ux, uy) => {   // insertion point: angle from the corneal apex towards (ux, uy)
      const l = Math.hypot(ux, uy), r = deg * Math.PI / 180;
      return new V3(ux / l * Math.sin(r), uy / l * Math.sin(r), Math.cos(r));
    };
    const at = (x, y, z = 0) => A.clone().add(new V3(x, y, z));
    // Insertions follow the spiral of Tillaux, from the limbus: MR 5.5 mm, IR 6.5 mm, LR 6.9 mm, SR 7.7 mm
    // (the limbus here is at 24°, 1 mm ≈ 4.8° of arc).
    // tl — tendon length (units): MR 3.7 mm, LR 8.8 mm, SR 5.8 mm, IR 5.5 mm
    // Pulleys sit behind the equator, close to the globe, so each rectus keeps an arc of contact
    // (≈ 8–10 mm in the primary position) and still wraps the globe when the eye turns towards it.
    // Layers (distance from the centre): oblique tendons 1.0 → recti 1.06 → inferior oblique belly below IR.
    this.defs = {
      SR: { ins: ad(61, -0.2 * n, 1), pul: new V3(0.12 * n, 1.12, -0.85), org: at(-0.04 * n, 0.24), out: new V3(0, 1, 0), rad: 1.06, kind: 'rect', tl: 0.48 },
      IR: { ins: ad(55, -0.12 * n, -1), pul: new V3(0.08 * n, -1.0, -0.85), org: at(0, -0.24), out: new V3(0, -1, 0), rad: 1.06, kind: 'rect', tl: 0.46 },
      MR: { ins: ad(50, n, 0), pul: new V3(1.3 * n, 0.02, -0.85), org: at(0.24 * n, 0), out: new V3(n, 0, 0), rad: 1.06, kind: 'rect', tl: 0.31 },
      LR: { ins: ad(57, -n, 0), pul: new V3(-1.12 * n, 0, -0.85), org: at(-0.24 * n, 0), out: new V3(-n, 0, 0), rad: 1.06, kind: 'rect', tl: 0.73 },
      // SO belly runs along the superomedial orbital wall (mid), well clear of the superior rectus
      SO: { ins: new V3(-0.5 * n, 0.74, -0.45).normalize(), exit: new V3(0.7 * n, 0.68, 0.2), pul: new V3(1.0 * n, 1.02, 0.78), mid: new V3(1.22 * n, 0.82, -1.5), org: at(0.3 * n, 0.4, 0.05), out: new V3(0.6 * n, 1, 0), rad: 1.0, kind: 'so' },
      // IO inserts posterolaterally near the macula, deep to LR (at the level of its lower border), wraps the
      // underside of the globe and passes through its pulley (pul), which is bound to the inferior rectus' pulley
      // just beneath it, then runs straight to the anteromedial orbital floor (org).
      // The pulley fixes where the two cross — right under the rectus' pulley, where the rectus is thin and
      // fixed: without it, in abduction the insertion swings behind the globe and the oblique would cut
      // through the rectus' belly.
      // rad: it lies on the sclera for the first ≈ 17° of arc (under the lateral rectus), rises in the gap
      // between the lateral and inferior recti and then keeps one layer (IO_R) outside the inferior rectus
      IO: { ins: new V3(-0.86 * n, -0.12, -0.5).normalize(), guide: new V3(-0.62 * n, -0.78, -0.05).normalize(), pul: new V3(0.1 * n, -1.44, -0.25), org: new V3(0.92 * n, -1.2, 0.52), out: new V3(-0.35 * n, -1, 0).normalize(), rad: a => lerp(1.0, IO_R, sstep(0.3, 0.75, a)), kind: 'io' }
    };

    this.bands = {}; this.mats = {}; this.len = {}; this.len0 = {}; this.slide = {}; this.act = {}; this.tLast = null;
    // muscle dynamics: belly length now / at rest, and the cross-section factor (vol) with its velocity
    // ev — visible belly strain (−0.45 shortened … +0.45 stretched) and its rate; vol = 1 / (1 + ev)
    this.belly = {}; this.belly0 = {}; this.ev = {}; this.evV = {}; this.vol = {};
    const muscleMat = () => {
      // each muscle has its own copy of the fibre texture so the fibres can slide as it shortens or lengthens
      const tex = fiberTex.clone(); tex.needsUpdate = true;
      return new THREE.MeshPhysicalMaterial({
        vertexColors: true, map: tex, bumpMap: tex, bumpScale: 1.1, roughness: 0.36,
        sheen: 0.6, sheenColor: new THREE.Color('#ffa090'), sheenRoughness: 0.35,
        clearcoat: 0.6, clearcoatRoughness: 0.22, side: THREE.DoubleSide
      });
    };
    for (const k of MUS) {
      const m = this.mats[k] = muscleMat();
      const b = new Band(m); b.mesh.userData.k = k;
      this.bands[k] = b; this.soft.add(b.mesh);
    }
    this.levMat = muscleMat();
    this.lev = new Band(this.levMat);
    this.soft.add(this.lev.mesh);
    this.nerve = new Band(new THREE.MeshPhysicalMaterial({ vertexColors: true, map: fiberTex, roughness: 0.5, sheen: 0.4, sheenColor: new THREE.Color('#fff0c8'), side: THREE.DoubleSide }));
    this.soft.add(this.nerve.mesh);

    // bony orbit, annulus of Zinn, trochlea
    const orb = buildOrbit(n, A, anat);
    const bone = new THREE.MeshStandardMaterial({
      color: C_BONE, roughness: 0.85, side: THREE.DoubleSide, transparent: true, opacity: anat ? 0.42 : 0.22, depthWrite: false
    });
    this.soft.add(new THREE.Mesh(orb.wall, bone));
    // the rim is shown only in the anatomy view: in the head it reads as a spectacle frame and confuses
    if (anat) this.soft.add(new THREE.Mesh(orb.rim, new THREE.MeshStandardMaterial({ color: C_BONE, roughness: 0.7, transparent: true, opacity: 0.9 })));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.05, 16, 48), new THREE.MeshPhysicalMaterial({ color: 0xece4d6, roughness: 0.45, clearcoat: 0.4 }));
    ring.position.copy(A); this.soft.add(ring);
    const tro = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.04, 16, 32), new THREE.MeshPhysicalMaterial({ color: 0xd8e6ea, roughness: 0.35, clearcoat: 0.6 }));
    tro.position.copy(this.defs.SO.pul); tro.rotation.y = Math.PI / 2; this.soft.add(tro);

    this.computePaths();
    for (const k of MUS) { this.len0[k] = this.len[k]; this.belly0[k] = this.belly[k]; this.ev[k] = 0; this.evV[k] = 0; this.vol[k] = 1; }
  }

  /**
   * Visible strain of a belly: the real one (≈ ±16 % for a 34° turn) is too small to read on screen,
   * so it is shown 2.2 times larger, up to ±45 %.
   */
  #strainTarget(k) { return clamp(EXAG * (this.belly[k] / this.belly0[k] - 1), -0.45, 0.45); }

  /**
   * Muscle mechanics, once per frame.
   * - Tendons keep their length; only the belly shortens or lengthens, so the muscle–tendon junction slides:
   *   towards the origin when the muscle contracts (more white tendon, less red belly), towards the eye when stretched.
   * - Volume is kept: cross-section = 1 / (1 + strain) — a shortened belly swells, a stretched one thins.
   * - A shortened belly bunches up in transverse folds ("accordion"); a stretched one is smooth, flat and straight.
   * - The visible strain follows its target like a damped spring (the soft tissue's inertia), so after
   *   a quick saccade the belly swells or settles with a slight overshoot.
   */
  #muscleDynamics(dt) {
    const W = 30, Z = 0.5;   // natural frequency (rad/s) and damping ratio of the tissue
    for (const k of MUS) {
      const target = this.#strainTarget(k);
      if (!dt) { this.ev[k] = target; this.evV[k] = 0; }
      else {
        const n = Math.ceil(dt / 0.008), h = dt / n;
        for (let i = 0; i < n; i++) {
          this.evV[k] += (W * W * (target - this.ev[k]) - 2 * Z * W * this.evV[k]) * h;
          this.ev[k] += this.evV[k] * h;
        }
      }
      const x = this.ev[k], d = this.defs[k], L = this.len[k];
      this.vol[k] = 1 / (1 + x);
      // where the junction sits: the visible belly is belly0·(1 + x), the tendon takes the rest of the path
      const tv = clamp(L - this.belly0[k] * (1 + x), 0.4 * d.tendon, 0.6 * L);
      d.tfv = tv / L;
      d.fold = 0.35 * clamp(-x / 0.45, 0, 1);   // accordion folds while shortening
      // a shortened belly is slack and bows outwards, a stretched one is pulled straight
      if (d.kind === 'rect') d.bow = 0.02 + 0.11 * clamp((this.vol[k] - 0.85) / 0.6, 0, 1);
    }
  }

  computePaths() {
    const q = this.ball.quaternion;
    for (const k of MUS) {
      const d = this.defs[k], I = d.ins.clone().applyQuaternion(q);
      let raw;
      if (d.kind === 'rect') {
        // tendon wraps the globe up to the pulley, then the belly runs back to the apex with a slight outward bow
        const w = wrap(I, d.pul, d.rad);
        // bow — how far the belly bulges away from the straight line: a slack, shortened belly bows out,
        // a stretched one is pulled straight (set each frame by the muscle dynamics in update)
        const mid = d.pul.clone().lerp(d.org, 0.5).addScaledVector(d.out, d.bow ?? 0.055);
        raw = [...w, d.pul, mid, d.org];
        d.tf = clamp(d.tl / polyLen(raw), 0.06, 0.45);
      } else if (d.kind === 'so') {
        // the reflected tendon stays on the globe under the superior rectus and leaves it only past
        // the rectus' medial edge (exit, fixed in the orbit), then runs to the trochlea
        // the exit point follows the eye part of the way, as the rectus above it moves with the globe
        const exit = d.exit.clone().applyQuaternion(new THREE.Quaternion().slerp(q, 0.6));
        const w = arc(I, exit, d.rad), toPul = polyLen([...w, d.pul]);
        raw = [...w, d.pul, d.mid, d.org];
        const L = polyLen(raw);
        // the tendon has a fixed length and slides through the trochlea: the round tendon reaches ≈ 10 mm
        // behind it at rest, so the belly shortens and lengthens like any other muscle
        d.tendon ??= toPul + 0.85;
        d.tf = toPul / L;                    // reflected tendon ends at the trochlea
        d.tr = clamp(d.tendon / L, d.tf + 0.02, 0.8);
      } else {
        // A fixed route instead of a free wrap: from the insertion the muscle always runs forward along the
        // sclera to a guide point in the gap between the lateral and inferior recti (it moves most of the way
        // with the eye, as the muscle is held there by Tenon's capsule), rising off the globe on the way, then
        // through its pulley under the inferior rectus to the origin. A free wrap from the insertion swung
        // round the back of the globe in side gaze, doubled back on itself and crumpled.
        const gq = new THREE.Quaternion().slerp(q, 0.7);
        const G = d.guide.clone().applyQuaternion(gq);
        const pul = d.pul.clone().applyQuaternion(new THREE.Quaternion().slerp(q, 0.3));
        // on the sclera for the first 60 % of the way to the guide point (1.025: the flat tendon lies on the
        // sclera instead of half sunk into it), rising slightly…
        // it stays on the sclera until it has passed the lateral rectus' lower edge (≈ 24° below the horizontal
        // meridian, plus its own half-width), then rises steeply in the free gap before the inferior rectus
        const A0 = arc(I, G, 1), k = Math.max(2, Math.round(A0.length * 0.9)), A = A0.slice(0, k + 1);
        // 1.012: a film on the sclera, its top (≈ 1.03) below the lateral rectus' tendon (inner face ≈ 1.034);
        // 1.38: where it meets the inferior rectus it is already outside that rectus' outer face in any gaze
        A.forEach((p, i) => p.multiplyScalar(lerp(1.012, 1.38, sstep(0.6, 1, i / k))));
        // …then it leaves the globe along a cubic curve that starts in the direction it was running and
        // arrives at the pulley already heading for the origin: no kink anywhere (a corner there reads as a tear)
        const P0 = A[k], T0 = A[k].clone().sub(A[k - 1]).normalize();
        const T3 = d.org.clone().sub(pul).normalize(), L = P0.distanceTo(pul);
        // long handles: a wide bend, so the inner edge of the broad ribbon never folds over itself
        const P1 = P0.clone().addScaledVector(T0, L * 0.6), P2 = pul.clone().addScaledVector(T3, -L * 0.5);
        const cub = [];
        for (let i = 1; i <= 14; i++) {
          const s = i / 14, u = 1 - s;
          cub.push(new V3().addScaledVector(P0, u * u * u).addScaledVector(P1, 3 * u * u * s).addScaledVector(P2, 3 * u * s * s).addScaledVector(pul, s * s * s));
        }
        raw = [...A, ...cub, d.org];
        // the ribbon's "outward" off the globe: the radial direction where it leaves the globe, so its frame
        // does not twist as the frame switches from radial to `out` (that twist showed as a notch in the edge)
        d.out = P0.clone().add(pul).normalize();
      }
      this.len[k] = polyLen(raw);
      // belly (contractile part) length: tendons do not stretch, only the muscle fibres change length
      if (d.kind === 'rect') d.tendon = d.tl;
      else if (d.kind === 'io') d.tendon ??= 0.08 * this.len[k];   // very short tendon
      this.belly[k] = this.len[k] - d.tendon;
      d.pts = new THREE.CatmullRomCurve3(raw, false, 'centripetal').getSpacedPoints(S - 1);
    }
    // where two muscles cross, the outer one is kept clear of the inner one (order matters: inner first)
    const D = this.defs;
    // Layers instead of per-frame pushing: the obliques' flat tendons lie on the sclera (≈ 1.01) under the
    // recti (1.06), and the inferior oblique leaves the sclera only past the lateral rectus, crossing the
    // inferior rectus well outside it (see its route in computePaths). Only the trochlear tendon, which
    // leaves the globe near the medial rectus, still needs lifting in up-gaze.
    this.clearBelow(D.SO, D.MR, 'MR', 0.25);

    // optic nerve: leaves the globe slightly nasal to the posterior pole and runs down the middle of the
    // muscle cone to the apex, with a slight S-shaped slack; it bends towards the apex soon after leaving
    // the globe, so in strong side gaze it does not swing into the medial or lateral rectus
    const ex = new V3(0.22 * this.n, 0, -0.975).normalize().applyQuaternion(q), A = this.apex;
    const toA = A.clone().sub(ex).normalize();
    const p1 = ex.clone().multiplyScalar(1.1).addScaledVector(toA, 0.35);
    this.nervePts = new THREE.CatmullRomCurve3([
      ex.clone(), p1,
      p1.clone().lerp(A, 0.4).add(new V3(-0.04 * this.n, -0.05, 0)),
      p1.clone().lerp(A, 0.78).add(new V3(0.02 * this.n, 0.03, 0)),
      A.clone()
    ], false, 'centripetal').getSpacedPoints(S - 1);
  }

  /**
   * Pushes the centre line of muscle `a` outwards (away from the globe) wherever it passes the muscle `b`
   * (key kb), so that a's inner face stays outside b's outer face. wa — a's half-width across b;
   * onlyOuter — only where a's centre line already lies on b's outer side;
   * keepStart — leave the start of a (its insertion, t < keepStart) on the globe;
   * radial — test a's centre and edges against b's point in the same direction from the centre (stable);
   * stayOuter — past its insertion a must be outside b even where it has sunk beneath it.
   */
  clearBelow(a, b, kb, wa, { onlyOuter = false, keepStart = 0, radial = false, stayOuter = false, gap = 0.16, bMax = 1 } = {}) {
    // bMax: only this first part of b (from its insertion) can be a partner — e.g. just the oblique's
    // reflected tendon, so the partner never hops onto its distant round tendon or belly
    const mMax = Math.max(2, Math.round(bMax * S));
    // b's shape: the thicker of its current one and the one it is heading to, never thinner than at rest
    const target = this.belly0[kb] ? 1 / (1 + this.#strainTarget(kb)) : 1;
    const prof = this.profile(kb, Math.max(0, this.act[kb] ?? 0), Math.max(1, this.vol[kb] ?? 1, target)), o = { w: 0, h: 0, m: 1, e: 2 }, P = a.pts, Q = b.pts;
    const T = new V3(), N = new V3(), r = new V3(), dv = new V3(), push = new Float32Array(S), dirs = [];
    const u = new V3(), Ta = new V3(), Na = new V3(), Ba = new V3(), sp = new V3(), bestN = new V3(0, 0, 0);
    for (let i = 0; i < S; i++) {
      if (radial) {
        // a is a wide flat ribbon: test its centre and its two edges (they may tilt into b where b rises
        // towards the apex), each against b's point in the same direction from the centre — picked by
        // direction, so the partner does not hop between frames. a is lifted along b's own normal until its
        // inner face clears b's outer face (b's centre + its lift + h).
        Ta.subVectors(P[Math.min(S - 1, i + 1)], P[Math.max(0, i - 1)]).normalize();
        const da = P[i].length();
        Na.copy(a.out).lerp(u.copy(P[i]).divideScalar(da), clamp((1.4 - da) / 0.35, 0, 1)).addScaledVector(Ta, -Na.dot(Ta)).normalize();
        Ba.crossVectors(Ta, Na).normalize();
        let best = 0;
        for (const s of [-1, -0.5, 0, 0.5, 1]) {
          sp.copy(P[i]).addScaledVector(Ba, s * wa);
          u.copy(sp).normalize();
          let j = 0, bd = Infinity;
          for (let m = 0; m < mMax; m++) { const dd = -u.dot(Q[m]) / Q[m].length(); if (dd < bd) { bd = dd; j = m; } }
          const q = Q[j], dq = q.length();
          T.subVectors(Q[Math.min(S - 1, j + 1)], Q[Math.max(0, j - 1)]).normalize();
          r.copy(q).divideScalar(dq);
          const blend = clamp((1.4 - dq) / 0.35, 0, 1);
          N.copy(b.out).lerp(r, blend).addScaledVector(T, -N.dot(T)).normalize();
          prof(j / (S - 1), o);
          const outer = blend * Math.max(0, o.h - 0.03) + o.h;
          dv.subVectors(sp, q);
          const dn = dv.dot(N), lat = Math.abs(dv.dot(new V3().crossVectors(T, N)));
          // only where this part of a lies over b (not beside it), on or near the globe and the pulleys
          const f = (1 - sstep(o.w, o.w + 0.12, lat)) * (1 - sstep(1.75, 2.05, dq)) * (1 - sstep(0.6, 0.9, Math.abs(dn) - outer));
          // a already lies clear beneath b (e.g. the oblique's insertion under the rectus' belly behind the
          // globe, or its flat tendon on the sclera under the rectus' tendon): leave it there
          // (only near a's insertion: further on, a must stay outside b, as the oblique does under the rectus)
          // (faded in over a short range, not switched: a hard switch made the rectus' insertion jump)
          const under = stayOuter && i >= 0.15 * S ? 1 : sstep(-(o.h + 0.07), -(o.h + 0.01), dn);
          const need = (outer + gap - dn) * f * under;   // gap: a's half-thickness and a small clearance
          // direction: the need-weighted mean of the samples' normals, so it turns smoothly when the
          // deciding sample changes
          if (need > 0) { best = Math.max(best, need); bestN.addScaledVector(N, need); }
        }
        push[i] = best;
        dirs.push(best > 0 ? bestN.clone().normalize() : Na.clone());
        bestN.set(0, 0, 0);
        continue;
      }
      let j = 0, bd = Infinity;
      for (let m = 0; m < S; m++) { const dd = Q[m].distanceToSquared(P[i]); if (dd < bd) { bd = dd; j = m; } }
      const q = Q[j], dq = q.length();
      T.subVectors(Q[Math.min(S - 1, j + 1)], Q[Math.max(0, j - 1)]).normalize();
      r.copy(q).divideScalar(dq);
      const blend = clamp((1.4 - dq) / 0.35, 0, 1);
      N.copy(b.out).lerp(r, blend).addScaledVector(T, -N.dot(T)).normalize();
      prof(j / (S - 1), o);
      const outer = blend * Math.max(0, o.h - 0.03) + o.h;          // b's outer face above its centre line (see Band)
      dv.subVectors(P[i], q);
      const lat = Math.abs(dv.dot(new V3().crossVectors(T, N)));   // sideways offset across b
      // only where the two cross on or near the globe; deeper in the orbit the paths are set by hand
      // …and only where the two are actually close: a far-away part of b (e.g. near the apex) must not
      // send a flying off across the orbit
      const near = 1 - sstep(0.5, 0.8, Math.abs(dv.dot(N)) - outer);
      const f = (1 - sstep(o.w, o.w + wa, lat)) * (1 - sstep(1.45, 1.75, dq)) * near;
      const need = outer + 0.12 - dv.dot(N);
      // onlyOuter: act only where a already lies on b's outer side (elsewhere a passes beneath b)
      push[i] = f > 0 && need > 0 && !(onlyOuter && dv.dot(N) < 0) ? need * f : 0;
      dirs.push(N.clone());
    }
    // smooth the push along the muscle so it bends gently instead of kinking:
    // first the largest push nearby (so no point gets less than it needs), then a soft blur of that
    const peak = new Float32Array(S), lift = new Float32Array(S);
    for (let i = 0; i < S; i++) { let m = 0; for (let k = -7; k <= 7; k++) { const j = i + k; if (j >= 0 && j < S) m = Math.max(m, push[j]); } peak[i] = m; }
    for (let i = 0; i < S; i++) {
      let s = 0, wsum = 0;
      for (let k = -10; k <= 10; k++) { const j = i + k; if (j < 0 || j >= S) continue; const w = 11 - Math.abs(k); s += peak[j] * w; wsum += w; }
      lift[i] = Math.max(push[i], s / wsum);
    }
    for (let i = 0; i < S; i++) {
      const keep = keepStart ? sstep(0, keepStart, i / (S - 1)) : 1;   // the insertion itself stays on the globe
      if (lift[i] > 0) P[i].addScaledVector(dirs[i], lift[i] * keep);
    }
  }

  /** Levator palpebrae: from the apex above the superior rectus to the upper lid; lev ∈ [0, 1] lifts the lid. */
  levatorPts(lev) {
    const n = this.n, A = this.apex;
    // runs just above the superior rectus with a visible gap, so the two never merge
    return new THREE.CatmullRomCurve3([
      A.clone().add(new V3(0.02 * n, 0.5, 0.1)),
      new V3(0.06 * n, 1.4, -1.7),
      new V3(0.02 * n, 1.58, -0.3),
      new V3(0, 1.42 + 0.04 * lev, 0.5),
      new V3(0, 1.08 + 0.14 * lev, 0.88)
    ], false, 'centripetal').getSpacedPoints(S - 1);
  }

  /**
   * Cross-section profile, t from the insertion (0) to the origin (1).
   * s — activation (−1…1), vol — cross-section factor from the muscle dynamics (> 1 shortened, < 1 stretched).
   * Volume is kept: the extra area goes mostly into thickness (vol^0.75) and a little into width (vol^0.25);
   * an active muscle is also firmer and rounder than a relaxed one of the same length.
   */
  profile(k, s, vol = 1) {
    const d = this.defs[k];
    const kv = clamp(vol, 0.6, 1.9), th = Math.pow(kv, 0.8), wd = Math.pow(kv, 0.3), firm = 1 + 0.25 * Math.max(0, s);
    const A = d.fold ?? 0;
    if (d.kind === 'rect') return (t, o) => {
      const tf = d.tfv ?? d.tf, b = clamp((t - tf) / (1 - tf), 0, 1), f = folds(b, A);
      if (t < tf) { o.w = lerp(0.42, 0.37, t / tf); o.h = 0.026; o.e = 3; }   // tendon: does not change
      else {
        o.w = lerp(lerp(0.37, 0.41 * wd, sstep(0, 0.25, b)), 0.12, sstep(0.45, 1, b)) * (1 + 0.3 * f);
        // belly ≈ 2–3 mm thick at rest, as in a real rectus
        o.h = (0.022 + 0.07 * th * firm * sstep(0.1, 0.35, b) * (1 - 0.6 * sstep(0.5, 1, b))) * (1 + f);
        // rounder when contracting, flat ribbon when stretched
        o.e = lerp(3, clamp(2.3 - 0.3 * Math.max(0, s) + 0.9 * Math.max(0, 1 - kv), 2, 3.2), sstep(0, 0.22, b));
      }
      o.m = sstep(tf * 0.82, tf * 1.2, t) * (1 - 0.8 * sstep(0.94, 1, t));
    };
    if (d.kind === 'so') return (t, o) => {
      const tf = d.tf, tr = Math.max(tf + 0.02, d.tfv ?? d.tr);
      if (t < tf) {   // reflected tendon fanning out to the insertion
        const u = t / tf;
        // thin while it runs under the superior rectus, round only near the trochlea
        o.w = lerp(0.34, 0.055, sstep(0, 0.65, u)); o.h = lerp(0.014, 0.05, sstep(0.6, 1, u)); o.e = lerp(4, 2, u); o.m = 0;
      } else if (t < tr) { o.w = o.h = 0.055; o.e = 2; o.m = 0; }   // round tendon through the trochlea
      else {
        const b = (t - tr) / (1 - tr);
        const f = folds(b, A);
        o.w = (0.07 + 0.08 * wd * Math.sin(Math.PI * Math.min(1, b * 1.05))) * (1 + 0.3 * f);
        o.h = (0.055 + 0.06 * th * firm * Math.sin(Math.PI * Math.min(1, b * 1.1))) * (1 + f);
        o.e = 2.2;
        o.m = sstep(0, 0.12, b) * (1 - 0.7 * sstep(0.92, 1, b));
      }
    };
    return (t, o) => {   // inferior oblique: broad flat belly, very short tendon
      const tf = d.tfv ?? 0.08, f = folds(clamp((t - tf) / (1 - tf), 0, 1), A);
      // the part lying under the lateral and inferior recti has no room to swell: it bunches only further forward
      const free = sstep(0.32, 0.5, t);
      // folds change only its thickness: on this broad flat muscle a wavy edge reads as a tear
      // narrow (≈ 4–5 mm) while it passes between the lateral and inferior recti, broad once it is outside them
      o.w = lerp(lerp(0.17, 0.36 * lerp(1, wd, sstep(0.45, 0.75, t)), sstep(0.3, 0.5, t)), 0.16, sstep(0.75, 1, t));
      // a thin, flat muscle: stays thin under the lateral rectus, thickens once it has risen over the inferior rectus
      o.h = (0.016 + 0.028 * lerp(1, th * firm, free) * sstep(0.12, 0.45, t) * (1 - 0.5 * sstep(0.85, 1, t))) * (1 + f * free);
      o.e = lerp(4, 2.5, sstep(0, 0.15, t));
      o.m = sstep(tf * 0.5, tf * 1.1, t);
    };
  }

  /** st: yaw, pitch, acts{}, pupil, acc, sel, time, lev (0…1, optional). */
  update(st) {
    this.ball.rotation.set(-st.pitch, st.yaw, 0, 'YXZ');
    this.pupil.scale.setScalar(st.pupil);
    if (this.lens) {
      this.lens.scale.set(1, 1, 0.42 + 0.22 * st.acc);
      this.cilMat.color.copy(C_M).lerp(C_UP, st.acc);
    }
    this.soft.visible = this.showOrbit;
    if (!this.showOrbit) return;
    const mus = this.showMuscles;
    for (const k of MUS) this.bands[k].mesh.visible = mus;
    this.lev.mesh.visible = mus;
    if (!mus) {   // orbit only: the nerve still follows the globe
      this.computePaths();
      this.#muscleDynamics(0);
      this.nerve.update(this.nervePts, (t, o) => { o.w = o.h = 0.16 - 0.03 * sstep(0.85, 1, t); o.e = 2; o.m = 1; }, new V3(0, 1, 0), C_NERVE, C_NERVE);
      this.tLast = null;
      return;
    }

    const prev = { ...this.len };
    this.computePaths();
    const dt = this.tLast == null ? 0 : Math.min(0.1, Math.max(0, st.time - this.tLast));
    this.tLast = st.time;
    this.#muscleDynamics(dt);
    const c = new THREE.Color();
    for (const k of MUS) {
      // activation (nerve signal → force) builds up and fades with a short delay, like real muscle
      const s = this.act[k] = dt ? damp(this.act[k] ?? st.acts[k], st.acts[k], 9, dt) : st.acts[k];
      const m = this.mats[k];
      colorFor(s, c);
      this.bands[k].update(this.defs[k].pts, this.profile(k, s, this.vol[k]), this.defs[k].out, c, C_T);
      // fibres slide towards the origin while shortening and back while lengthening
      this.slide[k] = (this.slide[k] || 0) + ((this.len[k] - (prev[k] ?? this.len[k])) / this.len0[k]) * 3;
      m.map.offset.x = this.slide[k];
      if (st.sel === k) { const p = 0.35 + 0.3 * Math.sin(st.time * 6); m.emissive.setRGB(p, p * 0.8, p * 0.6); }
      else m.emissive.setRGB(Math.max(0, s) * (0.22 + 0.06 * Math.sin(st.time * 9 + k.length)), 0, 0);
    }

    const lev = st.lev ?? clamp(0.5 + st.pitch, 0, 1);
    colorFor(clamp(lev - 0.35, -1, 1), c);
    this.levPts = this.levatorPts(lev);
    this.lev.update(this.levPts, (t, o) => {   // t from the apex to the lid
      o.w = lerp(lerp(0.09, 0.3, sstep(0, 0.45, t)), 0.48, sstep(0.68, 1, t));
      o.h = 0.012 + 0.06 * (1 - sstep(0.6, 0.8, t)) * sstep(0, 0.2, t);
      o.e = lerp(2.4, 4, sstep(0.6, 0.8, t));
      o.m = 1 - sstep(0.6, 0.76, t);
    }, new V3(0, 1, 0), c, C_T);

    this.nerve.update(this.nervePts, (t, o) => { o.w = o.h = 0.16 - 0.03 * sstep(0.85, 1, t); o.e = 2; o.m = 1; }, new V3(0, 1, 0), C_NERVE, C_NERVE);
  }
}

import * as THREE from 'three';
import { TAU, clamp, lerp, rng } from '../core/math.js';

/** Samples along the muscle and around its cross-section. */
export const S = 96;
const R = 32;
const _T = new THREE.Vector3(), _N = new THREE.Vector3(), _B = new THREE.Vector3(), _r = new THREE.Vector3(), _pN = new THREE.Vector3();

// cross-section angles: sign and log|·| of cos/sin, so the superellipse |c|^p is one Math.exp per vertex
const SC = new Float32Array(R), SS = new Float32Array(R), LC = new Float32Array(R), LS = new Float32Array(R);
for (let j = 0; j < R; j++) {
  const a = j / R * TAU, c = Math.cos(a), s = Math.sin(a);
  SC[j] = Math.abs(c) < 1e-9 ? 0 : Math.sign(c); SS[j] = Math.abs(s) < 1e-9 ? 0 : Math.sign(s);
  LC[j] = Math.log(Math.max(Math.abs(c), 1e-12)); LS[j] = Math.log(Math.max(Math.abs(s), 1e-12));
}

/**
 * Band with a variable elliptical cross-section along a curve — a muscle, tendon or nerve.
 * The flat side hugs the eyeball (centred at the origin).
 * Rebuilt every frame, so it is written for speed: trig tables, normals straight from the grid
 * (no generic computeVertexNormals), colours rewritten only when they change.
 */
export class Band {
  constructor(material) {
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(S * R * 3);
    this.col = new Float32Array(S * R * 3);
    this.nrm = new Float32Array(S * R * 3);
    const uv = new Float32Array(S * R * 2), idx = new Uint16Array((S - 1) * R * 6);
    for (let i = 0; i < S; i++) for (let j = 0; j < R; j++) {
      const k = i * R + j; uv[k * 2] = i / (S - 1) * 3; uv[k * 2 + 1] = j / R;
    }
    let n = 0;
    for (let i = 0; i < S - 1; i++) for (let j = 0; j < R; j++) {
      const a = i * R + j, b = i * R + (j + 1) % R;
      idx[n++] = a; idx[n++] = b; idx[n++] = a + R; idx[n++] = b; idx[n++] = b + R; idx[n++] = a + R;
    }
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const dyn = arr => new THREE.BufferAttribute(arr, 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', dyn(this.pos));
    g.setAttribute('normal', dyn(this.nrm));
    g.setAttribute('color', dyn(this.col));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.geo = g;
    this.mesh = new THREE.Mesh(g, material);
    // the band always sits around the eye, which is in view: skip the per-frame bounding sphere for culling
    // (raycasting still computes it on demand, as it is reset after every update)
    this.mesh.frustumCulled = false;
    // irregular (zig-zag) myotendinous junction: per-strip offset of the muscle/tendon boundary
    const r = rng(R * 7 + (Band.seed = (Band.seed || 0) + 1)), ph = r() * TAU;
    this.zig = Float32Array.from({ length: R }, (_, j) => 0.55 * Math.sin(j / R * TAU * 4 + ph) + 0.45 * (r() * 2 - 1));
    this.ringM = new Float32Array(S).fill(NaN);   // muscle/tendon mix per ring last written into the colours
    this.cKey = '';
  }

  /**
   * pts — S centre-line points; prof(t, o) sets o.w (half width), o.h (half thickness), o.m (0 tendon … 1 muscle),
   * o.e (superellipse exponent of the cross-section: 2 — ellipse, 4 — flat ribbon with rounded edges);
   * out — "outward" direction away from the eye; mc/tc — muscle and tendon colours.
   */
  update(pts, prof, out, mc, tc) {
    const P = this.pos, C = this.col, Z = this.zig, o = { w: 0, h: 0, m: 1, e: 2 };
    const key = `${mc.r},${mc.g},${mc.b},${tc.r},${tc.g},${tc.b}`, newCol = key !== this.cKey;
    let colDirty = newCol;
    this.cKey = key;
    for (let i = 0; i < S; i++) {
      const p = pts[i], a = pts[i ? i - 1 : 0], b = pts[i < S - 1 ? i + 1 : S - 1];
      _T.subVectors(b, a).normalize();
      const d = p.length(); _r.copy(p).divideScalar(d || 1);
      const onGlobe = clamp((1.4 - d) / 0.35, 0, 1);
      _N.copy(out).lerp(_r, onGlobe);
      _N.addScaledVector(_T, -_N.dot(_T));
      // the band leaves the globe steeply: N almost along T — lean on the previous ring's frame instead of a
      // random one, blending smoothly (a hard switch made the band's edges jerk from frame to frame)
      if (i) {
        const q = _N.lengthSq(), w = clamp((q - 0.02) / 0.15, 0, 1);
        if (w < 1) {
          _r.copy(_pN).addScaledVector(_T, -_pN.dot(_T)).normalize();
          if (q > 1e-8) _N.normalize();
          _N.multiplyScalar(w).addScaledVector(_r, 1 - w);
        }
      }
      if (_N.lengthSq() < 1e-6) _N.set(0, 1, 0);
      _N.normalize();
      // no sudden half-turn of the cross-section between neighbouring rings
      if (i && _N.dot(_pN) < 0) _N.negate();
      _pN.copy(_N);
      _B.crossVectors(_T, _N);
      o.e = 2;
      prof(i / (S - 1), o);
      const pe = 2 / o.e, w = o.w, h = o.h;
      // on the globe a thick belly grows outwards only: its inner face stays on the layer it lies on,
      // so it never sinks into the eye or into a muscle passing beneath it
      const lift = onGlobe * Math.max(0, h - 0.03);
      const px = p.x + _N.x * lift, py = p.y + _N.y * lift, pz = p.z + _N.z * lift;
      // a wide band on the globe curves around it: without this its flat edges stand off the sphere
      // and cut into the muscle lying above
      const bend = onGlobe / (2 * (d + lift));
      const bx = _B.x, by = _B.y, bz = _B.z, nx = _N.x, ny = _N.y, nz = _N.z;
      for (let j = 0, k = i * R * 3; j < R; j++, k += 3) {
        const cs = SC[j] * (pe === 1 ? Math.exp(LC[j]) : Math.exp(pe * LC[j])) * w;
        const sn = SS[j] * (pe === 1 ? Math.exp(LS[j]) : Math.exp(pe * LS[j])) * h - bend * cs * cs;
        P[k] = px + bx * cs + nx * sn;
        P[k + 1] = py + by * cs + ny * sn;
        P[k + 2] = pz + bz * cs + nz * sn;
      }
      // colours: only rings whose muscle/tendon mix (or the colours themselves) changed
      if (newCol || this.ringM[i] !== o.m) {
        this.ringM[i] = o.m; colDirty = true;
        for (let j = 0, k = i * R * 3; j < R; j++, k += 3) {
          const m = o.m <= 0 || o.m >= 1 ? o.m : clamp((o.m - 0.5) * 3 + 0.5 + 0.45 * Z[j], 0, 1);
          C[k] = lerp(tc.r, mc.r, m); C[k + 1] = lerp(tc.g, mc.g, m); C[k + 2] = lerp(tc.b, mc.b, m);
        }
      }
    }
    this.#normals();
    const at = this.geo.attributes;
    at.position.needsUpdate = true;
    at.normal.needsUpdate = true;
    if (colDirty) at.color.needsUpdate = true;
    this.geo.boundingSphere = null;
  }

  /** Vertex normals straight from the grid: cross of the neighbours around the ring and along the band
   *  (same orientation as the triangle winding a, b, a + R). */
  #normals() {
    const P = this.pos, Nn = this.nrm;
    for (let i = 0; i < S; i++) {
      const i0 = (i ? i - 1 : 0) * R, i1 = (i < S - 1 ? i + 1 : S - 1) * R;
      for (let j = 0; j < R; j++) {
        const jp = (j + 1) % R, jm = (j + R - 1) % R, row = i * R;
        const a = (row + jp) * 3, b = (row + jm) * 3, c = (i1 + j) * 3, e = (i0 + j) * 3;
        const ux = P[a] - P[b], uy = P[a + 1] - P[b + 1], uz = P[a + 2] - P[b + 2];   // around the ring
        const vx = P[c] - P[e], vy = P[c + 1] - P[e + 1], vz = P[c + 2] - P[e + 2];   // along the band
        let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
        const l = Math.hypot(x, y, z) || 1;
        const k = (row + j) * 3;
        Nn[k] = x / l; Nn[k + 1] = y / l; Nn[k + 2] = z / l;
      }
    }
  }
}

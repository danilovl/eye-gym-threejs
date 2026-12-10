import * as THREE from 'three';
import { lerp, sstep, rng } from '../core/math.js';
import { canvasTex, poreTex } from './textures.js';
import { Strands } from './Strands.js';

/*
 * Volumetric head. Unit length ≈ eyeball radius (~12 mm).
 * Eyes sit at (±EYE_X, 0, 0), looking along +Z.
 * Shape: skull superellipsoid + facial relief (brow ridges, nose, cheekbones, lips, chin)
 * + eye sockets where the lid skin follows the eyeball. The palpebral fissure is cut in the shader.
 */
export const EYE_X = 2.15;
const RL = 1.06;   // radius of the lid skin over the eye
const HW = 0.96;   // half width of the palpebral fissure
const HEAD = { cy: 0.2, cz: -6.6, b: 8.6, c: 7.6, p: 2.6 };
const TEX = { W: 14, H: 20 };   // planar front projection of the skin texture: x ∈ ±7, y ∈ ±10
const V3 = THREE.Vector3;

const halfW = y => 5.3 * lerp(1, 0.66, sstep(-2.5, -8.6, y)) * lerp(1, 1.05, sstep(1, 5, y));
const qExp = y => (y < HEAD.cy ? 3.4 : 2.2);   // lower half squarer (jaw), cranial vault rounder
const g2 = (dx, dy, sx, sy) => Math.exp(-(dx * dx / sx + dy * dy / sy));

/** Facial features — added to the front of the skull. */
function relief(x, y) {
  const ax = Math.abs(x);
  let r = 0;
  r += 0.38 * g2(ax - EYE_X, y - 1.3, 2.2, 0.22);                 // brow ridges
  r += 0.22 * g2(x, y - 1.1, 1.0, 0.5);                           // glabella
  const nw = 0.3 + 0.28 * sstep(0, -3.6, y), nh = 0.25 + 1.25 * sstep(0.6, -3.5, y);
  r += Math.exp(-x * x / nw) * nh * (1 - sstep(-3.55, -4.25, y)) * sstep(2.2, 0.7, y); // nose
  r += 0.4 * g2(ax - 0.72, y + 3.75, 0.1, 0.14);                  // nasal alae
  r += 0.3 * g2(ax - EYE_X * 1.05, y + 1.8, 1.6, 0.7);            // cheekbones
  r += 0.75 * g2(x, y + 5.3, 3.6, 2.2);                           // mouth region
  r += 0.28 * g2(x, y + 5.0, 1.4, 0.06);                          // upper lip
  r += 0.26 * g2(x, y + 5.68, 1.1, 0.08);                         // lower lip
  r -= 0.12 * g2(x, y + 5.36, 1.5, 0.004);                        // mouth line
  r -= 0.1 * g2(x, y + 6.3, 1.2, 0.1);                            // mentolabial fold
  r += 0.9 * g2(x, y + 7.4, 1.8, 0.8);                            // chin
  return r * (1 - sstep(-7.9, -8.5, y));
}

/** Front surface of the skull without facial features (null outside the silhouette). */
function headFrontZ(x, y) {
  const dy = Math.abs(y - HEAD.cy) / HEAD.b, q = qExp(y);
  if (dy >= 1) return null;
  const K = Math.pow(1 - Math.pow(dy, q), HEAD.p / q) - Math.pow(Math.abs(x) / halfW(y), HEAD.p);
  return K > 0 ? HEAD.cz + HEAD.c * Math.pow(K, 1 / HEAD.p) : null;
}

/** Front skin surface z(x, y) including the eye sockets. */
export function surfZ(x, y) {
  const hz = headFrontZ(x, y);
  if (hz == null) return null;
  const zb = hz + relief(x, y);
  const dx = Math.abs(x) - EYE_X, rr = Math.hypot(dx, y);
  if (rr > 2.4) return zb;
  const re = Math.hypot(dx / 1.12, y / lerp(0.62, 0.95, sstep(-0.3, 0.3, y)));
  const qq = RL * RL - rr * rr, zs = Math.sqrt(0.5 * (qq + Math.sqrt(qq * qq + 0.0016)) + 0.02);
  let z = lerp(zs, zb, sstep(0.8, lerp(1.25, 1.6, sstep(-0.3, 0.3, y)), re));
  z -= 0.05 * Math.exp(-((re - 1.1) ** 2) / 0.006) * sstep(0.15, 0.6, y);   // upper lid crease
  z += 0.025 * Math.exp(-((re - 1.0) ** 2) / 0.012) * sstep(-0.1, -0.6, y); // lower lid roll
  if (rr < 1) z = Math.max(z, Math.sqrt(1 - rr * rr) + 0.07);                 // skin always stays in front of the eye
  return z;
}

/** Fissure edges (mirrors the GLSL below). */
export function fissure(u, ns, up, lo) {
  const nas = u * ns, w = Math.max(0, 1 - u * u), c = -0.06 * Math.max(nas, 0) ** 2;
  return [c + up * Math.pow(w, 0.7) * (1 + 0.12 * nas), c - lo * Math.pow(w, 0.95) * (1 - 0.18 * nas)];
}

/** Head geometry: a sphere projected onto the superellipsoid, with facial relief at the front. */
function headGeometry({ inflate = 0, face = true, sw = 320, sh = 240 } = {}) {
  const geo = new THREE.SphereGeometry(1, sw, sh);
  const pa = geo.attributes.position, uv = geo.attributes.uv, { p, b, c, cy, cz } = HEAD;
  for (let i = 0; i < pa.count; i++) {
    const ux = pa.getX(i), uy = pa.getY(i), uz = pa.getZ(i);
    let y = cy + b * uy, s = 1;
    for (let it = 0; it < 4; it++) {
      const a = halfW(y) + inflate, q = qExp(y);
      const G = Math.pow(Math.pow(Math.abs(ux / a), p) + Math.pow(Math.abs(uz / (c + inflate)), p), q / p) + Math.pow(Math.abs(uy / (b + inflate)), q);
      s = Math.pow(G, -1 / q);
      y = cy + s * uy;
    }
    const x = s * ux;
    let z = cz + s * uz;
    if (face && uz > 0) {   // relief is added as an offset, so the silhouette stays seamless
      const zf = surfZ(x, y), zh = headFrontZ(x, y);
      if (zf != null && zh != null) z += (zf - zh) * sstep(0, 0.12, uz);
    }
    pa.setXYZ(i, x, y, z);
    uv.setXY(i, (x + TEX.W / 2) / TEX.W, (y + TEX.H / 2) / TEX.H);
  }
  geo.computeVertexNormals();
  return geo;
}

const GLSL_HEAD = /* glsl */`
uniform vec4 uEye[2];
uniform vec4 uOpen[2];
varying vec3 vFace;
vec4 eyeFissure(vec2 p, vec4 e, vec4 o) {
  float u = (p.x - e.x) / e.z;
  float nas = u * e.w;
  float w = clamp(1.0 - u * u, 0.0, 1.0);
  float c = -0.06 * max(nas, 0.0) * max(nas, 0.0);
  float up = e.y + c + o.x * pow(w, 0.7) * (1.0 + 0.12 * nas);
  float lo = e.y + c - o.y * pow(w, 0.95) * (1.0 - 0.18 * nas);
  float inside = step(abs(u), 1.0) * step(lo, p.y) * step(p.y, up);
  return vec4(inside, p.y - up, lo - p.y, nas);
}
`;
const GLSL_CUT = /* glsl */`
bool fFront = vFace.z > -0.6;
vec4 fE = vFace.x < 0.0 ? uEye[0] : uEye[1];
vec4 fO = vFace.x < 0.0 ? uOpen[0] : uOpen[1];
vec4 fF = fFront ? eyeFissure(vFace.xy, fE, fO) : vec4(0.0, 1.0, 1.0, 0.0);
if (fF.x > 0.5 && fF.w < 0.84) discard;
`;
const GLSL_COLOR = /* glsl */`
{
  // facial texture at the front only; flat skin tone on the sides and back
  diffuseColor.rgb = mix(vec3(0.66, 0.37, 0.27), diffuseColor.rgb, smoothstep(-4.0, -1.2, vFace.z));
  float fu = abs((vFace.x - fE.x) / fE.z);
  float edgeW = (1.0 - smoothstep(0.9, 1.0, fu)) * (fFront ? 1.0 : 0.0);
  if (fF.x > 0.5) {
    diffuseColor.rgb = mix(vec3(0.62, 0.26, 0.26), vec3(0.75, 0.38, 0.36), smoothstep(0.84, 1.0, fF.w));
  } else {
    float above = step(0.0, fF.y), below = step(0.0, fF.z);
    float upM = (1.0 - smoothstep(0.0, 0.055, fF.y)) * above;
    float loM = (1.0 - smoothstep(0.0, 0.04, fF.z)) * below;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.22, 0.2), max(upM, loM) * 0.7 * edgeW);
    float lash = (1.0 - smoothstep(0.0, 0.022, fF.y)) * above;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.02, 0.015), lash * 0.9 * edgeW);
  }
}
`;

function skinTexture() {
  const cw = 2048, ch = Math.round(cw * TEX.H / TEX.W), rnd = rng(11);
  return canvasTex(cw, ch, (g, w, h) => {
    const X = x => (x + TEX.W / 2) / TEX.W * w, Y = y => (1 - (y + TEX.H / 2) / TEX.H) * h, Sz = s => s / TEX.W * w;
    const blot = (x, y, rx, ry, rgb, a) => {
      g.save(); g.translate(X(x), Y(y)); g.scale(1, ry / rx);
      const R = Sz(rx), gr = g.createRadialGradient(0, 0, 0, 0, 0, R);
      gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = gr; g.fillRect(-R, -R, 2 * R, 2 * R); g.restore();
    };
    g.fillStyle = '#d7a48c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const r = .2 + rnd() * .9;
      blot((rnd() - .5) * TEX.W, (rnd() - .5) * TEX.H, r, r, rnd() < .5 ? '196,120,100' : '236,190,165', .06 + rnd() * .06);
    }
    for (const ex of [-EYE_X, EYE_X]) {
      const ns = ex < 0 ? 1 : -1;
      blot(ex, .2, 1.5, 1.5, '130,66,58', .14);               // shadow around the eye
      blot(ex, .7, .85, .85, '192,112,104', .28);             // upper lid
      blot(ex - ns * .1, -.7, .7, .7, '120,78,92', .05);      // under the eye
      blot(ex + ns * .97, -.06, .3, .3, '186,86,80', .5);     // inner corner
      blot(ex, 1.5, 1.2, 1.2, '120,78,58', .12);              // brow area
      blot(ex * 1.12, -1.85, 1.35, 1.35, '208,112,100', .16); // blush
      blot(-ns * .4, -3.98, .2, .09, '70,32,30', .75);        // nostrils
    }
    blot(0, -3.3, .9, .9, '200,100,90', .2);                  // nose tip
    blot(0, -5.02, 1.0, .22, '165,66,70', .75);               // upper lip
    blot(0, -5.68, .92, .26, '165,68,72', .7);                // lower lip
    blot(0, -5.36, 1.12, .04, '80,34,34', .75);               // mouth line
    blot(0, -4.5, .25, .45, '170,100,90', .25);               // philtrum
    for (let i = 0; i < 40000; i++) {
      const v = rnd() < .5 ? '120,70,55' : '250,215,195';
      g.fillStyle = `rgba(${v},${.04 + rnd() * .06})`;
      g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 1.5, 1 + rnd() * 1.5);
    }
  });
}

function hairTexture() {
  const rnd = rng(23);
  const t = canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#2a1b13'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      const x = rnd() * w, y = rnd() * h, l = 20 + rnd() * 90, v = rnd();
      g.strokeStyle = v < .5 ? `rgba(15,9,6,${.3 + rnd() * .4})` : `rgba(${90 + rnd() * 40 | 0},${60 + rnd() * 25 | 0},${40 + rnd() * 15 | 0},${.25 + rnd() * .35})`;
      g.lineWidth = .6 + rnd() * 1.4;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (rnd() - .5) * 14, y + l / 2, x + (rnd() - .5) * 10, y + l); g.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 2);
  return t;
}

const skinMaterial = extra => new THREE.MeshPhysicalMaterial({
  color: 0xffffff, roughness: 0.58, sheen: 0.25, sheenColor: new THREE.Color('#ffc6b0'), sheenRoughness: 0.5,
  clearcoat: 0.1, clearcoatRoughness: 0.5, specularIntensity: 0.45, ...extra
});

/** Head: skin with fissures, ears, neck, hair, and lashes and brows made of individual hairs. */
export class Face {
  constructor() {
    this.group = new THREE.Group();
    this.uniforms = {
      uEye: { value: [new THREE.Vector4(-EYE_X, 0, HW, 1), new THREE.Vector4(EYE_X, 0, HW, -1)] },
      uOpen: { value: [new THREE.Vector4(.4, .34, 0, 0), new THREE.Vector4(.4, .34, 0, 0)] }
    };

    poreTex.repeat.set(9, 13);
    this.skinMat = skinMaterial({ map: skinTexture(), bumpMap: poreTex, bumpScale: 0.35 });
    this.skinMat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, this.uniforms);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vFace;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFace = position;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\n' + GLSL_HEAD)
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + GLSL_CUT)
        .replace('#include <map_fragment>', '#include <map_fragment>\n' + GLSL_COLOR);
    };
    this.skin = new THREE.Mesh(headGeometry(), this.skinMat);
    this.group.add(this.skin);

    this.bodyMat = skinMaterial({ color: new THREE.Color('#d39e86') });
    for (const sx of [-1, 1]) this.group.add(this.#ear(sx));
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 3.3, 10, 64, 1, true), this.bodyMat);
    neck.position.set(0, -12.2, -7.2);
    this.group.add(neck);

    this.hair = this.#hair();
    this.group.add(this.hair);

    this.UP = 70; this.LO = 30;
    const rnd = rng(3);
    this.jit = Array.from({ length: 2 * (this.UP + this.LO) }, () => [rnd(), rnd(), rnd()]);
    this.lashes = new Strands(2 * (this.UP + this.LO), 6, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    this.group.add(this.lashes.mesh);
    this.brows = this.#buildBrows();
    this.group.add(this.brows.mesh);
    this.xray = null;
    this.update({ R: { up: .4, lo: .34 }, L: { up: .4, lo: .34 }, squeeze: 0, xray: false });
  }

  #ear(sx) {
    const ear = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), this.bodyMat);
    shell.scale.set(0.26, 1.85, 1.1); shell.position.set(sx * 0.22, 0.15, 0);
    // helix: an open rim curling from the top round the back, gap towards the face
    const helix = new THREE.Mesh(new THREE.TorusGeometry(1, 0.15, 16, 72, Math.PI * 1.35), this.bodyMat);
    helix.scale.set(1.0, 1.75, 1.1);
    helix.rotation.set(0, Math.PI / 2, 0); helix.rotateZ(-0.6 * Math.PI);
    helix.position.set(sx * 0.34, 0.15, 0);
    const lobe = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), this.bodyMat);
    lobe.scale.set(0.22, 0.5, 0.45); lobe.position.set(sx * 0.22, -1.6, 0.15);
    const concha = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.MeshPhysicalMaterial({ color: 0x7a4a3e, roughness: 0.8 }));
    concha.scale.set(0.12, 0.7, 0.45); concha.position.set(sx * 0.4, -0.25, 0.2);
    const tragus = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), this.bodyMat);
    tragus.scale.set(0.16, 0.3, 0.2); tragus.position.set(sx * 0.38, -0.35, 0.8);
    ear.add(shell, helix, lobe, concha, tragus);
    ear.position.set(sx * 5.3, -1.3, -6.7);
    ear.rotation.set(0, -sx * 0.32, sx * -0.05);
    return ear;
  }

  #hair() {
    this.hairMat = new THREE.MeshPhysicalMaterial({ map: hairTexture(), roughness: 0.55, sheen: 0.6, sheenColor: new THREE.Color('#6b4a33'), sheenRoughness: 0.4 });
    this.hairMat.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vP;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vP;')
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          float ang = atan(vP.x, vP.z - (${HEAD.cz.toFixed(2)}));
          float aa = abs(ang);
          float hl = mix(4.9, 1.3, smoothstep(0.35, 0.95, aa));
          hl -= 0.3 * exp(-ang * ang / 0.03);
          hl -= 1.9 * exp(-(aa - 1.2) * (aa - 1.2) / 0.006);
          hl = mix(hl, -3.6, smoothstep(1.8, 2.5, aa));
          hl += 0.06 * sin(ang * 17.0 + 1.3);
          if (vP.y < hl) discard;`);
    };
    return new THREE.Mesh(headGeometry({ inflate: 0.22, face: false, sw: 200, sh: 150 }), this.hairMat);
  }

  #buildBrows() {
    const per = 460, rnd = rng(19), st = new Strands(per * 2, 4, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    const root = new V3(), dir = new V3(), curl = new V3();
    let i = 0;
    for (const ex of [-EYE_X, EYE_X]) {
      const ns = ex < 0 ? 1 : -1;
      for (let h = 0; h < per; h++, i++) {
        const s = Math.pow(rnd(), 0.9);                       // 0 — at the nose bridge, 1 — at the temple
        const yc = 1.34 + 0.24 * Math.sin(Math.PI * Math.pow(s, 0.75)) - 0.06 * s;
        const x = ex + ns * (0.95 - 2.05 * s) + (rnd() - .5) * 0.05, y = yc + (rnd() - .5) * lerp(0.2, 0.06, s) * 2;
        root.set(x, y, (surfZ(x, y) ?? 0.8) + 0.008);
        const k = Math.pow(s, 0.7);
        dir.set(-ns * lerp(0.25, 1, k), lerp(1, -0.18, Math.pow(s, 0.9)), 0.12 - 0.5 * k).normalize();
        curl.set(0, 0, -0.18);
        st.set(i, root, dir, curl, 0.12 + 0.09 * rnd(), 0.006, 0.035 + 0.035 * rnd());
      }
    }
    st.commit();
    return st;
  }

  /** Muscle (X-ray) mode: translucent skin, hair, brows and lashes hidden. */
  #setXray(on) {
    if (this.xray === on) return;
    this.xray = on;
    for (const m of [this.skinMat, this.bodyMat]) {
      m.transparent = on; m.opacity = on ? 0.3 : 1; m.depthWrite = !on; m.needsUpdate = true;
    }
    this.hair.visible = this.lashes.mesh.visible = this.brows.mesh.visible = !on;
  }

  /** o: { R: {up, lo}, L: {up, lo}, squeeze, xray } — lid opening of each eye. */
  update(o) {
    this.#setXray(!!o.xray);
    const root = new V3(), n = new V3(), dir = new V3(), curl = new V3();
    let i = 0;
    ['R', 'L'].forEach((side, e) => {
      const { up, lo } = o[side], ns = e === 0 ? 1 : -1, cx = e === 0 ? -EYE_X : EYE_X;
      this.uniforms.uOpen.value[e].set(up, lo, 0, 0);
      for (let j = 0; j < this.UP + this.LO; j++, i++) {
        const upper = j < this.UP, J = this.jit[i];
        const u = upper ? -0.97 + 1.94 * (j + J[0] * 0.6) / this.UP : -0.88 + 1.76 * (j - this.UP + J[0] * 0.6) / this.LO;
        const [yu, yl] = fissure(u, ns, up, lo), y = upper ? yu : yl, dx = u * HW;
        const z = Math.sqrt(Math.max(0, RL * RL - dx * dx - y * y)) + 0.004;
        root.set(cx + dx, y, z);
        n.set(dx, y, z).divideScalar(RL);
        if (upper) {
          dir.copy(n).multiplyScalar(0.6).add(curl.set(u * 0.25, 0.5, 0.6)).normalize();
          curl.set(0, 0.75, -0.25);
          this.lashes.set(i, root, dir, curl, (0.15 + 0.09 * (1 - u * u)) * (0.8 + 0.4 * J[1]), 0.007, 0.02 + 0.02 * J[2]);
        } else {
          dir.copy(n).multiplyScalar(0.5).add(curl.set(u * 0.2, -0.55, 0.45)).normalize();
          curl.set(0, -0.35, 0);
          this.lashes.set(i, root, dir, curl, (0.05 + 0.035 * (1 - u * u)) * (0.8 + 0.4 * J[1]), 0.004, 0.07 + 0.03 * J[2]);
        }
      }
    });
    this.lashes.commit();
    this.brows.mesh.position.y = -0.14 * o.squeeze;
  }
}

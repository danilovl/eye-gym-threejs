import { clamp, lerp } from './math.js';

/*
 * Shared eye geometry for the near/far page, in millimetres, in "section" coordinates:
 * x along the optical axis (front = negative, the cornea apex at −13.15, the globe centre at 0),
 * y = distance from the axis (upper half; mirror for the lower one).
 * The 3D eye uses the same numbers with axial = −x.
 */

export const CORNEA = { ca: -5.35, ra: 7.8, cp: -6.1, rp: 6.5 };
export const corneaX = y => CORNEA.ca - Math.sqrt(CORNEA.ra ** 2 - y * y);

/** Lens for accommodation acc ∈ 0..1: the front surface rounds up most, the whole lens moves forward a little.
 *  RA_NEAR / RP_NEAR are calibrated (see .dev/optics-test.mjs) so that acc = 1 focuses 25 cm onto the retina. */
export const LENS = { RA_FAR: 10, RP_FAR: 6, RA_NEAR: 6.72, RP_NEAR: 5.51 };
export function lensGeom(acc) {
  const b = lerp(4.6, 4.35, acc), Ra = lerp(LENS.RA_FAR, LENS.RA_NEAR, acc), Rp = lerp(LENS.RP_FAR, LENS.RP_NEAR, acc);
  const xa = -9.45 - 0.35 * acc;
  const sagA = Ra - Math.sqrt(Ra * Ra - b * b), sagP = Rp - Math.sqrt(Rp * Rp - b * b);
  const xe = xa + sagA, xp = xe + sagP;
  return { b, xa, xe, xp, Ra, Rp, T: xp - xa,
    front: y => xa + Ra - Math.sqrt(Ra * Ra - Math.min(y * y, Ra * Ra)),
    back: y => xp - Rp + Math.sqrt(Rp * Rp - Math.min(y * y, Rp * Rp)) };
}

/** Ciliary body (upper half): scleral spur Sp, iris root Rt, muscle inner apex C, posterior end B, process tips. */
export function ciliary(acc) {
  const Sp = [-9.0, 7.0], Rt = [-8.6, 6.1];
  const C = [lerp(-7.6, -7.95, acc), lerp(5.6, 5.15, acc)], B = [lerp(-4.5, -5.3, acc), lerp(10.5, 10.1, acc)];
  const tips = [0, 1, 2, 3].map(k => [lerp(C[0], B[0], k * 0.12) - 0.15, lerp(C[1], B[1], k * 0.12) - 0.45]);
  return { Sp, Rt, C, B, tips };
}

/** Zonule attachments on the lens (upper half): in front of the equator, at it, behind it. */
export const zonuleTargets = L => [[L.front(L.b - 0.7), L.b - 0.7], [L.xe, L.b], [L.back(L.b - 0.7), L.b - 0.7]];

/** Iris (upper half): rests on the lens; bunched and thick when the pupil is wide. Returns base (back) and front points. */
export function irisProfile(L, pupil, N = 24) {
  const pr = pupil / 2, cmp = clamp((pupil - 2) / 6, 0, 1);
  const Rt = [-8.6, 6.1], M = [L.front(pr) - 0.08, pr];
  let vx = Rt[0] - M[0], vy = Rt[1] - M[1]; const vm = Math.hypot(vx, vy); vx /= vm; vy /= vm;
  const nx = -vy, ny = vx;   // towards the front
  const th = f => (0.18 + 0.36 * Math.exp(-(((f - 0.3) / 0.16) ** 2)) + 0.16 * f) * (0.7 + 0.7 * cmp) * (1 - 0.5 * clamp((f - 0.88) / 0.12, 0, 1));
  const back = [], front = [];
  for (let i = 0; i <= N; i++) {
    const f = i / N, b = [lerp(M[0], Rt[0], f), lerp(M[1], Rt[1], f)], k = th(f);
    back.push(b); front.push([b[0] + nx * k, b[1] + ny * k]);
  }
  return { back, front, th, nx, ny, base: f => [lerp(M[0], Rt[0], f), lerp(M[1], Rt[1], f)] };
}

/* ---------------- geometric optics: exact ray tracing with Snell's law (meridional plane) ---------------- */
// refractive indices (Gullstrand–Le Grand; the lens as a homogeneous equivalent)
export const N = { cornea: 1.376, aqueous: 1.336, lens: 1.418, vitreous: 1.336 };
export const RETINA_R = 10.9;          // the photoreceptor layer, around the globe centre

function hitSphere(p, d, cx, R, side) {   // side −1: the half facing the front (x < cx), +1: the back half
  const ox = p[0] - cx, oy = p[1];
  const b = ox * d[0] + oy * d[1], c = ox * ox + oy * oy - R * R, disc = b * b - c;
  if (disc < 0) return null;
  const s = Math.sqrt(disc);
  for (const t of [-b - s, -b + s]) {
    if (t > 1e-7) { const x = p[0] + d[0] * t; if ((x - cx) * side >= 0) return [x, p[1] + d[1] * t]; }
  }
  return null;
}
function refract(d, nrm, n1, n2) {
  let nx = nrm[0], ny = nrm[1], cos = -(d[0] * nx + d[1] * ny);
  if (cos < 0) { nx = -nx; ny = -ny; cos = -cos; }
  const r = n1 / n2, k = 1 - r * r * (1 - cos * cos);
  if (k < 0) return null;                  // total internal reflection (does not happen in the eye)
  const f = r * cos - Math.sqrt(k);
  return [r * d[0] + f * nx, r * d[1] + f * ny];
}

/**
 * Traces one ray (start p, unit direction d, in air) through cornea → aqueous → pupil → lens → vitreous to the
 * retina. Returns { pts, ok, blocked, end }: blocked = stopped by the iris (outside the pupil).
 */
export function traceRay(L, p, d, pupil) {
  const S = [
    { c: CORNEA.ca, R: CORNEA.ra, side: -1, n: N.cornea },
    { c: CORNEA.cp, R: CORNEA.rp, side: -1, n: N.aqueous },
    { c: L.xa + L.Ra, R: L.Ra, side: -1, n: N.lens },
    { c: L.xp - L.Rp, R: L.Rp, side: 1, n: N.vitreous }
  ];
  const pts = [p];
  let n1 = 1;
  for (let i = 0; i < S.length; i++) {
    const s = S[i];
    if (i === 2) {   // the pupil: the iris margin rests on the lens
      const mx = L.front(pupil / 2) - 0.08, ty = p[1] + d[1] * (mx - p[0]) / d[0];
      if (Math.abs(ty) > pupil / 2) { pts.push([mx, ty]); return { pts, ok: false, blocked: true }; }
    }
    const h = hitSphere(p, d, s.c, s.R, s.side);
    if (!h) return { pts, ok: false };
    pts.push(h);
    const nd = refract(d, [(h[0] - s.c) / s.R, h[1] / s.R], n1, s.n);
    if (!nd) return { pts, ok: false };
    d = nd; p = h; n1 = s.n;
  }
  const end = hitSphere(p, d, 0, RETINA_R, 1);
  if (!end) return { pts, ok: false };
  pts.push(end);
  return { pts, ok: true, end, last: p, dir: d };
}

/** Where a narrow axial bundle from an object at dist metres (Infinity = far) comes to focus, x in mm. */
export function focusX(L, dist) {
  const apex = CORNEA.ca - CORNEA.ra, y = 0.4;
  const O = [apex - (isFinite(dist) ? dist * 1000 : 1e9), 0], T = [corneaX(y) - 0.01, y];
  let dx = T[0] - O[0], dy = T[1] - O[1]; const m = Math.hypot(dx, dy); dx /= m; dy /= m;
  const r = traceRay(L, T, [dx, dy], 8);
  if (!r.ok) return NaN;
  return r.last[0] - r.last[1] * r.dir[0] / r.dir[1];
}

export const sphOf = p => clamp((7.2 - p) / 5, 0, 1);   // sphincter activation from the pupil size, mm
export const mixRGB = a => {                              // blue (stretched) → grey → red (contracting)
  const b = [93, 151, 255], g = [150, 150, 150], r = [255, 90, 78];
  return a < 0.5 ? b.map((v, i) => lerp(v, g[i], a * 2)) : g.map((v, i) => lerp(v, r[i], (a - 0.5) * 2));
};
export const mixCol = (a, al = 1) => `rgba(${mixRGB(a).map(Math.round).join(',')},${al})`;

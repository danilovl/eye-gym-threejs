import { TAU, lerp, sstep } from '../core/math.js';

/**
 * Target point in normalized coordinates: x, y ∈ [−1, 1].
 * z ∈ [0, 1] — approach to the face (1 — at the bridge of the nose).
 * closed — lid closure, squeeze — squeezing shut, far — looking into the distance,
 * snap — abrupt gaze shift (saccade), hide — do not show the dot,
 * rest — eyes resting under the lids (Bell's phenomenon), breath — breathing cues.
 */
export const P = (x = 0, y = 0, o = {}) => ({
  x, y, z: 0, closed: 0, squeeze: 0, far: false, snap: false, hide: false, rest: false, breath: false, ...o
});

const sin = Math.sin, cos = Math.cos;

/** Circle of radius r with period per; direction flips every 2 laps. */
const circ = (r, per) => t => {
  const lap = per * 2, d = Math.floor(t / lap) % 2 ? -1 : 1, a = (t % lap) / per * TAU * d;
  return P(cos(a) * r, sin(a) * r);
};
/** Walks a polygon with a short pause at each vertex. */
const poly = (pts, side = 2) => t => {
  const n = pts.length, k = Math.floor(t / side) % n, u = sstep(0.15, 0.85, (t % side) / side);
  const a = pts[k], b = pts[(k + 1) % n];
  return P(lerp(a[0], b[0], u), lerp(a[1], b[1], u));
};
/** Sequence of points: move = 0 — jump (saccade), otherwise a smooth move over move seconds. */
const steps = (pts, dwell = 1, move = 0) => t => {
  const n = pts.length, k = Math.floor(t / dwell) % n, b = pts[k];
  if (!move) return P(b[0], b[1], { snap: true });
  const a = pts[(k - 1 + n) % n], u = sstep(0, move, t % dwell);
  return P(lerp(a[0], b[0], u), lerp(a[1], b[1], u));
};
const closedVersion = fn => t => ({ ...fn(t), closed: 1, hide: true });

export const SACC = [[-.8, .6], [.7, -.5], [.1, .8], [-.6, -.7], [.85, .2], [-.9, -.1], [.4, .65], [0, -.8], [-.35, .3], [.75, -.75]];
const STAR = [0, 2, 4, 1, 3].map(i => { const a = Math.PI / 2 + i * TAU / 5; return [cos(a) * .9, sin(a) * .9]; });
const CLOCK = [...Array(12)].map((_, i) => { const a = Math.PI / 2 - i * TAU / 12; return [cos(a) * .85, sin(a) * .85]; });
const CROSS = [[0, 0], [.9, 0], [0, 0], [0, .85], [0, 0], [-.9, 0], [0, 0], [0, -.85]];

const hor = t => P(sin(TAU * t / 4) * .9, 0);
const circle = circ(.85, 5);

export const PATHS = {
  // warm-up
  blink: t => { const ph = (t % .8) / .8; return P(0, 0, { closed: ph < .28 ? sin(ph / .28 * Math.PI) : 0 }); },
  slowBlink: t => { const u = t % 3; return P(0, 0, { closed: u < .8 ? sstep(0, .8, u) : u < 1.6 ? 1 : 1 - sstep(1.6, 2.4, u) }); },
  cross: steps(CROSS, 1, .35),
  smallCircle: circ(.4, 4),

  // smooth pursuit
  hor,
  ver: t => P(0, sin(TAU * t / 4) * .9),
  diag1: t => { const s = sin(TAU * t / 4) * .85; return P(s, s); },
  diag2: t => { const s = sin(TAU * t / 4) * .85; return P(s, -s); },
  circle,
  eight: t => { const a = TAU * t / 6; return P(sin(a) * .9, sin(2 * a) * .55); },
  butterfly: t => { const a = TAU * t / 6; return P(sin(2 * a) * .55, sin(a) * .88); },
  square: poly([[-.8, .8], [.8, .8], [.8, -.8], [-.8, -.8]], 2),
  rect: poly([[-.95, .5], [.95, .5], [.95, -.5], [-.95, -.5]], 2.2),
  diamond: poly([[0, .9], [.9, 0], [0, -.9], [-.9, 0]], 1.8),
  triangle: poly([[0, .85], [.85, -.7], [-.85, -.7]], 2.2),
  star: poly(STAR, 1.6),
  spiral: t => { const a = TAU * t / 3, r = .12 + .8 * (.5 - .5 * cos(TAU * t / 18)); return P(cos(a) * r, sin(a) * r); },
  wave: t => { const ph = (t / 8) % 2, x = ph < 1 ? ph * 2 - 1 : 3 - ph * 2; return P(x * .9, sin(TAU * t / 2.4) * .55); },
  rainbow: t => { const a = Math.PI * (.5 - .5 * cos(TAU * t / 5)); return P(cos(a) * .9, sin(a) * .75 - .25); },
  pendulum: t => { const th = .9 * sin(TAU * t / 3); return P(sin(th) * 1.05, .75 - cos(th) * 1.35); },
  heart: t => {
    const a = TAU * t / 7, x = sin(a) ** 3, y = (13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a)) / 16;
    return P(x * .85, y * .85 + .1);
  },
  fly: t => P(.55 * sin(1.3 * t) + .32 * sin(2.9 * t + 1), .45 * sin(1.7 * t + 2) + .3 * sin(3.3 * t + .5)),

  // saccades
  sacc: t => { const p = SACC[Math.floor(t / 1.3) % SACC.length]; return P(p[0], p[1], { snap: true }); },
  clock: steps(CLOCK, .8),
  horJump: steps([[-.85, 0], [.85, 0]], .9),
  verJump: steps([[0, .8], [0, -.8]], .9),
  reading: t => {
    const line = Math.floor(t / 3) % 5, u = (t % 3) / 3;
    if (u > .87) return P(-.85, .6 - ((line + 1) % 5) * .3, { snap: true });
    const k = Math.min(6, Math.floor(u / .87 * 7));
    return P(-.85 + 1.7 * k / 6, .6 - line * .3, { snap: true });
  },
  horFast: t => P(sin(TAU * t / 1.6) * .9, 0),

  // focusing
  near: t => P(0, -.05, { z: .5 - .5 * cos(TAU * t / 7) }),
  conv: t => { const u = t % 7, z = u < 2.5 ? sstep(0, 2.5, u) : u < 4.5 ? 1 : 1 - sstep(4.5, 7, u); return P(0, -.08, { z }); },
  far: () => P(0, 0, { far: true, hide: true }),
  depthSteps: t => {
    const L = [0, .5, 1, .5], k = Math.floor(t / 2.5) % 4, prev = L[(k + 3) % 4];
    return P(0, -.05, { z: lerp(prev, L[k], sstep(0, .4, t % 2.5)) });
  },
  glass: t => (t % 10 < 5 ? P(0, -.05, { z: 1 }) : P(0, 0, { far: true, hide: true })),
  focusFlex: t => P(0, -.05, { z: .5 - .5 * cos(TAU * t / 2.5) }),

  // eyes closed and eyelids
  closedHor: closedVersion(hor),
  closedCircle: closedVersion(circ(.8, 6)),
  squeeze: t => { const u = t % 5, c = u < 2.5 ? sstep(0, .35, u) : 1 - sstep(2.5, 2.9, u); return P(0, 0, { closed: c, squeeze: c, hide: true }); },
  flutter: t => P(0, 0, { closed: .5 * (.5 - .5 * cos(TAU * t / .35)) }),
  squint: t => { const u = t % 5, c = u < 3 ? sstep(0, .4, u) : 1 - sstep(3, 3.5, u); return P(0, 0, { closed: .55 * c, squeeze: .4 * c }); },
  massage: () => P(0, 0, { closed: 1, hide: true, rest: true }),

  // relaxation
  palm: () => P(0, 0, { closed: 1, hide: true, rest: true, breath: true }),
  defocus: () => P(0, 0, { far: true, hide: true })
};

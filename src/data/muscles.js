import { clamp } from '../core/math.js';

/** The six extraocular muscles. Names and descriptions live in src/locales. */
export const MUS = ['LR', 'MR', 'SR', 'IR', 'SO', 'IO'];
export const ANTAG = { SR: 'IR', IR: 'SR', MR: 'LR', LR: 'MR', SO: 'IO', IO: 'SO' };
/** Intrinsic/auxiliary muscles, shown as separate bars. */
export const EXTRA = ['cil', 'orb', 'lev'];

/**
 * Simplified activation model driven by gaze direction.
 * yaw/pitch — eye rotation (rad), n — sign of the nasal side along X (+1 right eye, −1 left).
 * Returns s ∈ [−1, 1] per muscle: >0 contracts, <0 stretches (the antagonist is working).
 * Vertical recti act most in abduction, obliques in adduction.
 */
export function muscleActs(yaw, pitch, n) {
  const h = clamp(-n * yaw / 0.7, -1, 1);       // >0 — towards the temple (abduction)
  const v = clamp(pitch / 0.55, -1, 1);         // >0 — up
  const a = (h + 1) / 2;
  const r = {
    LR: Math.max(0, h), MR: Math.max(0, -h),
    SR: Math.max(0, v) * (0.35 + 0.65 * a), IO: Math.max(0, v) * (0.35 + 0.65 * (1 - a)),
    IR: Math.max(0, -v) * (0.35 + 0.65 * a), SO: Math.max(0, -v) * (0.35 + 0.65 * (1 - a))
  };
  const s = {};
  for (const k of MUS) s[k] = clamp(r[k] - r[ANTAG[k]], -1, 1);
  return s;
}

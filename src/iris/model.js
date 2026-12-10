import { t } from '../core/i18n.js';
import { clamp, lerp } from '../core/math.js';

/* Near / far model of the page: object distance ↔ slider, accommodation demand, pupil size. */

export const D_NEAR = 0.25, D_FAR = 100;   // metres: 25 cm … 100 m

/** Slider position u ∈ [0, 1] ↔ distance (log scale, so near distances get most of the track). */
export const toDist = u => D_NEAR * Math.pow(D_FAR / D_NEAR, u);
export const toU = d => Math.log(d / D_NEAR) / Math.log(D_FAR / D_NEAR);

/** Accommodation demand 0…1 for a distance: 4 D (25 cm) = full range. */
export const demandOf = d => clamp(1 / d / 4, 0, 1);

/** Pupil diameter (mm) for the light level and accommodation: bright light and near work narrow it. */
export const pupilOf = (light, acc) => clamp(lerp(7, 2.6, light) - 1.7 * acc, 2, 8);

export const fmtDist = d => (d < 1 ? `${Math.round(d * 100)} ${t('iris.cm')}` : d < 10 ? `${+d.toFixed(1)} ${t('iris.m')}` : `${Math.round(d)} ${t('iris.m')}`);

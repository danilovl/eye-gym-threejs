import { t } from '../core/i18n.js';
import { EXERCISES, GROUPS, PROGRAMS, EXMAP } from '../data/exercises.js';
import { PATHS } from '../data/paths.js';
import { PREP } from '../core/trainer.js';

const ICONS = {
  lid: '<svg viewBox="0 0 40 40"><path d="M8 18c6 8 18 8 24 0"/><path d="M12 24l-2 4M20 26v4M28 24l2 4"/></svg>',
  depth: '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="3"/><circle cx="20" cy="20" r="9" opacity=".6"/><circle cx="20" cy="20" r="15" opacity=".3"/></svg>',
  far: '<svg viewBox="0 0 40 40"><path d="M6 28h28"/><path d="M10 28l8-12 5 7 4-4 7 9"/></svg>'
};
const glyphCache = {};

/** Exercise path thumbnail (drawn from the same function that moves the dot). */
export function glyph(ex) {
  if (typeof ex.gl === 'string') return ICONS[ex.gl];
  if (glyphCache[ex.id]) return glyphCache[ex.id];
  const fn = PATHS[ex.id], N = 240;
  let d = '';
  for (let i = 0; i <= N; i++) {
    const p = fn(i / N * ex.gl.T);
    d += (i ? 'L' : 'M') + (20 + p.x * 15).toFixed(1) + ' ' + (20 - p.y * 15).toFixed(1);
  }
  return (glyphCache[ex.id] = `<svg viewBox="0 0 40 40"><path d="${d}"/></svg>`);
}

export const progSeconds = p => p.items.reduce((a, it) => a + (it.dur || EXMAP[it.id].dur) + PREP, 0);

const FREE_ICON = '<svg viewBox="0 0 40 40"><path d="M6 20c5-7 23-7 28 0-5 7-23 7-28 0z"/><circle cx="20" cy="20" r="4"/><path d="M27 27l6 6m0-5v5h-5"/></svg>';

export function renderSidebar(el, { exId = null, progId = null } = {}) {
  let h = `<button class="ex free${exId ? '' : ' on'}" data-free>${FREE_ICON}<span><b>${t('ui.freeGroup')}</b><small>${t('ui.freeShort')}</small></span></button>`;
  h += `<h3>${t('ui.programs')}</h3>`;
  h += PROGRAMS.map(p => `<button class="pg${p.id === progId ? ' on' : ''}" data-prog="${p.id}"><b>${t('progs.' + p.id)}</b><small>${t('ui.progMeta', { n: p.items.length, m: Math.round(progSeconds(p) / 60) })}</small></button>`).join('');
  for (const g of GROUPS) {
    h += `<h3>${t('groups.' + g)}</h3>`;
    h += EXERCISES.filter(e => e.group === g).map(e =>
      `<button class="ex${e.id === exId ? ' on' : ''}" data-ex="${e.id}">${glyph(e)}<span><b>${t('ex.' + e.id + '.name')}</b><small>${t('ui.sec', { n: e.dur })}</small></span></button>`
    ).join('');
  }
  el.innerHTML = h;
}

export function markActive(el, exId, progId) {
  el.querySelectorAll('.ex').forEach(b => b.classList.toggle('on', 'free' in b.dataset ? !exId : b.dataset.ex === exId));
  el.querySelectorAll('.pg').forEach(b => b.classList.toggle('on', !!progId && b.dataset.prog === progId));
  el.querySelector('.ex.on')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

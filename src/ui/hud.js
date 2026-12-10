import { t } from '../core/i18n.js';
import { MUS } from '../data/muscles.js';

const $ = s => document.querySelector(s);
export const fmt = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

/** Big centre caption: countdown, pause, "look far", breathing. Re-rendered only when the state changes. */
export class MidText {
  constructor(el) { this.el = el; this.key = null; this.breath = ''; }
  set(key, html) {
    if (key === this.key) return;
    this.key = key; this.el.innerHTML = html;
  }
  breathing(inhale) {
    const word = inhale ? t('ui.inhale') : t('ui.exhale');
    if (this.key !== 'breath') { this.set('breath', '<span class="breath"></span><span class="bw"></span>'); this.breath = ''; }
    if (this.breath !== word) {
      this.breath = word;
      this.el.firstElementChild.style.transform = `scale(${inhale ? 1 : 0.6})`;
      this.el.lastElementChild.textContent = word;
    }
  }
}

/** "Which muscles are working now" line. */
export function workingText({ closed, squeeze, rest, R, L, acc, idle }) {
  if (closed > 0.6) {
    if (squeeze > 0.5) return t('ui.wClosedSqueeze');
    if (rest) return t('ui.wClosedRest');
  }
  const parts = [];
  for (const [side, a] of [['wRight', R], ['wLeft', L]]) {
    const on = MUS.filter(k => a[k] > 0.3).sort((x, y) => a[y] - a[x]).map(k => t(`muscles.${k}.name`).toLowerCase());
    if (on.length) parts.push(`${t('ui.' + side)}: <b>${on.join(', ')}</b>`);
  }
  if (acc > 0.7) parts.push(t('ui.wCiliary'));
  if (!parts.length) return idle ? t('ui.wIdle') : t('ui.wBalance');
  return (closed > 0.6 ? t('ui.wClosedMove') : t('ui.wContract')) + parts.join(' · ');
}

export function setPlayIcon(playing, active) {
  $('#playIco').innerHTML = playing
    ? '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>'
    : '<path d="M8 5v14l11-7z"/>';
  $('#bPlay').setAttribute('aria-label', playing ? t('ui.pause') : t('ui.play'));
  for (const id of ['#bPrev', '#bNext', '#bStop']) $(id).disabled = !active;
}

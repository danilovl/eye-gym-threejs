import { t } from '../core/i18n.js';
import { MUS, EXTRA } from '../data/muscles.js';

/** Muscle table: per eye a "stretch ← rest → contract" bar and the length change. */
export class MusclePanel {
  constructor(el, onSelect) {
    this.el = el; this.sel = null;
    el.addEventListener('click', e => { const b = e.target.closest('.br[data-k]'); if (b) onSelect(b.dataset.k); });
    this.render();
  }

  render() {
    const bar = (id, one) => `<span class="bt${one ? ' one' : ''}" id="${id}">${one ? '' : '<i class="n"></i>'}<i class="p"></i></span>`;
    let h = `<div class="bh"><span>${t('ui.colMuscle')}</span><span>${t('ui.colRight')}</span><span>${t('ui.colLeft')}</span><span>${t('ui.colLen')}</span></div>`;
    h += MUS.map(k => `<button class="br${k === this.sel ? ' sel' : ''}" data-k="${k}"><span class="bn">${t(`muscles.${k}.name`)}<small>${t(`muscles.${k}.n`)}</small></span>${bar('bR' + k)}${bar('bL' + k)}<span class="bl" id="len${k}"></span></button>`).join('');
    h += '<div class="sep"></div>';
    h += EXTRA.map(k => `<div class="br static"><span class="bn">${t(`extra.${k}.name`)}<small>${t(`extra.${k}.sub`)}</small></span>${bar('bR' + k, 1)}${bar('bL' + k, 1)}<span class="bl"></span></div>`).join('');
    this.el.innerHTML = h;
    const pair = id => { const e = document.getElementById(id); return [e.querySelector('.n'), e.querySelector('.p')]; };
    this.els = {};
    for (const k of [...MUS, ...EXTRA]) this.els[k] = { R: pair('bR' + k), L: pair('bL' + k), len: document.getElementById('len' + k) };
  }

  setSelected(k) {
    this.sel = k;
    this.el.querySelectorAll('.br[data-k]').forEach(b => b.classList.toggle('sel', b.dataset.k === k));
  }

  /** R, L — muscle activations (−1…1); len — right-eye length change (%); extra — {cil, orb, lev} 0…1. */
  update(R, L, len, extra) {
    const set = ([n, p], s) => {
      if (n) n.style.transform = `scaleX(${Math.max(0, -s).toFixed(3)})`;
      p.style.transform = `scaleX(${Math.max(0, s).toFixed(3)})`;
    };
    for (const k of MUS) {
      set(this.els[k].R, R[k]); set(this.els[k].L, L[k]);
      const d = len[k];
      this.els[k].len.textContent = (d > 0.5 ? '+' : d < -0.5 ? '−' : '') + Math.abs(d).toFixed(0) + '%';
    }
    for (const k of EXTRA) { set(this.els[k].R, extra[k]); set(this.els[k].L, extra[k]); }
  }
}

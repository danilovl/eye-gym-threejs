import { t } from '../core/i18n.js';

/**
 * Loading screen. Its markup and styles are inline in the page (#boot), so it shows before any script arrives;
 * until then the bar creeps on a CSS animation. Once the code runs, the bar shows real progress:
 * the code itself is the first 30 %, the head model download goes up to 90 %, the scene preparation to 100 %.
 */
const el = document.getElementById('boot');
const bar = el?.querySelector('i');
const msg = el?.querySelector('p');
let shown = 0, msgKey = '';

if (el) el.setAttribute('aria-label', t('boot.label'));

function set(frac, key, vars) {
  if (!el) return;
  frac = Math.max(shown, Math.min(1, frac));               // never goes back
  if (frac !== shown) {
    shown = frac;
    bar.style.animation = 'none';                          // JS takes over from the CSS creep
    bar.style.width = (frac * 100).toFixed(1) + '%';
  }
  const text = key ? t(key, vars) : '';
  if (text !== msgKey) { msgKey = text; msg.textContent = text; }
}

export const boot = {
  /** the page's code has loaded and started */
  code() { set(0.3, document.body.classList.contains('iris-page') ? 'boot.scene' : 'boot.model'); },
  /** head model download; loaded / total in bytes (total is 0 when the server does not send the size) */
  model(loaded, total) {
    if (total > 0 && loaded >= total) boot.scene();         // downloaded: textures are decoded next
    else if (total > 0) set(0.3 + 0.6 * loaded / total, 'boot.model');
    else set(Math.min(0.85, 0.3 + loaded / 2.5e7), 'boot.modelMb', { mb: (loaded / 1048576).toFixed(1) });
  },
  /** model is in, shaders and textures are being prepared */
  scene() { set(0.92, 'boot.scene'); },
  /** everything is drawn: fade out and remove */
  done() {
    if (!el || el.dataset.done) return;
    el.dataset.done = '1';
    set(1, '');
    el.classList.add('out');
    setTimeout(() => el.remove(), 450);
  }
};

import { cfg, setCfg } from '../core/store.js';

/*
 * OLED mode: pure black (#000) background, panels and 3D views instead of the charcoal theme.
 * The <html> class is set by an inline script in the page head before the first paint;
 * this module keeps it, the toggle button and the 3D scenes in step.
 */

const subs = [];

/** Calls fn(on) now and on every change. */
export function onOled(fn) { subs.push(fn); fn(cfg.oled); }

function apply() {
  document.documentElement.classList.toggle('oled', cfg.oled);
  for (const fn of subs) fn(cfg.oled);
}

/** Wires the toggle button. */
export function bindOled(btn) {
  btn.setAttribute('aria-pressed', cfg.oled);
  btn.onclick = () => { setCfg('oled', !cfg.oled); btn.setAttribute('aria-pressed', cfg.oled); apply(); };
  apply();
}

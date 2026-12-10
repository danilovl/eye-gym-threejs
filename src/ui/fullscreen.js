import { setText, setHtml } from './dom.js';

/**
 * Full-screen mode: only the dot, over the whole screen; the same exercises, so the eyes travel their full
 * range. While it is on, the page skips its 3D views entirely.
 * onEnter() — called when the mode turns on (e.g. to start a program if none is running).
 */
export class FullscreenDot {
  constructor({ onEnter } = {}) {
    const $ = id => document.getElementById(id);
    this.el = $('fs'); this.dot = $('fsDot'); this.btn = $('tScreen');
    this.mid = $('fsMid'); this.name = $('fsName'); this.time = $('fsTime'); this.text = $('fsText');
    this.on = false;
    this.onEnter = onEnter;
    this.btn.setAttribute('aria-pressed', false);
    this.btn.onclick = () => this.set(true);
    $('fsExit').onclick = () => this.set(false);
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) this.set(false); });
  }

  set(on) {
    if (this.on === on) return;
    this.on = on;
    this.el.hidden = !on;
    this.btn.setAttribute('aria-pressed', on);
    if (on) {
      this.onEnter?.();
      this.el.requestFullscreen?.().catch(() => { /* not allowed: the overlay still covers the window */ });
    } else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }

  /**
   * p — exercise point (x, y ∈ [−1, 1], z approach, flags hide/far/closed/rest); phase — 'idle' | 'prep' | 'go';
   * hud — texts copied from the main view: { mid (html), name, time, text }.
   */
  frame(p, phase, now, hud) {
    // the exercise's x, y span the whole screen (minus a margin); approach (z) grows the dot
    const W = innerWidth, H = innerHeight, m = 40;
    const sx = W / 2 + p.x * (W / 2 - m), sy = H / 2 - p.y * (H / 2 - m);
    const sc = (1 + p.z * 1.5) * (phase === 'prep' ? 1 + 0.25 * Math.sin(now / 150) : 1);
    this.dot.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) scale(${sc.toFixed(3)})`;
    this.dot.classList.toggle('off', phase === 'idle' || p.hide || p.far || p.closed > 0.5 || p.rest);
    setHtml(this.mid, hud.mid);
    setText(this.name, hud.name);
    setText(this.time, hud.time);
    setText(this.text, hud.text);
  }
}

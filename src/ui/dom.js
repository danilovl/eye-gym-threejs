/* Small DOM helpers for code that runs every frame: write only what changed, skip what is not visible. */

/** Sets the text only when it differs (every write invalidates style and layout). */
export const setText = (el, s) => { if (el.textContent !== s) el.textContent = s; };

/** Sets innerHTML only when it differs. */
export const setHtml = (el, s) => { if (el.innerHTML !== s) el.innerHTML = s; };

// which elements are on screen (display:none or scrolled out of view → not intersecting)
const shown = new Map();
const io = new IntersectionObserver(es => es.forEach(e => shown.set(e.target, e.isIntersecting)));

/** True while the element is (at least partly) visible; the first call starts watching it and says yes. */
export function onScreen(el) {
  if (!shown.has(el)) { shown.set(el, true); io.observe(el); }
  return shown.get(el);
}

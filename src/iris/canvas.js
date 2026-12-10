/* 2D canvas helpers of the near/far page. */

export const TAU = Math.PI * 2;
export const FONT = w => `${w} 12px "Golos Text", system-ui, sans-serif`;

// canvas sizes come from a ResizeObserver: reading getBoundingClientRect in every frame forces a layout
const sizes = new Map();
const ro = new ResizeObserver(es => es.forEach(e => sizes.set(e.target, { width: e.contentRect.width, height: e.contentRect.height })));

/** Sizes the canvas backing store to its CSS box × device pixel ratio; returns the context in CSS pixels. */
export function fit(cv) {
  if (!sizes.has(cv)) { const b = cv.getBoundingClientRect(); sizes.set(cv, { width: b.width, height: b.height }); ro.observe(cv); }
  const r = sizes.get(cv), k = Math.min(devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.round(r.width * k)), h = Math.max(1, Math.round(r.height * k));
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const c = cv.getContext('2d'); c.setTransform(k, 0, 0, k, 0, 0);
  return { c, w: r.width, h: r.height };
}

/* labels with leader lines, laid out in two rows at the top and bottom so they never overlap */
export function drawLabels(c, items, w, yTop, yBot) {
  c.font = FONT(500); c.textBaseline = 'middle'; c.textAlign = 'center';
  for (const g of ['t', 'b']) {
    const L = items.filter(i => i.g === g).sort((p, q) => p.x - q.x);
    L.forEach((it, i) => { it.row = i % 2; it.w = c.measureText(it.text).width; });
    for (const r of [0, 1]) {
      const R = L.filter(i => i.row === r);
      let px = -Infinity;
      for (const it of R) { it.tx = Math.max(it.x, px + it.w / 2 + 12, it.w / 2 + 6); px = it.tx + it.w / 2; }
      const over = R.length ? R[R.length - 1].tx + R[R.length - 1].w / 2 - (w - 6) : 0;
      if (over > 0) for (const it of R) it.tx -= over;
    }
    for (const it of L) it.ty = g === 't' ? yTop + it.row * 17 : yBot - it.row * 17;
  }
  for (const it of items) {
    c.strokeStyle = it.col || 'rgba(241,235,227,.45)'; c.fillStyle = it.col || 'rgba(241,235,227,.9)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(it.x, it.y); c.lineTo(it.tx, it.ty + (it.g === 't' ? 8 : -8)); c.stroke();
    c.beginPath(); c.arc(it.x, it.y, 2.2, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(14,16,19,.9)'; c.lineWidth = 3.5; c.strokeText(it.text, it.tx, it.ty);   // readable over the eye
    c.fillStyle = '#f1ebe3'; c.fillText(it.text, it.tx, it.ty);
  }
  c.textBaseline = 'alphabetic';
}

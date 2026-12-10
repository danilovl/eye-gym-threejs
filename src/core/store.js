const PREFIX = 'eyegym.';

export const store = {
  get(k, d) {
    try { const v = localStorage.getItem(PREFIX + k); return v == null ? d : JSON.parse(v); } catch { return d; }
  },
  set(k, v) {
    try { localStorage.setItem(PREFIX + k, JSON.stringify(v)); } catch { /* private mode */ }
  }
};

/** User settings, persisted between visits. */
export const cfg = {
  speed: store.get('speed', 1),
  voice: store.get('voiceOn', false),
  rays: store.get('rays', true),
  xray: store.get('xray', false),  labels: store.get('labels', true),
  hints: store.get('hints', false),   // the bottom line with the working muscles is off by default
  anatSide: store.get('anatSide', 'R'),
  opacity: store.get('scleraOpacity', 0.85),   // new key: the old default (0.35) hid the globe's contour
  oled: store.get('oled', false),   // pure black background; the pages' inline head script reads the same key
  lang: store.get('lang', 'en')
};

const KEYS = { voice: 'voiceOn', opacity: 'scleraOpacity' };
export function setCfg(k, v) { cfg[k] = v; store.set(KEYS[k] || k, v); }

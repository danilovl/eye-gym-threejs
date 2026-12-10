import { cfg } from './store.js';
import { dict } from './i18n.js';

let audio;

/** Short beep when the exercise changes. */
export function beep(freq = 660, dur = 0.12) {
  try {
    audio = audio || new AudioContext();
    const o = audio.createOscillator(), g = audio.createGain(), now = audio.currentTime;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.12, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(g).connect(audio.destination);
    o.start(); o.stop(now + dur + 0.02);
  } catch { /* audio unavailable */ }
}

/** Speaks hints with the browser voice in the current language. */
export function say(text) {
  if (!cfg.voice || !('speechSynthesis' in window)) return;
  try {
    speechSynthesis.cancel();
    const lang = dict().meta.voice;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang; u.rate = 1.03;
    const prefix = lang.slice(0, 2).toLowerCase();
    const v = speechSynthesis.getVoices().find(x => x.lang && x.lang.toLowerCase().startsWith(prefix));
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  } catch { /* speech unavailable */ }
}

export function hush() { try { speechSynthesis.cancel(); } catch { /* none */ } }

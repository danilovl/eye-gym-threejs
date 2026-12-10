import ru from '../locales/ru.js';
import en from '../locales/en.js';
import { cfg, setCfg } from './store.js';

/** To add a language: create src/locales/xx.js modelled on ru.js and register it here. */
export const LOCALES = { ru, en };

let cur = LOCALES[cfg.lang] ? cfg.lang : 'en';   // English by default
const subs = new Set();

export const getLang = () => cur;
export const dict = () => LOCALES[cur];

const pick = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);

/** t('ui.step', {i: 1, n: 5}) — string from the current dictionary with {variable} substitution. */
export function t(path, vars) {
  let v = pick(LOCALES[cur], path);
  if (v == null) v = pick(LOCALES.ru, path);
  if (v == null) return path;
  if (vars && typeof v === 'string') v = v.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
  return v;
}

export function setLang(l) {
  if (!LOCALES[l] || l === cur) return;
  cur = l; setCfg('lang', l);
  applyStatic();
  subs.forEach(f => f(l));
}
export const onLang = f => subs.add(f);

/** Translates static markup marked with data-i18n, data-i18n-title, data-i18n-aria. */
export function applyStatic(root = document) {
  document.documentElement.lang = cur;
  document.title = t('ui.title') + ' 3D';
  root.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-title]').forEach(el => { el.title = t(el.dataset.i18nTitle); });
  root.querySelectorAll('[data-i18n-aria]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
}

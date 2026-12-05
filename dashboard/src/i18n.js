// Traductions FR / EN / ES. La clé est la phrase française (lisible dans le code) ou un identifiant court
// (moteur Investir). Les variables s'écrivent {nom} et sont remplacées par t(clé, { nom: valeur }).
import { useSyncExternalStore } from 'react';
import { EN, ES, FR_IDS } from './locales.js';

export const LANGS = {
  fr: { label: 'FR', name: 'Français', locale: 'fr-FR', tcgdex: 'fr' },
  en: { label: 'EN', name: 'English', locale: 'en-GB', tcgdex: 'en' },
  es: { label: 'ES', name: 'Español', locale: 'es-ES', tcgdex: 'es' },
};
const KEY = 'pokeinvest.lang';
const DICTS = { fr: FR_IDS, en: EN, es: ES };

function detect() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved && LANGS[saved]) return saved;
  } catch { /* navigation privée */ }
  const nav = (typeof navigator !== 'undefined' && navigator.language || 'fr').slice(0, 2);
  return LANGS[nav] ? nav : 'fr';
}

let current = detect();
const listeners = new Set();
if (typeof document !== 'undefined') document.documentElement.lang = current;

export const getLang = () => current;
export const locale = () => LANGS[current].locale;

export function setLang(lang) {
  if (!LANGS[lang] || lang === current) return;
  current = lang;
  try { localStorage.setItem(KEY, lang); } catch { /* navigation privée */ }
  document.documentElement.lang = lang;
  listeners.forEach((l) => l());
}

/** Hook : re-rend le composant quand la langue change. */
export function useLang() {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, getLang, getLang);
}

export function t(key, params) {
  let s = DICTS[current][key] ?? FR_IDS[key] ?? key;
  if (params) s = s.replace(/\{(\w+)\}/g, (m, k) => (params[k] ?? m));
  return s;
}

export const fmtMoney = (v, currency) => (v == null ? '–' : v.toLocaleString(locale(), { style: 'currency', currency }));
export const fmtDate = (d, opts) => new Date(d).toLocaleDateString(locale(), opts);
export const fmtInt = (n) => n.toLocaleString(locale());

/** Nom d'une rareté dans la langue du site (« Special Illustration Rare » → « Illustration spéciale rare »). */
export function rarityName(r) {
  if (!r) return r;
  const k = `rarity.${String(r).toLowerCase()}`;
  const v = t(k);
  return v === k ? r : v;
}

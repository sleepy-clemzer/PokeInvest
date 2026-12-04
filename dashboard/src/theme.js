// Mode jour (Mentali) / nuit (Noctali). Choix gardé dans le navigateur ; sinon on suit le réglage du système.
import { useSyncExternalStore } from 'react';

export const THEMES = {
  light: { pokemon: 'Mentali', sprite: 196 },
  dark: { pokemon: 'Noctali', sprite: 197 },
};
const KEY = 'pokeinvest.theme';

export const spriteUrl = (n) => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${n}.png`;

function detect() {
  try {
    const saved = localStorage.getItem(KEY);
    if (THEMES[saved]) return saved;
  } catch { /* navigation privée */ }
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

let current = detect();
const listeners = new Set();
const apply = () => { if (typeof document !== 'undefined') document.documentElement.dataset.theme = current; };
apply();

export const getTheme = () => current;

export function setTheme(theme) {
  if (!THEMES[theme] || theme === current) return;
  current = theme;
  try { localStorage.setItem(KEY, theme); } catch { /* navigation privée */ }
  apply();
  listeners.forEach((l) => l());
}

export function useTheme() {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, getTheme, getTheme);
}

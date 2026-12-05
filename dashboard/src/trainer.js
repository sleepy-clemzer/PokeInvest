// Profil de dresseur côté site : type préféré (couleur des accents) et Pokémon préféré.
// Gardé aussi dans le navigateur pour appliquer la couleur dès le premier affichage.
import { useSyncExternalStore } from 'react';
import { typeBySlug } from '../shared/trainer.js';

const KEY = 'pokeinvest.trainer';
let current = null; // { type, pokemon } | null
let preview = null; // type survolé dans le questionnaire
const listeners = new Set();

try {
  const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (saved && typeBySlug(saved.type)) current = saved;
} catch { /* navigation privée */ }

function apply() {
  if (typeof document === 'undefined') return;
  const slug = preview || current?.type;
  if (slug) document.documentElement.dataset.type = slug;
  else delete document.documentElement.dataset.type;
}
apply();
const emit = () => { apply(); listeners.forEach((l) => l()); };

export const getTrainer = () => current;
export function setTrainer(trainer) {
  current = trainer && typeBySlug(trainer.type) ? { type: trainer.type, pokemon: trainer.pokemon } : null;
  try { if (current) localStorage.setItem(KEY, JSON.stringify(current)); else localStorage.removeItem(KEY); } catch { /* idem */ }
  emit();
}
/** Aperçu de la couleur d'un type pendant le choix (null pour revenir au type enregistré). */
export function previewType(slug) { preview = slug || null; emit(); }

export const useTrainer = () => useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, getTrainer, getTrainer);

/** Questionnaire passé « plus tard » : on ne le repropose pas à chaque visite. */
const SKIP = 'pokeinvest.trainer.skip';
export const skippedSetup = (uid) => { try { return localStorage.getItem(SKIP) === uid; } catch { return false; } };
export const skipSetup = (uid) => { try { localStorage.setItem(SKIP, uid); } catch { /* idem */ } };

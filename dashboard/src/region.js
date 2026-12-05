// Région Pokémon d'une extension (Kanto pour le set de base, Paldea pour Écarlate et Violet…) et région affichée en fond de page.
import { useEffect, useSyncExternalStore } from 'react';

export const REGIONS = ['kanto', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos', 'alola', 'galar', 'paldea'];
export const REGION_NAMES = {
  kanto: 'Kanto', johto: 'Johto', hoenn: 'Hoenn', sinnoh: 'Sinnoh', unova: 'Unys', kalos: 'Kalos', alola: 'Alola', galar: 'Galar', paldea: 'Paldea',
};

// identifiants TCGdex : préfixe de l'extension → région de la génération
const RULES = [
  [/^(base|gym|lc|si)/, 'kanto'],
  [/^(neo|ecard|hgss|col|np)/, 'johto'],
  [/^(ex|pop|tk-ex)/, 'hoenn'],
  [/^(dp|pl)/, 'sinnoh'],
  [/^(bw|dv|rc)/, 'unova'],
  [/^(xy|g1|me)/, 'kalos'], // Méga-Évolution : Illumis (Légendes Pokémon Z-A)
  [/^(sm|sma|det)/, 'alola'],
  [/^(swsh|cel|pgo|fut)/, 'galar'],
  [/^sv/, 'paldea'],
];

export function regionOf(setId) {
  const id = String(setId ?? '').toLowerCase();
  for (const [re, region] of RULES) if (re.test(id)) return region;
  return null;
}

let current = null;
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };

/** Affiche la région en fond de page tant que le composant est monté. */
export function useRegion(region) {
  useEffect(() => {
    if (!region) return undefined;
    current = region; emit();
    return () => { if (current === region) { current = null; emit(); } };
  }, [region]);
}

export const useCurrentRegion = () => useSyncExternalStore(subscribe, () => current, () => null);

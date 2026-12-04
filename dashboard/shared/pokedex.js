// Pokédex du quiz : 1 025 Pokémon avec noms FR/EN/ES, types et génération (données PokeAPI, voir scripts/build-pokedex.mjs).
import RAW from './pokedex.json' with { type: 'json' };

const LANG_COL = { fr: 2, en: 3, es: 4 };

export const POKEMON = RAW.list.map(([id, generation, fr, en, es, types]) => ({ id, generation, names: { fr, en, es }, types }));
const BY_ID = new Map(POKEMON.map((p) => [p.id, p]));
export const GENERATIONS = [...new Set(POKEMON.map((p) => p.generation))].sort((a, b) => a - b);
export const ALL_IDS = POKEMON.map((p) => p.id);

export const pokemonById = (id) => BY_ID.get(Number(id)) || null;
export const allNames = (p) => [...new Set(Object.values(p.names))];
export const nameIn = (p, lang) => p.names[lang] ?? p.names[Object.keys(LANG_COL).find((l) => p.names[l])];
export const typeNames = (p, lang) => p.types.map((t) => RAW.types[t]?.[lang] ?? RAW.types[t]?.en ?? String(t));
export const artwork = (id) => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`;
export const typeTriple = (typeId) => ({ fr: RAW.types[typeId]?.fr, en: RAW.types[typeId]?.en, es: RAW.types[typeId]?.es });

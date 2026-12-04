// Génère shared/pokedex.json depuis les CSV publics de PokeAPI (noms FR/EN/ES, types, génération).
// Usage : node scripts/build-pokedex.mjs [dossier-des-csv]  (sans dossier : téléchargement depuis GitHub)
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BASE = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/';
const LANG = { 5: 'fr', 9: 'en', 7: 'es' };
const MAX = 1025;

async function csv(name) {
  const dir = process.argv[2];
  const text = dir ? readFileSync(join(dir, `${name}.csv`), 'utf8') : await (await fetch(BASE + name + '.csv')).text();
  const [head, ...lines] = text.trim().split(/\r?\n/);
  const keys = head.split(',');
  return lines.map((l) => {
    const cells = []; let cur = ''; let q = false;
    for (const ch of l) {
      if (ch === '"') q = !q; else if (ch === ',' && !q) { cells.push(cur); cur = ''; } else cur += ch;
    }
    cells.push(cur);
    return Object.fromEntries(keys.map((k, i) => [k, cells[i]]));
  });
}

const [names, species, ptypes, tnames] = await Promise.all(
  ['pokemon_species_names', 'pokemon_species', 'pokemon_types', 'type_names'].map(csv));

const types = {};
for (const r of tnames) {
  const l = LANG[r.local_language_id];
  if (l && Number(r.type_id) < 100) (types[r.type_id] ??= {})[l] = r.name;
}
const nameOf = {};
for (const r of names) {
  const l = LANG[r.local_language_id];
  if (l && Number(r.pokemon_species_id) <= MAX) (nameOf[r.pokemon_species_id] ??= {})[l] = r.name;
}
const typeOf = {};
for (const r of ptypes) if (Number(r.pokemon_id) <= MAX) (typeOf[r.pokemon_id] ??= [])[Number(r.slot) - 1] = Number(r.type_id);

const list = species.filter((s) => Number(s.id) <= MAX).sort((a, b) => a.id - b.id).map((s) => {
  const n = nameOf[s.id];
  if (!n?.fr || !n?.en || !n?.es) throw new Error(`noms manquants pour ${s.id}`);
  return [Number(s.id), Number(s.generation_id), n.fr, n.en, n.es, typeOf[s.id].filter(Boolean)];
});

const out = {
  source: 'PokeAPI (github.com/PokeAPI/pokeapi, données CSV)',
  fields: ['id', 'generation', 'fr', 'en', 'es', 'types'],
  types,
  list,
};
writeFileSync(new URL('../shared/pokedex.json', import.meta.url), JSON.stringify(out));
console.log(`${list.length} Pokémon, ${Object.keys(types).length} types`);

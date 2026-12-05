// Profil de dresseur : type préféré (couleur du site), Pokémon préféré, test de personnalité.
import COLORS from './typecolors.json' with { type: 'json' };
import DEX from './pokedex.json' with { type: 'json' };

/** Les 18 types, dans l'ordre du Pokédex, avec leurs noms FR/EN/ES et leurs couleurs. */
export const TYPES = Object.entries(COLORS).map(([slug, c]) => ({ slug, id: c.id, color: c.chip, ink: c.chipInk, names: DEX.types[c.id] }));
const BY_SLUG = new Map(TYPES.map((t) => [t.slug, t]));
export const typeBySlug = (slug) => BY_SLUG.get(slug) || null;
export const typeSlugOfId = (id) => TYPES.find((t) => t.id === id)?.slug ?? null;
export const MAX_POKEMON = 1025;

/** Valide un profil envoyé par le site ; renvoie { type, pokemon } ou une erreur lisible. */
export function parseTrainer(body) {
  const type = String(body?.type ?? '');
  const pokemon = Number(body?.pokemon);
  if (!BY_SLUG.has(type)) return { error: 'type inconnu' };
  if (!Number.isInteger(pokemon) || pokemon < 1 || pokemon > MAX_POKEMON) return { error: 'Pokémon inconnu' };
  return { trainer: { type, pokemon } };
}

/**
 * Test de personnalité façon Donjon Mystère : chaque réponse donne un point à 2 ou 3 types.
 * Les textes sont des clés de traduction (français), traduites par le site.
 */
export const QUESTIONS = [
  { q: 'Un week-end libre, tu…', a: [
    ['pars en randonnée en montagne', ['rock', 'ground', 'flying']],
    ["passes la journée au bord de l'eau", ['water', 'ice']],
    ['restes au chaud avec un bon livre', ['psychic', 'ghost', 'normal']],
    ['organises une grosse soirée entre potes', ['fire', 'electric', 'fairy']],
  ] },
  { q: 'Un ami a un problème. Tu…', a: [
    ["fonces l'aider sans réfléchir", ['fighting', 'fire']],
    ["l'écoutes calmement et le rassures", ['fairy', 'grass', 'normal']],
    ['trouves une solution astucieuse', ['psychic', 'steel', 'electric']],
    ["l'aides discrètement, sans en parler", ['dark', 'ghost', 'poison']],
  ] },
  { q: 'Ton moment préféré de la journée ?', a: [
    ['le lever du soleil', ['grass', 'flying', 'bug']],
    ['midi, en plein soleil', ['fire', 'electric', 'ground']],
    ['le coucher du soleil', ['dragon', 'fairy', 'water']],
    ['le cœur de la nuit', ['dark', 'ghost', 'psychic']],
  ] },
  { q: 'Face à un défi difficile…', a: [
    ["je m'entraîne jusqu'à y arriver", ['fighting', 'steel', 'rock']],
    ["j'improvise et je m'adapte", ['water', 'flying', 'normal']],
    ['je prépare une stratégie', ['psychic', 'dragon', 'poison']],
    ['je compte sur mon équipe', ['bug', 'grass', 'fairy']],
  ] },
  { q: 'Tes amis te décrivent plutôt comme…', a: [
    ['énergique', ['electric', 'fire', 'fighting']],
    ['calme', ['ice', 'water', 'steel']],
    ['mystérieux', ['ghost', 'dark', 'poison']],
    ['rêveur', ['fairy', 'psychic', 'flying']],
  ] },
  { q: 'Le paysage qui te fait rêver ?', a: [
    ['une forêt profonde', ['grass', 'bug', 'poison']],
    ['un volcan', ['fire', 'ground', 'dragon']],
    ['un glacier', ['ice', 'steel', 'water']],
    ["un ciel d'orage", ['electric', 'flying', 'dragon']],
  ] },
];

/** Types classés selon les réponses (index de réponse par question) ; égalité → ordre du Pokédex. */
export function personalityRanking(answers) {
  const score = new Map(TYPES.map((t) => [t.slug, 0]));
  answers.forEach((ai, qi) => {
    for (const slug of QUESTIONS[qi]?.a[ai]?.[1] ?? []) score.set(slug, score.get(slug) + 1);
  });
  return TYPES.map((t) => ({ slug: t.slug, score: score.get(t.slug) }))
    .sort((a, b) => b.score - a.score || typeBySlug(a.slug).id - typeBySlug(b.slug).id);
}

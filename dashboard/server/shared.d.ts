// Types des modules JS partagés avec le front (shared/*.js) utilisés par l'API.
declare module '*/shared/quiz.js' {
  export const MAX_TRIES: number;
  export function nameMatches(guess: string, names: string[]): boolean;
  export function silhouetteScore(solved: boolean, hints: number): number;
  export function priceScore(guess: number, price: number): number;
  export function dailyQuestions(seed: string, pokemonIds: number[], cards: { id: string; image?: string; cm?: { trend?: number } }[]):
    ({ kind: 'silhouette'; pokemon: number } | { kind: 'price'; card: string })[];
  export function parisDate(now?: Date): string;
  export function addDays(date: string, n: number): string;
  export function dayNumber(date: string): number;
  export function streak(dates: string[], today: string): number;
  export function shareText(date: string, scores: number[], total: number): string;
}
declare module '*/shared/pokedex.js' {
  export interface Pokemon { id: number; generation: number; names: { fr: string; en: string; es: string }; types: number[] }
  export const ALL_IDS: number[];
  export function pokemonById(id: number): Pokemon | null;
  export function allNames(p: Pokemon): string[];
  export function typeTriple(typeId: number): { fr?: string; en?: string; es?: string };
}
declare module '*/shared/trainer.js' {
  export function parseTrainer(body: unknown): { trainer?: { type: string; pokemon: number }; error?: string };
}
declare module '*/shared/badges.js' {
  export function earnedBadges(s: Record<string, number>): { id: string; earned: boolean }[];
  export function longestStreak(dates: string[]): number;
}
declare module '*/shared/variants.js' {
  export function copyValue(copy: { price?: number | null; priceAuto?: number | null } | null | undefined, marketPrice?: number | null): number | null;
}
declare module '*/shared/releases.js' {
  export interface Release { id: string; names: Record<string, string>; date: string; prerelease?: string; live?: string; pokemon?: number }
  export const RELEASES: Release[];
  export function releasesTomorrow(today: string, list?: Release[]): Release[];
  export function releaseName(r: Release, lang: string): string;
}
declare module '*/shared/sealed.js' {
  export type Stats = { low: number; median: number; count: number } | null;
  export type Group = { fr: Stats; en: Stats; all: Stats; cheapest: { title: string; price: number; url: string }[] };
  export const SEALED_TYPES: string[];
  export function productType(name: string): string | null;
  export function groupListings(items: { title: string; price: number; url: string }[]): Record<string, Group>;
  export function setKey(name: string): string;
  export function sealedValue(row: { tcgplayer: number | null; ebay: Partial<Group> | null }): { eur: number; source: string; count?: number } | null;
}
declare module '*/shared/collection.js' {
  export function valueHistory(a: { owned: { card: string; addedAt?: string; price?: number | null; priceAuto?: number | null }[];
    series: Map<string, [string, number][]>; current: Map<string, number>; today: string; maxDays?: number }):
    { points: { date: string; value: number; cards: number }[]; cards: { card: string; addedAt: string; then: number | null; now: number | null; gain: number | null }[]; start: string | null };
  export function valueSummary(r: any, days?: number): { value: number; gain: number; invested: number; change: number; changePct: number | null };
}

declare module '*/shared/jpname.js' {
  export function enName(product: string): string;
  export function translateJa(en: string | null | undefined, lang: string): string | null;
}

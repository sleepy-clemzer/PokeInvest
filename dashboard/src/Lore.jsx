// « Le savais-tu ? » : une anecdote Pokémon par jour en haut de la page d'accueil.
import { useState } from 'react';
import { LORE, loreOfDay } from '../shared/lore.js';
import { artwork, nameIn, pokemonById } from '../shared/pokedex.js';
import { parisDate } from '../shared/quiz.js';
import { getLang, t, useLang } from './i18n.js';

const KEY = 'pokeinvest.lore.hidden';
const hiddenToday = () => { try { return localStorage.getItem(KEY) === parisDate(); } catch { return false; } };

export default function Lore() {
  useLang();
  const [i, setI] = useState(() => loreOfDay(parisDate()));
  const [hidden, setHidden] = useState(hiddenToday);
  if (hidden) return null;
  const l = LORE[i];
  const p = pokemonById(l.id);
  const hide = () => { try { localStorage.setItem(KEY, parisDate()); } catch { /* navigation privée */ } setHidden(true); };
  return (
    <aside className="lore card-box" aria-label={t('Le savais-tu ?')}>
      <img src={artwork(l.id)} alt="" className="lore-art" referrerPolicy="no-referrer" />
      <div className="lore-body">
        <p className="lore-title">{l.card ? t('Le savais-tu ? · Côté cartes') : t('Le savais-tu ?')}<span className="muted small"> · {p ? nameIn(p, getLang()) : ''}</span></p>
        <p className="lore-text">{l[getLang()] || l.fr}</p>
        <button type="button" className="link small" onClick={() => setI((x) => (x + 1) % LORE.length)}>{t('Une autre anecdote →')}</button>
      </div>
      <button type="button" className="lore-close" onClick={hide} aria-label={t('Masquer pour aujourd’hui')} title={t('Masquer pour aujourd’hui')}>×</button>
    </aside>
  );
}

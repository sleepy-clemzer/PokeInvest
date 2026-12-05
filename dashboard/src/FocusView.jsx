// Focus Pokémon : toutes les cartes d'un Pokémon (Magicarpe, Pikachu…), celles qu'on a et celles qui manquent.
import { useEffect, useMemo, useState } from 'react';
import { listPokemonCards } from './tcgdex.js';
import { binderApi } from './api.js';
import { cardImages } from '../shared/images.js';
import { POKEMON, allNames, artwork, nameIn, pokemonById } from '../shared/pokedex.js';
import { normalize } from '../shared/quiz.js';
import { copyValue } from '../shared/variants.js';
import { CardTile, ErrorMsg, Loading, eur } from './components.jsx';
import { fmtInt, getLang, t, useLang } from './i18n.js';
import { useTrainer } from './trainer.js';
import { celebrate } from './fx.js';

const KEY = 'pokeinvest.focus';
const saved = () => { try { return Number(localStorage.getItem(KEY)) || null; } catch { return null; } };
const save = (id) => { try { localStorage.setItem(KEY, String(id)); } catch { /* navigation privée */ } };

/** Pokémon qui correspondent à une saisie, dans toutes les langues (« magi », « Magikarp », « 129 »). */
export function searchPokemon(query, limit = 8) {
  const q = normalize(query);
  if (!q) return [];
  if (/^\d+$/.test(q)) { const p = pokemonById(Number(q)); return p ? [p] : []; }
  const starts = []; const contains = [];
  for (const p of POKEMON) {
    const names = allNames(p).map(normalize);
    if (names.some((n) => n.startsWith(q))) starts.push(p);
    else if (names.some((n) => n.includes(q))) contains.push(p);
    if (starts.length >= limit) break;
  }
  return [...starts, ...contains].slice(0, limit);
}

export default function FocusView({ backend, onOpen }) {
  const lang = useLang();
  const trainer = useTrainer();
  const [dex, setDex] = useState(() => saved() || trainer?.pokemon || 129);
  const [input, setInput] = useState('');
  const [cards, setCards] = useState(null);
  const [error, setError] = useState(null);
  const [binder, setBinder] = useState(null); // { owned: Set, prices, copies }
  const [show, setShow] = useState('all');
  const [picking, setPicking] = useState(false);
  const pokemon = pokemonById(dex);

  const choose = (id) => { setDex(id); save(id); setInput(''); setShow('all'); setPicking(false); };

  useEffect(() => {
    let alive = true;
    setCards(null); setError(null); setBinder(null);
    listPokemonCards(dex).then((list) => alive && setCards(list)).catch((e) => alive && setError(e));
    return () => { alive = false; };
  }, [dex, lang]);

  useEffect(() => {
    if (!cards?.length || !backend?.loggedIn) return undefined;
    let alive = true;
    binderApi.cards(cards.map((c) => c.id))
      .then((r) => alive && setBinder({ owned: new Set(r.owned), prices: r.prices, copies: r.copies || {} }))
      .catch((e) => alive && setError(e));
    return () => { alive = false; };
  }, [cards, backend?.loggedIn]);

  const toggle = async (id) => {
    const has = binder.owned.has(id);
    const flip = (on) => setBinder((b) => { const owned = new Set(b.owned); if (on) owned.add(id); else owned.delete(id); return { ...b, owned }; });
    flip(!has);
    try {
      await binderApi.toggle([id], !has);
      if (!has && cards.every((c) => c.id === id || binder.owned.has(c.id))) {
        celebrate({ name: t('toutes les cartes {name}', { name: pokemon ? nameIn(pokemon, getLang()) : '' }) });
      }
    } catch (e) { flip(has); setError(e); }
  };

  const stats = useMemo(() => {
    if (!cards || !binder) return null;
    const price = (id) => copyValue(binder.copies[id], binder.prices[id]) ?? binder.prices[id] ?? null;
    const have = cards.filter((c) => binder.owned.has(c.id));
    const missing = cards.filter((c) => !binder.owned.has(c.id));
    const sum = (l) => l.reduce((s, c) => s + (price(c.id) || 0), 0);
    return {
      have: have.length, total: cards.length, pct: cards.length ? Math.round((have.length / cards.length) * 100) : 0,
      value: sum(have), missingValue: sum(missing), missingPriced: missing.filter((c) => price(c.id)).length, price,
    };
  }, [cards, binder]);

  const matches = useMemo(() => searchPokemon(input), [input]);
  const visible = (cards || []).filter((c) => show === 'all' || !binder || (show === 'owned') === binder.owned.has(c.id));
  const name = pokemon ? nameIn(pokemon, getLang()) : '?';

  return (
    <section className="focus">
      <header className="focus-head card-box">
        {pokemon && <img src={artwork(pokemon.id)} alt="" className="focus-art" referrerPolicy="no-referrer" />}
        <div className="focus-info">
          <p className="muted small">{t('Focus Pokémon')} · n° {pokemon?.id}</p>
          <h2>{t('Toutes les cartes {name}', { name })}</h2>
          {stats ? (
            <>
              <p className="binder-count"><strong>{fmtInt(stats.have)}</strong> / {fmtInt(stats.total)} {t('cartes')} · {stats.pct} %</p>
              <div className="progress" role="progressbar" aria-valuenow={stats.pct} aria-valuemin={0} aria-valuemax={100}>
                <span style={{ width: `${stats.pct}%` }} />
              </div>
              <p className="muted small">
                {t('Valeur de tes cartes : {v}', { v: eur(stats.value) })}
                {stats.missingPriced > 0 && ` · ${t('Il te manque {n} cartes cotées pour {v}', { n: stats.missingPriced, v: eur(stats.missingValue) })}`}
              </p>
            </>
          ) : cards && (
            <p className="muted">{t('{n} cartes', { n: fmtInt(cards.length) })}{!backend?.loggedIn && ` · ${t('Connecte-toi pour voir celles que tu as déjà.')}`}</p>
          )}
        </div>
        <div className="focus-pick">
          <label className="small muted" htmlFor="focus-input">{t('Changer de Pokémon')}</label>
          <input id="focus-input" type="search" className="input" value={input} onChange={(e) => setInput(e.target.value)}
                 placeholder={t('Magicarpe, Pikachu, 25…')} autoComplete="off" />
          {matches.length > 0 && (
            <ul className="focus-suggest" role="listbox">
              {matches.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => choose(p.id)}>
                    <img src={artwork(p.id)} alt="" referrerPolicy="no-referrer" loading="lazy" />
                    <span>{nameIn(p, getLang())}</span><span className="muted small">n° {p.id}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {trainer?.pokemon && trainer.pokemon !== dex && (
            <button type="button" className="link small" onClick={() => choose(trainer.pokemon)}>
              {t('Revenir à mon Pokémon préféré')}
            </button>
          )}
        </div>
      </header>

      {error && <ErrorMsg error={error} />}
      {!cards && !error && <Loading>{t('On cherche toutes les cartes {name}…', { name })}</Loading>}
      {cards && cards.length === 0 && <p className="muted state">{t('Aucune carte trouvée pour ce Pokémon.')}</p>}
      {cards && cards.length > 0 && (
        <>
          <div className="toolbar">
            {binder && (
              <>
                <div className="segmented" role="group" aria-label={t('Afficher')}>
                  {[['all', t('Toutes')], ['owned', t('Possédées')], ['missing', t('Manquantes')]].map(([k, l]) => (
                    <button key={k} type="button" className={show === k ? 'on' : ''} aria-pressed={show === k} onClick={() => setShow(k)}>{l}</button>
                  ))}
                </div>
                <button type="button" className={`btn small-btn${picking ? ' on' : ''}`} onClick={() => setPicking((p) => !p)}>
                  {picking ? t('Terminé') : t('Cocher mes cartes')}
                </button>
              </>
            )}
            {picking && <span className="muted small">{t('Clique sur les cartes que tu possèdes pour les cocher.')}</span>}
          </div>
          <div className="tiles">
            {visible.map((c) => (
              <CardTile key={c.id} image={cardImages(c.id, c.image ?? null)} name={c.setName} sub={t('n° {n}', { n: c.localId })}
                        price={stats?.price(c.id) ?? undefined}
                        owned={binder?.owned.has(c.id)} picking={picking} missing={Boolean(binder) && !binder.owned.has(c.id)}
                        edition={binder?.owned.has(c.id) ? binder.copies?.[c.id] : null}
                        onClick={() => (picking ? toggle(c.id) : onOpen(c.id))} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

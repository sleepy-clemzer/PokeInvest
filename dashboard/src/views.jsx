import { useEffect, useMemo, useState } from 'react';
import { getSet, listSets, matchSets, searchCards } from './tcgdex.js';
import { cardImages, setLogos } from '../shared/images.js';
import { CardTile, ErrorMsg, Img, Loading, SetTile, eur } from './components.jsx';
import { fmtDate, t, useLang } from './i18n.js';
import { findSet } from '../shared/pullrates.js';

/* ---------- Ma watchlist ---------- */

const SORTS = {
  price: { label: 'Prix', fn: (a, b) => (b.price ?? -1) - (a.price ?? -1) },
  up: { label: 'Plus fortes hausses (7 j)', fn: (a, b) => (b.var7 ?? -Infinity) - (a.var7 ?? -Infinity) },
  down: { label: 'Plus fortes baisses (7 j)', fn: (a, b) => (a.var7 ?? Infinity) - (b.var7 ?? Infinity) },
  name: { label: 'Nom', fn: (a, b) => a.nom.localeCompare(b.nom) },
};

export function WatchlistView({ rows, portfolio, alerts, lastDate, historyDays, onOpen }) {
  const [sort, setSort] = useState('price');
  const sorted = useMemo(() => [...rows].sort(SORTS[sort].fn), [rows, sort]);
  if (rows.length === 0) {
    return (
      <div className="empty">
        <span className="ball ball-lg" aria-hidden="true" />
        <p className="dialog">
          <strong>{t('Ton équipe est vide !')}</strong><br />
          {t('Pars explorer les hautes herbes : ouvre une collection ou cherche une carte, puis clique sur « Suivre cette carte ».')}
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="summary">
        <span>{t('{n} cartes suivies', { n: rows.length })}</span>
        {lastDate && <span>{t('prix du {d}', { d: fmtDate(lastDate) })}</span>}
        <span>{t("{n} jour(s) d'historique", { n: historyDays })}</span>
        {portfolio.count > 0 && (
          <span>{t('portefeuille {v} · plus-value nette {g}', { v: eur(portfolio.value), g: eur(portfolio.netGain) })}</span>
        )}
      </div>

      {alerts.length > 0 && (
        <ul className="alert-list" aria-label={t("Alertes des 7 derniers jours")}>
          {alerts.slice(0, 3).map((a) => (
            <li key={`${a.date}-${a.card_id}-${a.type}`}>
              <button type="button" className="link" onClick={() => onOpen(a.card_id)}>{a.message}</button>
            </li>
          ))}
        </ul>
      )}

      <div className="toolbar">
        <label>
          {t('Trier par')}{' '}
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            {Object.entries(SORTS).map(([k, s]) => <option key={k} value={k}>{t(s.label)}</option>)}
          </select>
        </label>
        {historyDays < 8 && <span className="muted small">{t("Les variations s'affichent après 7 jours d'historique.")}</span>}
      </div>

      <div className="tiles">
        {sorted.map((r) => (
          <CardTile key={r.id} image={r.image} name={r.nom} sub={r.id} price={r.price} variation={r.var7}
                    onClick={() => onOpen(r.id)} />
        ))}
      </div>
    </>
  );
}

/* ---------- Collections ---------- */

function useSets() {
  const lang = useLang();
  const [state, setState] = useState({ sets: null, error: null });
  useEffect(() => {
    listSets().then((sets) => setState({ sets, error: null })).catch((error) => setState({ sets: null, error }));
  }, [lang]);
  return state;
}

export function CollectionsView({ onOpenSet }) {
  const { sets, error } = useSets();
  const [filter, setFilter] = useState('');
  const shown = useMemo(() => (sets ? matchSets(sets, filter) : []), [sets, filter]);

  if (error) return <ErrorMsg error={error} />;
  if (!sets) return <Loading>{t("Ouverture du classeur…")}</Loading>;
  return (
    <>
      <div className="toolbar">
        <input type="search" className="input" placeholder={t("Filtrer : me6, 30th, Evolving Skies…")} value={filter}
               onChange={(e) => setFilter(e.target.value)} aria-label={t("Filtrer les collections")} />
        <span className="muted small">{t('{n} collection(s), de la plus récente à la plus ancienne', { n: shown.length })}</span>
      </div>
      {shown.length === 0
        ? <p className="muted state">{t('Aucune collection ne correspond à « {q} ».', { q: filter })}</p>
        : <div className="tiles sets">{shown.map((s) => <SetTile key={s.id} set={s} onClick={() => onOpenSet(s.id)} />)}</div>}
    </>
  );
}

export function SetView({ setId, trackedIds, onBack, onOpen, onShowPulls }) {
  const lang = useLang();
  const [state, setState] = useState({ set: null, error: null });
  const [filter, setFilter] = useState('');
  useEffect(() => {
    setState({ set: null, error: null });
    getSet(setId).then((set) => setState(set ? { set, error: null } : { set: null, error: t("cette collection est introuvable, même avec un Pokédex") }))
      .catch((error) => setState({ set: null, error }));
  }, [setId, lang]);

  const { set, error } = state;
  const cards = useMemo(() => {
    const list = set?.cards || [];
    const q = filter.toLowerCase().trim();
    return q ? list.filter((c) => c.name.toLowerCase().includes(q) || c.localId === q) : list;
  }, [set, filter]);

  return (
    <>
      <button type="button" className="link back" onClick={onBack}>{t('← Toutes les collections')}</button>
      {error && <ErrorMsg error={error} />}
      {!set && !error && <Loading>{t("On feuillette le classeur…")}</Loading>}
      {set && (
        <>
          <header className="set-header">
            <Img src={setLogos(set)} alt="" className="set-header-logo" />
            <div>
              <h2>{set.name}</h2>
              <p className="muted">
                {set.serie?.name} · {set.id} · {t('{n} cartes', { n: set.cardCount?.official ?? set.cards?.length })}
                {set.cardCount?.total > set.cardCount?.official ? t(' (+{k} secrètes)', { k: set.cardCount.total - set.cardCount.official }) : ''}
                {set.releaseDate && t(' · sortie le {d}', { d: fmtDate(set.releaseDate) })}
              </p>
              {findSet(set.id) && onShowPulls && (
                <button type="button" className="btn small-btn" onClick={() => onShowPulls(set.id)}>{t('Voir les taux de drop')}</button>
              )}
            </div>
          </header>
          <div className="toolbar">
            <input type="search" className="input" placeholder={t("Nom ou numéro dans la collection")} value={filter}
                   onChange={(e) => setFilter(e.target.value)} aria-label={t("Filtrer les cartes")} />
          </div>
          <div className="tiles">
            {cards.map((c) => (
              <CardTile key={c.id} image={cardImages(c.id, c.image ?? null)} name={c.name} sub={t('n° {n}', { n: c.localId })}
                        tracked={trackedIds.has(c.id)} onClick={() => onOpen(c.id)} />
            ))}
          </div>
        </>
      )}
    </>
  );
}

/* ---------- Recherche ---------- */

const PAGE = 48;

export function SearchView({ query, trackedIds, onOpen, onOpenSet }) {
  const lang = useLang();
  const { sets } = useSets();
  const [state, setState] = useState({ cards: null, error: null });
  const [limit, setLimit] = useState(PAGE);

  useEffect(() => {
    setState({ cards: null, error: null });
    setLimit(PAGE);
    let alive = true;
    searchCards(query)
      .then((cards) => alive && setState({ cards, error: null }))
      .catch((error) => alive && setState({ cards: null, error }));
    return () => { alive = false; };
  }, [query, lang]);

  const matchingSets = useMemo(() => (sets ? matchSets(sets, query).slice(0, 6) : []), [sets, query]);
  const setName = useMemo(() => new Map((sets || []).map((s) => [s.id, s.name])), [sets]);
  const { cards, error } = state;

  return (
    <>
      {matchingSets.length > 0 && (
        <section className="section">
          <h2>{t('Collections')}</h2>
          <div className="tiles sets">{matchingSets.map((s) => <SetTile key={s.id} set={s} onClick={() => onOpenSet(s.id)} />)}</div>
        </section>
      )}
      <section className="section">
        <h2>{t('Cartes')} {cards ? `(${cards.length})` : ''}</h2>
        {error && <ErrorMsg error={error} />}
        {!cards && !error && <Loading>{t("Ça bouge dans les hautes herbes… recherche de « {q} »", { q: query })}</Loading>}
        {cards?.length === 0 && <p className="muted state">{t("Aucun Pokémon sauvage par ici : pas de carte pour « {q} ».", { q: query })}</p>}
        {cards?.length > 0 && (
          <>
            <div className="tiles">
              {cards.slice(0, limit).map((c) => {
                const setId = c.id.slice(0, c.id.lastIndexOf('-'));
                return (
                  <CardTile key={c.id} image={cardImages(c.id, c.image ?? null)} name={c.name}
                            sub={`${setName.get(setId) || setId} · ${t('n° {n}', { n: c.localId })}`}
                            tracked={trackedIds.has(c.id)} onClick={() => onOpen(c.id)} />
                );
              })}
            </div>
            {cards.length > limit && (
              <button type="button" className="btn more" onClick={() => setLimit((l) => l + PAGE)}>
                {t('Afficher plus ({n} restantes)', { n: cards.length - limit })}
              </button>
            )}
          </>
        )}
      </section>
    </>
  );
}

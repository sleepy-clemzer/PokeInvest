import { useEffect, useMemo, useState } from 'react';
import { getSet, listSets, matchSets, searchCards } from './tcgdex.js';
import { cardImages, setLogos } from '../shared/images.js';
import { CardTile, ErrorMsg, Img, Loading, SetTile, eur } from './components.jsx';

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

  return (
    <>
      <div className="summary">
        <span>{rows.length} cartes suivies</span>
        {lastDate && <span>prix du {new Date(lastDate).toLocaleDateString('fr-FR')}</span>}
        <span>{historyDays} jour(s) d'historique</span>
        {portfolio.count > 0 && (
          <span>portefeuille {eur(portfolio.value)} · plus-value nette {eur(portfolio.netGain)}</span>
        )}
      </div>

      {alerts.length > 0 && (
        <ul className="alert-list" aria-label="Alertes des 7 derniers jours">
          {alerts.slice(0, 3).map((a) => (
            <li key={`${a.date}-${a.card_id}-${a.type}`}>
              <button type="button" className="link" onClick={() => onOpen(a.card_id)}>{a.message}</button>
            </li>
          ))}
        </ul>
      )}

      <div className="toolbar">
        <label>
          Trier par{' '}
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            {Object.entries(SORTS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
          </select>
        </label>
        {historyDays < 8 && <span className="muted small">Les variations s'affichent après 7 jours d'historique.</span>}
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
  const [state, setState] = useState({ sets: null, error: null });
  useEffect(() => {
    listSets().then((sets) => setState({ sets, error: null })).catch((error) => setState({ sets: null, error }));
  }, []);
  return state;
}

export function CollectionsView({ onOpenSet }) {
  const { sets, error } = useSets();
  const [filter, setFilter] = useState('');
  const shown = useMemo(() => (sets ? matchSets(sets, filter) : []), [sets, filter]);

  if (error) return <ErrorMsg error={error} />;
  if (!sets) return <Loading>Chargement des collections…</Loading>;
  return (
    <>
      <div className="toolbar">
        <input type="search" className="input" placeholder="Filtrer : me6, 30th, Evolving Skies…" value={filter}
               onChange={(e) => setFilter(e.target.value)} aria-label="Filtrer les collections" />
        <span className="muted small">{shown.length} collection(s), de la plus récente à la plus ancienne</span>
      </div>
      {shown.length === 0
        ? <p className="muted state">Aucune collection ne correspond à « {filter} ».</p>
        : <div className="tiles sets">{shown.map((s) => <SetTile key={s.id} set={s} onClick={() => onOpenSet(s.id)} />)}</div>}
    </>
  );
}

export function SetView({ setId, trackedIds, onBack, onOpen }) {
  const [state, setState] = useState({ set: null, error: null });
  const [filter, setFilter] = useState('');
  useEffect(() => {
    setState({ set: null, error: null });
    getSet(setId).then((set) => setState(set ? { set, error: null } : { set: null, error: 'collection introuvable' }))
      .catch((error) => setState({ set: null, error }));
  }, [setId]);

  const { set, error } = state;
  const cards = useMemo(() => {
    const list = set?.cards || [];
    const q = filter.toLowerCase().trim();
    return q ? list.filter((c) => c.name.toLowerCase().includes(q) || c.localId === q) : list;
  }, [set, filter]);

  return (
    <>
      <button type="button" className="link back" onClick={onBack}>← Toutes les collections</button>
      {error && <ErrorMsg error={error} />}
      {!set && !error && <Loading>Chargement de la collection…</Loading>}
      {set && (
        <>
          <header className="set-header">
            <Img src={setLogos(set)} alt="" className="set-header-logo" />
            <div>
              <h2>{set.name}</h2>
              <p className="muted">
                {set.serie?.name} · {set.id} · {set.cardCount?.official ?? set.cards?.length} cartes
                {set.cardCount?.total > set.cardCount?.official ? ` (+${set.cardCount.total - set.cardCount.official} secrètes)` : ''}
                {set.releaseDate && ` · sortie le ${new Date(set.releaseDate).toLocaleDateString('fr-FR')}`}
              </p>
            </div>
          </header>
          <div className="toolbar">
            <input type="search" className="input" placeholder="Nom ou numéro dans la collection" value={filter}
                   onChange={(e) => setFilter(e.target.value)} aria-label="Filtrer les cartes" />
          </div>
          <div className="tiles">
            {cards.map((c) => (
              <CardTile key={c.id} image={cardImages(c.id, c.image ?? null)} name={c.name} sub={`n° ${c.localId}`}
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
  }, [query]);

  const matchingSets = useMemo(() => (sets ? matchSets(sets, query).slice(0, 6) : []), [sets, query]);
  const setName = useMemo(() => new Map((sets || []).map((s) => [s.id, s.name])), [sets]);
  const { cards, error } = state;

  return (
    <>
      {matchingSets.length > 0 && (
        <section className="section">
          <h2>Collections</h2>
          <div className="tiles sets">{matchingSets.map((s) => <SetTile key={s.id} set={s} onClick={() => onOpenSet(s.id)} />)}</div>
        </section>
      )}
      <section className="section">
        <h2>Cartes {cards ? `(${cards.length})` : ''}</h2>
        {error && <ErrorMsg error={error} />}
        {!cards && !error && <Loading>Recherche de « {query} »…</Loading>}
        {cards?.length === 0 && <p className="muted state">Aucune carte trouvée pour « {query} ». Essaie le nom anglais (ex. Charizard).</p>}
        {cards?.length > 0 && (
          <>
            <div className="tiles">
              {cards.slice(0, limit).map((c) => {
                const setId = c.id.slice(0, c.id.lastIndexOf('-'));
                return (
                  <CardTile key={c.id} image={cardImages(c.id, c.image ?? null)} name={c.name}
                            sub={`${setName.get(setId) || setId} · n° ${c.localId}`}
                            tracked={trackedIds.has(c.id)} onClick={() => onOpen(c.id)} />
                );
              })}
            </div>
            {cards.length > limit && (
              <button type="button" className="btn more" onClick={() => setLimit((l) => l + PAGE)}>
                Afficher plus ({cards.length - limit} restantes)
              </button>
            )}
          </>
        )}
      </section>
    </>
  );
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import { loadData } from './loader.js';
import { buildRows, indexPrices, portfolio, recentAlerts } from './data.js';
import CardModal from './CardModal.jsx';
import { CollectionsView, SearchView, SetView, WatchlistView } from './views.jsx';
import InvestView from './InvestView.jsx';

const NONE = new Set();
const EMPTY = new Map();

export default function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState('watchlist');
  const [openSet, setOpenSet] = useState(null);
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [cardId, setCardId] = useState(null);

  useEffect(() => {
    loadData().then(setData).catch((e) => setError(e.message));
  }, []);

  // Recherche lancée 350 ms après la dernière frappe (2 caractères minimum).
  useEffect(() => {
    const q = input.trim();
    const t = setTimeout(() => setQuery(q.length >= 2 ? q : ''), 350);
    return () => clearTimeout(t);
  }, [input]);

  const computed = useMemo(() => {
    if (!data) return null;
    const series = indexPrices(data.prices);
    const rows = buildRows(data.watchlist, series);
    const days = [...new Set(data.prices.map((p) => p.date))].sort();
    const lastDate = days[days.length - 1] ?? null;
    return {
      series,
      rows,
      lastDate,
      historyDays: days.length,
      portfolio: portfolio(rows),
      alerts: lastDate ? recentAlerts(data.alerts, lastDate, 7) : [],
      trackedIds: new Set(data.watchlist.map((c) => c.id)),
    };
  }, [data]);

  const tracked = computed?.trackedIds ?? NONE;
  const closeModal = useCallback(() => setCardId(null), []);
  const goTab = (t) => { setTab(t); setOpenSet(null); setInput(''); setQuery(''); };
  const showSet = (id) => { setTab('collections'); setOpenSet(id); setInput(''); setQuery(''); window.scrollTo(0, 0); };

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <button type="button" className="brand" onClick={() => goTab('watchlist')}>
            <span className="ball" aria-hidden="true" />PokeInvest
          </button>
          <form className="search" role="search" onSubmit={(e) => { e.preventDefault(); setQuery(input.trim()); }}>
            <input type="search" value={input} onChange={(e) => setInput(e.target.value)}
                   placeholder="Chercher une carte ou une collection (Charizard, me6, 30th…)" aria-label="Rechercher" />
          </form>
        </div>
        <nav className="tabs" aria-label="Sections">
          <button type="button" className={!query && tab === 'watchlist' ? 'on' : ''} onClick={() => goTab('watchlist')}>
            Ma watchlist
          </button>
          <button type="button" className={!query && tab === 'collections' ? 'on' : ''} onClick={() => goTab('collections')}>
            Collections
          </button>
          <button type="button" className={!query && tab === 'invest' ? 'on' : ''} onClick={() => goTab('invest')}>
            Investir
          </button>
          {query && <span className="tab-search">Résultats pour « {query} » <button type="button" className="link" onClick={() => setInput('')}>effacer</button></span>}
        </nav>
      </header>

      <main className="page">
        {query && (
          <SearchView query={query} trackedIds={tracked} onOpen={setCardId} onOpenSet={showSet} />
        )}
        {!query && tab === 'watchlist' && (
          error ? <p className="error state">Impossible de charger la watchlist : {error}</p>
            : !computed ? <p className="muted state">Chargement des prix…</p>
              : <WatchlistView {...computed} onOpen={setCardId} />
        )}
        {!query && tab === 'collections' && (
          openSet
            ? <SetView setId={openSet} trackedIds={tracked} onBack={() => setOpenSet(null)} onOpen={setCardId} />
            : <CollectionsView onOpenSet={showSet} />
        )}

        {!query && tab === 'invest' && <InvestView trackedIds={tracked} onOpen={setCardId} />}

        <footer className="muted small">
          Données <a href="https://tcgdex.dev">TCGdex</a> : prix Cardmarket (EUR) et TCGplayer (USD).
          Outil d'aide à la décision, pas un conseil financier.
        </footer>
      </main>

      {cardId && (
        <CardModal cardId={cardId} tracked={tracked.has(cardId)} series={computed?.series ?? EMPTY} onClose={closeModal} />
      )}
    </>
  );
}

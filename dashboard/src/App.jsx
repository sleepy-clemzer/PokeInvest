import { useCallback, useEffect, useMemo, useState } from 'react';
import { loadData } from './loader.js';
import { ApiError, api, detectMode, getToken, setToken } from './api.js';
import { buildRows, indexPrices, portfolio, recentAlerts } from '../shared/data.js';
import CardModal from './CardModal.jsx';
import { CollectionsView, SearchView, SetView, WatchlistView } from './views.jsx';
import InvestView from './InvestView.jsx';
import PullRatesView from './PullRatesView.jsx';
import { LANGS, setLang, t, useLang } from './i18n.js';

const NONE = new Set();
const EMPTY_DATA = { watchlist: [], prices: [], alerts: [] };
const EMPTY = new Map();

export default function App() {
  const lang = useLang();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState('watchlist');
  const [openSet, setOpenSet] = useState(null);
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [cardId, setCardId] = useState(null);
  const [pullSet, setPullSet] = useState(null);

  const [mode, setMode] = useState(null); // 'api' | 'static'
  const [needCode, setNeedCode] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => { detectMode().then(setMode); }, []);

  useEffect(() => {
    if (!mode) return;
    if (mode === 'api' && !getToken()) { setNeedCode(true); setData(EMPTY_DATA); return; }
    loadData(mode)
      .then((d) => { setData(d); setNeedCode(false); setError(null); })
      .catch((e) => {
        if (e instanceof ApiError && e.status === 401) { setNeedCode(true); setData(EMPTY_DATA); }
        else setError(e.message);
      });
  }, [mode, version]);

  const backend = useMemo(() => ({
    mode: mode || 'static',
    canWrite: mode === 'api' && !needCode,
    reload: () => setVersion((v) => v + 1),
  }), [mode, needCode]);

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
  const goTab = (t) => { setTab(t); setOpenSet(null); setPullSet(null); setInput(''); setQuery(''); };
  const showPulls = (id) => { setTab('pulls'); setPullSet(id); setInput(''); setQuery(''); window.scrollTo(0, 0); };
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
                   placeholder={t("Chercher une carte ou une collection (Charizard, me6, 30th…)")} aria-label={t("Rechercher")} />
          </form>
          <div className="langs" role="group" aria-label={t('Langue')}>
            {Object.entries(LANGS).map(([k, l]) => (
              <button key={k} type="button" className={lang === k ? 'on' : ''} aria-pressed={lang === k} title={l.name}
                      onClick={() => setLang(k)}>{l.label}</button>
            ))}
          </div>
        </div>
        <nav className="tabs" aria-label={t("Sections")}>
          <button type="button" className={!query && tab === 'watchlist' ? 'on' : ''} onClick={() => goTab('watchlist')}>
            {t('Ma watchlist')}
          </button>
          <button type="button" className={!query && tab === 'collections' ? 'on' : ''} onClick={() => goTab('collections')}>
            {t('Collections')}
          </button>
          <button type="button" className={!query && tab === 'invest' ? 'on' : ''} onClick={() => goTab('invest')}>
            {t('Investir')}
          </button>
          <button type="button" className={!query && tab === 'pulls' ? 'on' : ''} onClick={() => goTab('pulls')}>
            {t('Taux de drop')}
          </button>
          {query && <span className="tab-search">{t('Résultats pour « {q} »', { q: query })} <button type="button" className="link" onClick={() => setInput('')}>{t('effacer')}</button></span>}
        </nav>
      </header>

      <main className="page">
        {query && (
          <SearchView query={query} trackedIds={tracked} onOpen={setCardId} onOpenSet={showSet} />
        )}
        {!query && tab === 'watchlist' && (
          error ? <p className="error state">{t('Impossible de charger la watchlist : {e}', { e: error })}</p>
            : needCode ? <AccessGate onDone={() => setVersion((v) => v + 1)} />
              : !computed ? <p className="muted state">{t('Chargement des prix…')}</p>
                : <WatchlistView {...computed} onOpen={setCardId} />
        )}
        {!query && tab === 'collections' && (
          openSet
            ? <SetView setId={openSet} trackedIds={tracked} onBack={() => setOpenSet(null)} onOpen={setCardId} onShowPulls={showPulls} />
            : <CollectionsView onOpenSet={showSet} />
        )}

        {!query && tab === 'invest' && mode && <InvestView trackedIds={tracked} onOpen={setCardId} backend={backend} />}
        {!query && tab === 'pulls' && mode && (
          <PullRatesView mode={mode} openSet={pullSet} onOpenSet={showPulls} onBack={() => setPullSet(null)} onOpen={setCardId} />
        )}

        <footer className="muted small">
          {mode === 'api' && !needCode && (
            <button type="button" className="link small" onClick={() => { setToken(''); setVersion((v) => v + 1); }}>{t('Se déconnecter')}</button>
          )}{' '}
          {t('Données')} <a href="https://tcgdex.dev">TCGdex</a>{t('footer.prices')}
        </footer>
      </main>

      {cardId && (
        <CardModal cardId={cardId} entry={data?.watchlist?.find((w) => w.id === cardId)} series={computed?.series ?? EMPTY}
                   backend={backend} onClose={closeModal} />
      )}
    </>
  );
}

/** Écran du code d'accès (une seule fois par navigateur). */
function AccessGate({ onDone }) {
  const [code, setCode] = useState('');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr(null);
    setToken(code.trim());
    try {
      await api('/auth', { auth: true });
      onDone();
    } catch (ex) {
      setToken('');
      setErr(ex.status === 401 ? t('Code incorrect.') : ex.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="gate card-box" onSubmit={submit}>
      <h2>{t('Ta watchlist est privée')}</h2>
      <p className="muted">{t("Entre ton code d'accès (variable ACCESS_CODE sur Vercel). Il est gardé dans ce navigateur.")}</p>
      <input className="input" type="password" autoComplete="current-password" value={code} onChange={(e) => setCode(e.target.value)}
             aria-label={t("Code d'accès")} placeholder={t("Code d'accès")} />
      <button type="submit" className="btn btn-primary" disabled={!code.trim() || busy}>{busy ? t('Vérification…') : t('Déverrouiller')}</button>
      {err && <p className="error">{err}</p>}
      <p className="muted small">{t('Les onglets Collections et Investir restent accessibles sans code.')}</p>
    </form>
  );
}

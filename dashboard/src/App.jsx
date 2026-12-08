import { useCallback, useEffect, useMemo, useState } from 'react';
import { loadData } from './loader.js';
import { ApiError, LOGIN_URL, authApi, detectMode } from './api.js';
import { buildRows, indexPrices, portfolio, recentAlerts } from '../shared/data.js';
import CardModal from './CardModal.jsx';
import { BinderView, CollectionsView, SearchView, SetView, WatchlistView } from './views.jsx';
import InvestView from './InvestView.jsx';
import PullRatesView from './PullRatesView.jsx';
import QuizView from './QuizView.jsx';
import FocusView from './FocusView.jsx';
import CalendarView from './CalendarView.jsx';
import SealedView from './SealedView.jsx';
import Lore from './Lore.jsx';
import { TrailerButton, TrailerCard } from './Trailer.jsx';
import Partner from './Partner.jsx';
import Celebrate from './Celebrate.jsx';
import RegionScene from './RegionScene.jsx';
import { LANGS, setLang, t, useLang } from './i18n.js';
import { Loading, ThemeToggle } from './components.jsx';
import TrainerSetup from './TrainerSetup.jsx';
import { startTour, tourDone } from './tour.js';
import { TradesView, TrainerProfile } from './Social.jsx';
import { setTrainer, skipSetup, skippedSetup, useTrainer } from './trainer.js';
import { artwork } from '../shared/pokedex.js';

const NONE = new Set();
const TABS = ['watchlist', 'binder', 'focus', 'collections', 'calendar', 'trades', 'invest', 'sealed', 'pulls', 'quiz'];
const EMPTY_DATA = { watchlist: [], prices: [], alerts: [] };
const EMPTY = new Map();

export default function App() {
  const lang = useLang();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  // liens directs (raccourcis de l'appli, notifications) : ?tab=quiz&game=daily
  const startParams = useMemo(() => new URLSearchParams(window.location.search), []);
  const [tab, setTab] = useState(() => (TABS.includes(startParams.get('tab')) ? startParams.get('tab') : 'watchlist'));
  const [profileId, setProfileId] = useState(null);
  const [openSet, setOpenSet] = useState(null);
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [cardId, setCardId] = useState(null);
  const [pullSet, setPullSet] = useState(null);
  const [autoOpen, setAutoOpen] = useState(false);

  const [mode, setMode] = useState(null); // 'api' | 'static'
  const [needCode, setNeedCode] = useState(false); // = connexion requise
  const [user, setUser] = useState(null);
  const [version, setVersion] = useState(0);
  const [setup, setSetup] = useState(null); // null | 'first' | 'edit'
  const trainer = useTrainer();

  useEffect(() => { detectMode().then(setMode); }, []);

  useEffect(() => {
    if (!mode) return;
    (mode === 'api' ? authApi.me() : Promise.resolve(null)).then((u) => {
    setUser(u);
    if (mode === 'api') setTrainer(u?.trainer ?? null);
    if (u && !u.trainer && !skippedSetup(u.id)) setSetup('first');
    if (mode === 'api' && !u) { setNeedCode(true); setData(EMPTY_DATA); return; }
    loadData(mode)
      .then((d) => { setData(d); setNeedCode(false); setError(null); })
      .catch((e) => {
        if (e instanceof ApiError && e.status === 401) { setNeedCode(true); setData(EMPTY_DATA); }
        else setError(e.message);
      });
    });
  }, [mode, version]);

  const backend = useMemo(() => ({
    mode: mode || 'static',
    canWrite: mode === 'api' && !needCode && Boolean(user),
    loggedIn: Boolean(user),
    reload: () => setVersion((v) => v + 1),
  }), [mode, needCode, user]);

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
  // visite guidée à la première visite (après le questionnaire de dresseur s'il s'affiche)
  useEffect(() => {
    if (!data || setup || profileId || cardId || tourDone()) return undefined; // data : connexion vérifiée
    const id = setTimeout(() => startTour({ loggedIn: Boolean(user) }), 900);
    return () => clearTimeout(id);
  }, [data, setup, profileId, cardId, user]);

  // sur téléphone, l'onglet actif reste visible dans la barre qu'on fait glisser
  useEffect(() => {
    const nav = document.querySelector('.tabs');
    const on = nav?.querySelector('button.on');
    if (nav && on && nav.scrollWidth > nav.clientWidth) nav.scrollTo({ left: on.offsetLeft - (nav.clientWidth - on.offsetWidth) / 2, behavior: 'smooth' });
  }, [tab]);
  const goTab = (t) => { setTab(t); setOpenSet(null); setPullSet(null); setInput(''); setQuery(''); };
  const showPulls = (id, open = false) => { setTab('pulls'); setPullSet(id); setAutoOpen(open); setInput(''); setQuery(''); window.scrollTo(0, 0); };
  const showSet = (id) => { setTab('collections'); setOpenSet(id); setInput(''); setQuery(''); window.scrollTo(0, 0); };

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <button type="button" className="brand" onClick={() => goTab('watchlist')}>
            <span className="dex-lens" aria-hidden="true" />
            <span className="dex-leds" aria-hidden="true"><i /><i /><i /></span>
            <span className="brand-name">Dresseur Capital</span>
          </button>
          <form className="search" role="search" onSubmit={(e) => { e.preventDefault(); setQuery(input.trim()); }}>
            <input type="search" value={input} onChange={(e) => setInput(e.target.value)}
                   placeholder={t("Chercher une carte ou une collection (Charizard, me6, 30th…)")} aria-label={t("Rechercher")} />
          </form>
          {mode === 'api' && (user ? (
            <div className="account">
              <button type="button" className="account-profile" onClick={() => setProfileId(user.id)} title={t('Mon profil de dresseur')}>
                {trainer?.pokemon
                  ? <img src={artwork(trainer.pokemon)} alt="" className="avatar partner" referrerPolicy="no-referrer" />
                  : user.avatar && <img src={user.avatar} alt="" className="avatar" />}
                <span className="account-name">{user.name}</span>
              </button>
              <button type="button" className="link small" onClick={() => authApi.logout().finally(() => setVersion((v) => v + 1))}>{t('Se déconnecter')}</button>
            </div>
          ) : (
            <a className="btn btn-discord" href={LOGIN_URL}>{t('Se connecter')}</a>
          ))}
          <ThemeToggle />
          <div className="help-group">
            <TrailerButton />
            <button type="button" className="help-btn" data-tour="help" onClick={() => startTour({ loggedIn: Boolean(user) })}
                    title={t('Visite guidée')} aria-label={t('Visite guidée')}>?</button>
          </div>
          <div className="langs" role="group" aria-label={t('Langue')}>
            {Object.entries(LANGS).map(([k, l]) => (
              <button key={k} type="button" className={lang === k ? 'on' : ''} aria-pressed={lang === k} title={l.name}
                      onClick={() => setLang(k)}>{l.label}</button>
            ))}
          </div>
        </div>
      </header>
      <nav className="tabs" aria-label={t("Sections")}>
        <button type="button" data-tour="tab-watchlist" className={!query && tab === 'watchlist' ? 'on' : ''} onClick={() => goTab('watchlist')}>
          {t('Ma watchlist')}
        </button>
        <button type="button" data-tour="tab-binder" className={!query && tab === 'binder' ? 'on' : ''} onClick={() => goTab('binder')}>
          {t('Mon classeur')}
        </button>
        <button type="button" data-tour="tab-focus" className={!query && tab === 'focus' ? 'on' : ''} onClick={() => goTab('focus')}>
          {t('Focus Pokémon')}
        </button>
        <button type="button" data-tour="tab-collections" className={!query && tab === 'collections' ? 'on' : ''} onClick={() => goTab('collections')}>
          {t('Collections')}
        </button>
        <button type="button" data-tour="tab-calendar" className={!query && tab === 'calendar' ? 'on' : ''} onClick={() => goTab('calendar')}>
          {t('Sorties')}
        </button>
        <button type="button" data-tour="tab-trades" className={!query && tab === 'trades' ? 'on' : ''} onClick={() => goTab('trades')}>
          {t('Échanges')}
        </button>
        <button type="button" data-tour="tab-invest" className={!query && tab === 'invest' ? 'on' : ''} onClick={() => goTab('invest')}>
          {t('Investir')}
        </button>
        <button type="button" data-tour="tab-sealed" className={!query && tab === 'sealed' ? 'on' : ''} onClick={() => goTab('sealed')}>
          {t('Scellé')}
        </button>
        <button type="button" data-tour="tab-pulls" className={!query && tab === 'pulls' ? 'on' : ''} onClick={() => goTab('pulls')}>
          {t('Taux de drop')}
        </button>
        <button type="button" data-tour="tab-quiz" className={!query && tab === 'quiz' ? 'on' : ''} onClick={() => goTab('quiz')}>
          {t('Quiz')}
        </button>
        {query && <span className="tab-search">{t('Résultats pour « {q} »', { q: query })} <button type="button" className="link" onClick={() => setInput('')}>{t('effacer')}</button></span>}
      </nav>

      <main className="page">
        {query && (
          <SearchView query={query} trackedIds={tracked} onOpen={setCardId} onOpenSet={showSet} />
        )}
        {!query && tab === 'watchlist' && data && !user && <TrailerCard />}
        {!query && tab === 'watchlist' && <Lore />}
        {!query && tab === 'watchlist' && (
          error ? <p className="error state">{t('Impossible de charger la watchlist : {e}', { e: error })}</p>
            : needCode ? <LoginGate />
              : !computed ? <Loading>{t("Le Pokédex récupère les prix…")}</Loading>
                : <WatchlistView {...computed} onOpen={setCardId} />
        )}
        {!query && tab === 'binder' && mode && <BinderView backend={backend} onOpenSet={showSet} onOpen={setCardId} />}
        {!query && tab === 'collections' && (
          openSet
            ? <SetView setId={openSet} trackedIds={tracked} onBack={() => setOpenSet(null)} onOpen={setCardId} onShowPulls={showPulls} backend={backend} />
            : <CollectionsView onOpenSet={showSet} />
        )}
        {!query && tab === 'focus' && mode && <FocusView backend={backend} onOpen={setCardId} />}
        {!query && tab === 'calendar' && mode && <CalendarView backend={backend} onOpenSet={showSet} />}
        {!query && tab === 'invest' && mode && <InvestView trackedIds={tracked} onOpen={setCardId} backend={backend} />}
        {!query && tab === 'sealed' && mode && <SealedView mode={mode} backend={backend} />}
        {!query && tab === 'quiz' && mode && <QuizView mode={mode} backend={backend} onOpen={setCardId} onProfile={setProfileId}
                                                       initialGame={startParams.get('tab') === 'quiz' ? startParams.get('game') : null} />}
        {!query && tab === 'trades' && mode && <TradesView backend={backend} onOpen={setCardId} onProfile={setProfileId} />}
        {!query && tab === 'pulls' && mode && (
          <PullRatesView mode={mode} openSet={pullSet} autoOpen={autoOpen} onOpenSet={showPulls} onBack={() => setPullSet(null)} onOpen={setCardId} />
        )}

        <footer className="muted small">
          {t('Données')} <a href="https://tcgdex.dev">TCGdex</a>{t('footer.prices')}
          <br />{t('footer.fan')}
        </footer>
      </main>

      {profileId && user && (
        <TrainerProfile id={profileId} onClose={() => setProfileId(null)} onEdit={() => { setProfileId(null); setSetup('edit'); }}
                        onLogout={() => { setProfileId(null); authApi.logout().finally(() => setVersion((v) => v + 1)); }} />
      )}
      {setup && user && (
        <TrainerSetup user={user} initial={setup === 'edit' ? trainer : null}
                      onDone={() => setSetup(null)} onLater={() => { skipSetup(user.id); setSetup(null); }} />
      )}
      <RegionScene />
      <Partner />
      <Celebrate />
      {cardId && (
        <CardModal cardId={cardId} entry={data?.watchlist?.find((w) => w.id === cardId)} series={computed?.series ?? EMPTY}
                   backend={backend} onClose={closeModal} />
      )}
    </>
  );
}

/** Écran de connexion : chaque compte Discord a sa propre watchlist. */
function LoginGate() {
  return (
    <div className="gate card-box">
      <h2>{t("Bienvenue, Dresseur !")}</h2>
      <p className="muted">{t('Connecte-toi avec Discord : chacun a sa propre watchlist, privée. Dresseur Capital ne reçoit que ton pseudo et ton avatar.')}</p>
      <a className="btn btn-discord" href={LOGIN_URL}>{t('Se connecter avec Discord')}</a>
      <p className="muted small">{t('Les onglets Collections, Investir et Taux de drop restent accessibles sans compte.')}</p>
    </div>
  );
}

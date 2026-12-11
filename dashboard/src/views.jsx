import { useEffect, useMemo, useState } from 'react';
import { getSet, listJaSets, listSets, matchSets, newJaSets, searchCards } from './tcgdex.js';
import { cardImages, setLogos } from '../shared/images.js';
import { CardTile, ErrorMsg, Img, Loading, SetTile, eur } from './components.jsx';
import { fmtDate, fmtInt, t, useLang } from './i18n.js';
import { binderApi } from './api.js';
import { copyValue } from '../shared/variants.js';
import { findSet } from '../shared/pullrates.js';
import CollectionValue from './CollectionValue.jsx';
import { MySealed } from './SealedView.jsx';
import { celebrate } from './fx.js';
import { regionOf, useRegion } from './region.js';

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

// catalogue affiché dans « Collections » : international ou japonais (gardé entre deux visites)
const CATALOG_KEY = 'pi-catalog';
const readCatalog = () => { try { return localStorage.getItem(CATALOG_KEY) === 'ja' ? 'ja' : 'intl'; } catch { return 'intl'; } };

/** Extensions japonaises avec, entre parenthèses, le nom de l'extension internationale qui reprend leurs cartes. */
function jaSets(intl) {
  const names = new Map((intl || []).map((s) => [s.id, s.name]));
  return listJaSets().map((s) => (s.pair && names.get(s.pair) ? { ...s, name: `${s.name} (${names.get(s.pair)})` } : s));
}

/** Toutes les extensions connues (internationales puis japonaises), pour retrouver un nom ou un logo. */
const withJa = (sets) => [...(sets || []), ...jaSets(sets)];

export function CollectionsView({ onOpenSet }) {
  const { sets: intl, error } = useSets();
  const [catalog, setCatalog] = useState(readCatalog);
  const [filter, setFilter] = useState('');
  const pick = (c) => { setCatalog(c); try { localStorage.setItem(CATALOG_KEY, c); } catch { /* navigation privée */ } };
  const [fresh, setFresh] = useState([]);
  useEffect(() => { if (catalog === 'ja') newJaSets().then(setFresh).catch(() => {}); }, [catalog]);
  const sets = useMemo(() => (catalog === 'ja' ? [...fresh, ...jaSets(intl)] : intl), [catalog, intl, fresh]);
  const shown = useMemo(() => (sets ? matchSets(sets, filter) : []), [sets, filter]);

  if (error) return <ErrorMsg error={error} />;
  if (!sets) return <Loading>{t("Ouverture du classeur…")}</Loading>;
  return (
    <>
      <div className="toolbar">
        <div className="segmented" role="group" aria-label={t('Catalogue')}>
          {[['intl', t('Cartes françaises / anglaises')], ['ja', t('Cartes japonaises')]].map(([k, l]) => (
            <button key={k} type="button" className={catalog === k ? 'on' : ''} aria-pressed={catalog === k} onClick={() => pick(k)}>{l}</button>
          ))}
        </div>
        <input type="search" className="input" placeholder={catalog === 'ja' ? t('Filtrer : SV2a, M4, 151…') : t("Filtrer : me6, 30th, Evolving Skies…")} value={filter}
               onChange={(e) => setFilter(e.target.value)} aria-label={t("Filtrer les collections")} />
        <span className="muted small">{t('{n} collection(s), de la plus récente à la plus ancienne', { n: shown.length })}</span>
      </div>
      {catalog === 'ja' && <p className="muted small">{t('Catalogue japonais : chaque carte a son propre prix Cardmarket (souvent différent de la version française). Le nom entre parenthèses renvoie à l’extension française qui reprend les mêmes cartes.')}</p>}
      {shown.length === 0
        ? <p className="muted state">{t('Aucune collection ne correspond à « {q} ».', { q: filter })}</p>
        : <div className="tiles sets">{shown.map((s) => <SetTile key={s.id} set={s} onClick={() => onOpenSet(s.id)} />)}</div>}
    </>
  );
}

export function SetView({ setId, trackedIds, onBack, onOpen, onShowPulls, backend }) {
  useRegion(regionOf(listJaSets().find((s) => s.id === setId)?.pair ?? setId));
  const lang = useLang();
  const [state, setState] = useState({ set: null, error: null });
  const [filter, setFilter] = useState('');
  useEffect(() => {
    setState({ set: null, error: null });
    getSet(setId).then((set) => setState(set ? { set, error: null } : { set: null, error: t("cette collection est introuvable, même avec un Pokédex") }))
      .catch((error) => setState({ set: null, error }));
  }, [setId, lang]);

  const binder = useBinderSet(setId, backend?.loggedIn, state.set?.cards?.length, state.set?.cards, state.set?.name);
  const [picking, setPicking] = useState(false);
  const [show, setShow] = useState('all'); // all | owned | missing
  const { set, error } = state;
  const cards = useMemo(() => {
    const list = set?.cards || [];
    const q = filter.toLowerCase().trim();
    return q ? list.filter((c) => c.name.toLowerCase().includes(q) || (c.nameJa ?? '').includes(q) || c.localId === q) : list;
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
              {set.lang === 'ja' && <p className="muted small">{t('🇯🇵 Version japonaise. Les prix des cartes sont relevés chaque nuit dès que l’extension est dans un classeur.')}</p>}
              {findSet(set.id) && onShowPulls && (
                <span className="actions">
                  <button type="button" className="btn btn-primary small-btn" onClick={() => onShowPulls(set.id, true)}>{t('🎁 Ouvrir un booster virtuel')}</button>
                  <button type="button" className="btn small-btn" onClick={() => onShowPulls(set.id)}>{t('Voir les taux de drop')}</button>
                </span>
              )}
            </div>
          </header>
          {binder.data && <BinderProgress set={set} binder={binder} picking={picking} onPick={setPicking} onOpen={onOpen} />}
          <div className="toolbar">
            <input type="search" className="input" placeholder={t("Nom ou numéro dans la collection")} value={filter}
                   onChange={(e) => setFilter(e.target.value)} aria-label={t("Filtrer les cartes")} />
            {binder.data && (
              <div className="segmented" role="group" aria-label={t('Afficher')}>
                {[['all', t('Toutes')], ['owned', t('Possédées')], ['missing', t('Manquantes')]].map(([k, l]) => (
                  <button key={k} type="button" className={show === k ? 'on' : ''} aria-pressed={show === k} onClick={() => setShow(k)}>{l}</button>
                ))}
              </div>
            )}
            {picking && <span className="muted small">{t('Clique sur les cartes que tu possèdes pour les cocher.')}</span>}
          </div>
          <div className="tiles">
            {cards.filter((c) => show === 'all' || !binder.data || (show === 'owned') === binder.data.owned.has(c.id)).map((c) => (
              <CardTile key={c.id} image={cardImages(c.id, c.image ?? null)} name={c.name} sub={c.nameLocal && c.nameJa ? `${t('n° {n}', { n: c.localId })} · ${c.nameJa}` : t('n° {n}', { n: c.localId })}
                        tracked={trackedIds.has(c.id)} owned={binder.data?.owned.has(c.id)} picking={picking}
                        missing={Boolean(binder.data) && !binder.data.owned.has(c.id)}
                        edition={binder.data?.owned.has(c.id) ? binder.data.copies?.[c.id] : null}
                        onClick={() => (picking ? binder.toggle(c.id) : onOpen(c.id))} />
            ))}
          </div>
        </>
      )}
    </>
  );
}

/* ---------- Classeur ---------- */

/** Cartes possédées d'une extension (connecté seulement), avec cochage optimiste. */
function useBinderSet(setId, enabled, total, cards, name) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (!enabled) { setData(null); return; }
    let alive = true;
    binderApi.set(setId)
      .then((r) => alive && setData({ owned: new Set(r.owned), prices: r.prices, copies: r.copies || {} }))
      .catch((e) => alive && setError(e));
    return () => { alive = false; };
  }, [setId, enabled]);
  const toggle = async (cardId) => {
    const has = data.owned.has(cardId);
    const flip = (on) => setData((d) => { const owned = new Set(d.owned); if (on) owned.add(cardId); else owned.delete(cardId); return { ...d, owned }; });
    flip(!has);
    setError(null);
    try {
      const r = await binderApi.toggle([cardId], !has, total);
      if (r?.prices && Object.keys(r.prices).length) setData((d) => ({ ...d, prices: { ...d.prices, ...r.prices } }));
      if (!has) cheer(new Set([...data.owned, cardId]));
    } catch (e) { flip(has); setError(e); }
  };
  // extension complète : on fait la fête
  const cheer = (owned) => { if (cards?.length && cards.every((c) => owned.has(c.id))) celebrate({ name }); };
  const setAll = async (ids, on) => {
    const before = data.owned;
    setData((d) => { const owned = new Set(d.owned); ids.forEach((id) => (on ? owned.add(id) : owned.delete(id))); return { ...d, owned }; });
    try {
      const r = await binderApi.toggle(ids, on, total);
      if (r?.prices && Object.keys(r.prices).length) setData((d) => ({ ...d, prices: { ...d.prices, ...r.prices } }));
      if (on) cheer(new Set([...before, ...ids]));
    } catch (e) { setData((d) => ({ ...d, owned: before })); setError(e); }
  };
  return { data, error, toggle, setAll };
}

function BinderProgress({ set, binder, picking, onPick, onOpen }) {
  const [showMissing, setShowMissing] = useState(false);
  const all = set.cards || [];
  const { owned, copies } = binder.data;
  // prix retenu : ta cote, sinon le prix de ta version, sinon le prix du marché
  const prices = { ...binder.data.prices };
  for (const [id, c] of Object.entries(copies)) { const v = copyValue(c, prices[id]); if (v != null) prices[id] = v; }
  const have = all.filter((c) => owned.has(c.id));
  const missing = all.filter((c) => !owned.has(c.id));
  const pct = all.length ? Math.round((have.length / all.length) * 100) : 0;
  const value = have.reduce((s, c) => s + (prices[c.id] || 0), 0);
  const missingPriced = missing.filter((c) => prices[c.id]).sort((a, b) => prices[a.id] - prices[b.id]);
  const missingValue = missingPriced.reduce((s, c) => s + prices[c.id], 0);
  const unpriced = missing.length - missingPriced.length;

  return (
    <section className="binder card-box">
      <div className="binder-head">
        <div>
          <h3>{t('Mon classeur')}</h3>
          <p className="binder-count"><strong>{fmtInt(have.length)}</strong> / {fmtInt(all.length)} {t('cartes')} · {pct} %</p>
        </div>
        <div className="actions">
          <button type="button" className={`btn${picking ? ' btn-primary' : ''}`} onClick={() => onPick(!picking)}>
            {picking ? t('Terminé') : t('Cocher mes cartes')}
          </button>
          {picking && missing.length > 0 && <button type="button" className="btn" onClick={() => binder.setAll(missing.map((c) => c.id), true)}>{t('Tout cocher')}</button>}
          {picking && have.length > 0 && <button type="button" className="btn" onClick={() => binder.setAll(have.map((c) => c.id), false)}>{t('Tout décocher')}</button>}
        </div>
      </div>
      <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={t('Complétion de l’extension')}>
        <span style={{ width: `${pct}%` }} />
      </div>
      {pct === 100 && <p className="dialog">{t('Extension complète ! Bravo, Dresseur !')}</p>}
      <div className="stats">
        <div className="stat"><span className="stat-label">{t('Valeur de tes cartes')}</span><span className="stat-value">{eur(value)}</span></div>
        <div className="stat"><span className="stat-label">{t('Pour la compléter')}</span><span className="stat-value">{missing.length ? `≈ ${eur(missingValue)}` : '—'}</span></div>
        <div className="stat"><span className="stat-label">{t('Il te manque')}</span><span className="stat-value">{t('{n} carte(s)', { n: fmtInt(missing.length) })}</span></div>
      </div>
      {binder.error && <p className="error small">{t('Échec : {e}', { e: binder.error.message })}</p>}
      {missing.length > 0 && (
        <>
          <button type="button" className="link" onClick={() => setShowMissing(!showMissing)}>
            {showMissing ? t('Masquer les cartes manquantes') : t('Voir ce qu’il me manque, de la moins chère à la plus chère')}
          </button>
          {showMissing && (
            <>
              <ol className="missing">
                {missingPriced.map((c) => (
                  <li key={c.id}>
                    <button type="button" className="link" onClick={() => onOpen(c.id)}>{c.name}</button>
                    <span className="muted small"> n° {c.localId}</span>
                    <span className="missing-price">{eur(prices[c.id])}</span>
                  </li>
                ))}
              </ol>
              {unpriced > 0 && <p className="muted small">{t('+ {n} carte(s) sans prix connu (en général moins de 10 €).', { n: fmtInt(unpriced) })}</p>}
            </>
          )}
        </>
      )}
      {(value > 0 || missingValue > 0) && <p className="muted small">{t('Prix Cardmarket du jour quand on les connaît : toutes les cartes à 10 € et plus, et toutes celles des extensions de la page « Taux de drop ».')}</p>}
    </section>
  );
}

/** Onglet « Mon classeur » : toutes les extensions commencées. */
export function BinderView({ backend, onOpenSet, onOpen }) {
  const { sets } = useSets();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (!backend.loggedIn) return;
    binderApi.summary().then(setData).catch(setError);
  }, [backend.loggedIn]);

  if (backend.mode !== 'api' || !backend.loggedIn) {
    return (
      <div className="gate card-box">
        <h2>{t('Ton classeur de dresseur')}</h2>
        <p className="muted">{t('Coche les cartes que tu possèdes dans chaque extension : complétion, valeur de ta collection et cartes qui te manquent. Il faut être connecté pour garder ton classeur.')}</p>
        {backend.mode === 'api' && <a className="btn btn-discord" href="/api/auth/login">{t('Se connecter avec Discord')}</a>}
      </div>
    );
  }
  if (error) return <ErrorMsg error={error} />;
  if (!data || !sets) return <Loading>{t('On feuillette le classeur…')}</Loading>;

  const byId = new Map(withJa(sets).map((s) => [s.id, s]));
  const started = data.sets
    .map((s) => ({ ...s, info: byId.get(s.set), total: byId.get(s.set)?.cardCount?.total || 0 }))
    .filter((s) => s.info)
    .sort((a, b) => b.owned / (b.total || 1) - a.owned / (a.total || 1));
  const complete = started.filter((s) => s.total && s.owned >= s.total).length;

  return (
    <div className="binder-view">
      <div className="stats">
        <div className="stat"><span className="stat-label">{t('Cartes dans ton classeur')}</span><span className="stat-value">{fmtInt(data.cards)}</span></div>
        <div className="stat"><span className="stat-label">{t('Valeur de ta collection')}</span><span className="stat-value">{eur(data.value)}</span></div>
        <div className="stat"><span className="stat-label">{t('Extensions commencées')}</span><span className="stat-value">{fmtInt(started.length)}</span></div>
        <div className="stat"><span className="stat-label">{t('Extensions complètes')}</span><span className="stat-value">{fmtInt(complete)}</span></div>
      </div>
      {data.cards > 0 && <CollectionValue onOpen={onOpen} />}
      <MySealed />
      {data.cards > data.priced && <p className="muted small">{t('Valeur calculée sur {n} carte(s) au prix connu ; les autres valent en général moins de 10 €.', { n: fmtInt(data.priced) })}</p>}
      {started.length === 0 ? (
        <p className="dialog">{t('Ton classeur est vide ! Ouvre une extension dans « Collections » et clique sur « Cocher mes cartes ».')}</p>
      ) : (
        <div className="tiles sets">
          {started.map((s) => {
            const pct = s.total ? Math.min(100, Math.round((s.owned / s.total) * 100)) : 0;
            return (
              <button key={s.set} type="button" className="set-tile binder-tile" onClick={() => onOpenSet(s.set)}>
                <Img src={setLogos(s.info)} alt="" className="set-logo" />
                <span className="tile-name">{s.info.name}</span>
                <span className="progress small"><span style={{ width: `${pct}%` }} /></span>
                <span className="tile-sub">{t('{a} / {b} cartes · {p} %', { a: fmtInt(s.owned), b: fmtInt(s.total), p: pct })}</span>
                {s.value > 0 && <span className="tile-sub">{eur(s.value)}</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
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
  const setName = useMemo(() => new Map(withJa(sets).map((s) => [s.id, s.lang === 'ja' ? `🇯🇵 ${s.name}` : s.name])), [sets]);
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

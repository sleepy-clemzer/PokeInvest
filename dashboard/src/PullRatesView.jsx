import { useEffect, useMemo, useState } from 'react';
import { api } from './api.js';
import { listSets } from './tcgdex.js';
import { DATA, PACKS, analyzeSet, atLeastOne, chaseCards, findSet, simulate, summary } from '../shared/pullrates.js';
import { cardImages, setLogos } from '../shared/images.js';
import { ErrorMsg, Img, Loading, eur } from './components.jsx';
import BoosterOpening from './BoosterOpening.jsx';
import { regionOf, useRegion } from './region.js';
import { fmtDate, fmtInt, getLang, rarityName, t, useLang } from './i18n.js';

// Palette catégorielle validée (ordre fixe) pour la répartition de la valeur d'un booster.
const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const pct = (p, digits = 2) => `${(p * 100).toLocaleString(getLang(), { maximumFractionDigits: digits })}${getLang() === 'en' ? '%' : ' %'}`;
const oneIn = (n) => t('1 sur {n}', { n: fmtInt(n) });

function useSetNames() {
  const lang = useLang();
  const [map, setMap] = useState(new Map());
  useEffect(() => { listSets().then((s) => setMap(new Map(s.map((x) => [x.id, x])))).catch(() => {}); }, [lang]);
  return map;
}

/* ---------- Liste des extensions ---------- */

function PullRatesList({ mode, onOpenSet }) {
  const names = useSetNames();
  const [rows, setRows] = useState(null);
  useEffect(() => {
    const fallback = () => setRows(DATA.sets.map((s) => summary(s)));
    if (mode !== 'api') return fallback();
    api('/pullrates').then((r) => setRows(r.sets)).catch(fallback);
  }, [mode]);
  if (!rows) return <Loading />;
  return (
    <>
      <p className="disclaimer">{t('pull.disclaimer')}</p>
      <div className="tiles sets">
        {[...rows].reverse().map((s) => {
          const info = names.get(s.set) || { id: s.set, name: findSet(s.set)?.name || s.set };
          return (
            <button key={s.set} type="button" className="set-tile" onClick={() => onOpenSet(s.set)}>
              <Img src={setLogos(info)} alt="" className="set-logo" />
              <span className="tile-name">{info.name}</span>
              <span className="tile-sub">{t('SIR : {x}', { x: s.sirOneIn ? oneIn(s.sirOneIn) : '–' })}</span>
              <span className="tile-sub">{s.evPerPack != null ? t('Valeur moyenne : {v} / booster', { v: eur(s.evPerPack) }) : t('Prix en cours de collecte')}</span>
            </button>
          );
        })}
      </div>
      <p className="muted small">{t('pull.sourceAll', { d: fmtDate(DATA.updated) })}</p>
    </>
  );
}

/* ---------- Page d'une extension ---------- */

function PullRatesSet({ setId, mode, onBack, onOpen, autoOpen }) {
  useRegion(regionOf(setId));
  const [opening, setOpening] = useState(Boolean(autoOpen));
  const names = useSetNames();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [packPrice, setPackPrice] = useState(DATA.defaultPackPrice);
  const [packs, setPacks] = useState(PACKS.display);

  useEffect(() => {
    setData(null); setError(null);
    const entry = findSet(setId);
    if (!entry) { setError(t('pas de taux connus pour cette extension')); return; }
    if (mode !== 'api') { setData({ ...entry, cards: [] }); return; }
    api(`/pullrates/${encodeURIComponent(setId)}`).then(setData).catch(() => setData({ ...entry, cards: [] }));
  }, [setId, mode]);

  const a = useMemo(() => (data ? analyzeSet(data, data.cards) : null), [data]);
  const chase = useMemo(() => (a ? chaseCards(a, packPrice) : []), [a, packPrice]);
  const cost = packs * packPrice;
  const sim = useMemo(() => (a && a.evPerPack != null ? simulate(a, packs, cost) : null), [a, packs, cost]);

  if (error) return <><button type="button" className="link back" onClick={onBack}>{t('← Toutes les extensions')}</button><ErrorMsg error={error} /></>;
  if (!a) return <Loading />;
  const info = names.get(setId) || { id: setId, name: a.name || setId };
  const maxP = Math.max(...a.rows.map((r) => r.p || 0));
  const evRows = a.rows.filter((r) => r.ev);

  return (
    <div className="invest">
      <button type="button" className="link back" onClick={onBack}>{t('← Toutes les extensions')}</button>
      <header className="set-header">
        <Img src={setLogos(info)} alt="" className="set-header-logo" />
        <div>
          <h2>{info.name}</h2>
          <p className="muted small">
            {t('pull.source', { n: fmtInt(a.packs) })} <a href={a.source.url} target="_blank" rel="noreferrer">{a.source.name}</a>
          </p>
          <button type="button" className="btn btn-primary small-btn" onClick={() => setOpening(true)}>{t('🎁 Ouvrir un booster virtuel')}</button>
        </div>
      </header>
      {opening && (
        <BoosterOpening analysis={a} cards={data.cards ?? []} set={info} packPrice={packPrice}
                        onClose={() => setOpening(false)} onOpen={onOpen} />
      )}
      <p className="disclaimer">{t('pull.disclaimer')}</p>

      <section className="card-box">
        <h2>{t('Taux par rareté')}</h2>
        <div className="scroll">
          <table className="rates">
            <thead>
              <tr>
                <th>{t('Rareté')}</th><th>{t('Chance par booster')}</th><th className="num">{t('Cartes')}</th>
                <th className="num">{t('Une carte précise')}</th><th className="num">{t('Prix moyen')}</th><th className="num">{t('Valeur / booster')}</th>
              </tr>
            </thead>
            <tbody>
              {a.rows.map((r) => (
                <tr key={r.rarity}>
                  <td>{rarityName(r.rarity)}{r.variant && <span className="muted small"> · {t('variante reverse')}</span>}</td>
                  <td>
                    {r.p == null ? <span className="muted">{t('inconnu')}</span> : (
                      <span className="rate-cell">
                        <span className="bar"><span style={{ width: `${(r.p / maxP) * 100}%` }} /></span>
                        <span className="nowrap"><strong>{oneIn(r.oneIn)}</strong> <span className="muted small">{pct(r.p)} ± {r.ci.toLocaleString(getLang())}</span></span>
                      </span>
                    )}
                  </td>
                  <td className="num">{r.variant ? '–' : r.count || '–'}</td>
                  <td className="num">{r.specific ? oneIn(Math.round(1 / r.specific)) : '–'}</td>
                  <td className="num">{r.avgPrice != null ? eur(r.avgPrice) : '–'}</td>
                  <td className="num">{r.ev != null ? eur(r.ev) : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted small">{t('pull.specificNote')}</p>
      </section>

      <section className="card-box">
        <h2>{t('Ouvrir des boosters, ça vaut le coup ?')}</h2>
        <div className="invest-form">
          <div className="field">
            <span>{t('Quantité')}</span>
            <div className="segmented" role="radiogroup" aria-label={t('Quantité')}>
              {Object.entries(PACKS).map(([k, n]) => (
                <button key={k} type="button" role="radio" aria-checked={packs === n} className={packs === n ? 'on' : ''} onClick={() => setPacks(n)}>
                  {t(`pack.${k}`, { n })}
                </button>
              ))}
            </div>
          </div>
          <label className="field">
            <span>{t('Prix d\'un booster')}</span>
            <span className="money-input">
              <input type="number" inputMode="decimal" min="0.5" step="0.1" value={packPrice} onChange={(e) => setPackPrice(Math.max(0.1, Number(e.target.value) || 0))} />
              <span>€</span>
            </span>
          </label>
        </div>

        {a.evPerPack == null ? <p className="muted">{t('Prix en cours de collecte : la valeur moyenne apparaîtra après le prochain scan du marché.')}</p> : (
          <>
            <div className="plan-kpis">
              <div><span className="stat-label">{t('Tu dépenses')}</span><span className="stat-value">{eur(cost)}</span></div>
              <div><span className="stat-label">{t('Valeur moyenne tirée')}</span><span className="stat-value">{eur(a.evPerPack * packs)}</span></div>
              <div><span className="stat-label">{t('Fourchette (8 cas sur 10)')}</span><span className="stat-value small-value">{eur(sim.p10)} – {eur(sim.p90)}</span></div>
              <div><span className="stat-label">{t('Chance de rentrer dans tes frais')}</span><span className="stat-value">{pct(sim.pWin, 0)}</span></div>
            </div>
            <div className="alloc" role="img" aria-label={t('Valeur moyenne d\'un booster par rareté')}>
              {evRows.map((r, i) => <span key={r.rarity} style={{ width: `${(r.ev / a.evPerPack) * 100}%`, background: SERIES[i % SERIES.length] }} title={`${rarityName(r.rarity)} : ${eur(r.ev)}`} />)}
            </div>
            <ul className="alloc-legend">
              {evRows.map((r, i) => <li key={r.rarity}><span className="swatch" style={{ background: SERIES[i % SERIES.length] }} />{rarityName(r.rarity)} · {eur(r.ev)} / {t('booster')}</li>)}
            </ul>
            <p className="muted small">{t('pull.evNote', { v: eur(a.evPerPack) })}</p>
            <h3>{t('Chance de tirer au moins une carte de chaque rareté en {n} boosters', { n: packs })}</h3>
            <div className="sims">
              {a.rows.filter((r) => r.p != null && !r.variant).map((r) => {
                const pr = atLeastOne(r.p, packs);
                return (
                  <div key={r.rarity} className="sim-row">
                    <span className="sim-label">{rarityName(r.rarity)}</span>
                    <span className="sim-bar"><span className="gain" style={{ width: `${pr * 100}%`, background: 'var(--accent)' }} /></span>
                    <span className="num">{pct(pr, 0)}</span>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {chase.length > 0 && (
        <section className="card-box">
          <h2>{t('Les cartes les plus recherchées')}</h2>
          <p className="muted small">{t('pull.chaseNote', { p: eur(packPrice) })}</p>
          <div className="chase">
            {chase.map((c) => {
              const buy = c.openCost > c.card.trend;
              return (
                <button key={c.card.id} type="button" className="chase-row" onClick={() => onOpen(c.card.id)}>
                  <Img src={cardImages(c.card.id, c.card.image ?? null, 'low', getLang())} alt="" className="chase-img" />
                  <span className="chase-main">
                    <strong>{c.card.name}</strong>
                    <span className="muted small">{rarityName(c.rarity)} · {t('n° {n}', { n: c.card.localId })}</span>
                    <span className="small">{t('{x} · 50 % de chances en {a} boosters, 90 % en {b}', { x: oneIn(c.oneIn), a: fmtInt(c.packs50), b: fmtInt(c.packs90) })}</span>
                  </span>
                  <span className="chase-price">
                    <strong>{eur(c.card.trend)}</strong>
                    <span className="small">{t('en boosters : ~{v}', { v: eur(c.openCost) })}</span>
                    <span className={`verdict ${buy ? 'buy' : 'open'}`}>{buy ? t('Mieux vaut l\'acheter à l\'unité') : t('Ouvrir peut valoir le coup')}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

export default function PullRatesView({ mode, openSet, onOpenSet, onBack, onOpen, autoOpen }) {
  return openSet
    ? <PullRatesSet key={openSet} setId={openSet} mode={mode} onBack={onBack} onOpen={onOpen} autoOpen={autoOpen} />
    : <PullRatesList mode={mode} onOpenSet={onOpenSet} />;
}

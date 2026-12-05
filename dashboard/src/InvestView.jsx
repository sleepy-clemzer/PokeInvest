import { useEffect, useMemo, useState } from 'react';
import { loadMarket } from './loader.js';
import { watchApi } from './api.js';
import { cardImages } from '../shared/images.js';
import {
  CONDITIONS, HORIZONS, PROFILES, SELL_FEES, STRATEGIES, breakEvenMove, budgetSlots, buildPlan, explain, marketBreadth, marketIndex,
  movers30, parseAmounts, scenarios, scoreLabel, sellerLinks, shipping,
} from '../shared/invest.js';
import { Delta, Img, Loading, eur } from './components.jsx';
import MarketIndexChart from './MarketIndexChart.jsx';
import { fmtDate, fmtInt, getLang, t } from './i18n.js';

const GITHUB_EDIT = 'https://github.com/sleepy-clemzer/PokeInvest/edit/main/data/watchlist.json';
const STORE_KEY = 'pokeinvest.invest';
// Couleurs catégorielles validées, dans l'ordre fixe (slot 1 → 8), pour la barre de répartition.
const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];

const DEFAULT_PREFS = {
  budget: 300, profile: 'equilibre', horizon: 'moyen', strategy: 'dip', condition: 'NM', split: 'auto', count: 2, amounts: '200 + 100',
  query: '', excludeTracked: true, excluded: [],
};

function loadPrefs() {
  try {
    return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(STORE_KEY) || '{}') };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

function useMarket(mode) {
  const [state, setState] = useState({ market: null, history: [], error: null });
  useEffect(() => {
    let alive = true;
    loadMarket(mode)
      .then(({ market, history }) => alive && setState({ market, history, error: null }))
      .catch((error) => alive && setState({ market: null, history: [], error }));
    return () => { alive = false; };
  }, [mode]);
  return state;
}

function Segmented({ value, options, onChange, label, prefix }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {Object.entries(options).map(([k, o]) => (
        <button key={k} type="button" role="radio" aria-checked={value === k} className={value === k ? 'on' : ''}
                onClick={() => onChange(k)}>{t(`${prefix}.${k}`)}</button>
      ))}
    </div>
  );
}

/** Les 5 critères, chacun expliqué en une phrase avec une note en 5 points. */
function Criteria({ result }) {
  return (
    <ul className="criteria">
      {explain(result).map((c) => {
        const dots = Math.max(1, Math.round(c.value * 5));
        return (
          <li key={c.key} className={`crit crit-${c.level}`}>
            <span className="crit-name">{t(c.key === 'trend' && result.strategy === 'dip' ? 'crit.dip' : `crit.${c.key}`)}</span>
            <span className="crit-dots" role="img" aria-label={t('{n} sur 5', { n: dots })}>
              {[1, 2, 3, 4, 5].map((d) => <i key={d} className={d <= dots ? 'on' : ''} />)}
            </span>
            <span className="crit-text">{t(c.text.key, c.text.params)}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Prix sur un mois, en trois étapes : moyenne du mois, de la semaine, prix du jour. */
function PriceMonth({ cm }) {
  const steps = [[t('Il y a un mois'), cm.avg30], [t('Cette semaine'), cm.avg7], [t("Aujourd'hui"), cm.trend]].filter(([, v]) => v);
  if (steps.length < 2) return null;
  const change = (steps[steps.length - 1][1] / steps[0][1] - 1) * 100;
  return (
    <div className="month">
      <p className="month-title">{t('Le prix sur un mois')} <Delta value={change} /></p>
      <ol className="month-steps">
        {steps.map(([l, v], k) => (
          <li key={l} className={k === steps.length - 1 ? 'now' : ''}>
            <span className="month-val">{eur(v)}</span>
            <span className="month-label">{l}</span>
          </li>
        ))}
      </ol>
      <p className="muted small">{t('Moyennes des ventes Cardmarket ; « aujourd\u2019hui » = prix tendance du jour.')}</p>
    </div>
  );
}

function Pick({ p, i, onReplace, onOpen, backend, condition }) {
  const c = p.card;
  const [copied, setCopied] = useState(false);
  const bought = async () => {
    if (backend.canWrite) {
      try {
        await watchApi.add({ id: c.id, nom: `${c.name} (${c.setName})`, achat: p.metrics.price, alerte: 15 });
        setCopied('saved');
        backend.reload();
      } catch (e) {
        setCopied(`error:${e.message}`);
      }
      return;
    }
    window.open(GITHUB_EDIT, '_blank', 'noopener');
    const line = JSON.stringify({ id: c.id, nom: `${c.name} (${c.setName})`, achat: p.metrics.price, alerte: 15 });
    try { await navigator.clipboard.writeText(`${line},`); setCopied('ok'); } catch { setCopied(line); }
  };
  return (
    <article className="pick">
      <button type="button" className="pick-img" onClick={() => onOpen(c.id)} aria-label={t('Fiche de {name}', { name: c.name })}>
        <Img src={cardImages(c.id, c.image ?? null)} alt="" className="tile-img" />
      </button>
      <div className="pick-body">
        <header className="pick-head">
          <span className="swatch" style={{ background: SERIES[i % SERIES.length] }} aria-hidden="true" />
          <div>
            <h3>{c.name}</h3>
            <p className="muted small">{c.setName} · n° {c.localId}{c.rarity ? ` · ${c.rarity}` : ''}</p>
          </div>
          <span className={`score-badge score-${scoreLabel(p.score)}`} title={t("Score d'opportunité sur 100, selon ton profil")}>
            <strong>{p.score}<small>/100</small></strong>
            <span>{t(`score.${scoreLabel(p.score)}`)}</span>
          </span>
        </header>
        <div className="pick-grid">
          <div>
            {p.slot && <p className="muted small">{t('Pour ta part de {v}', { v: eur(p.slot) })}</p>}
            <div className="pick-price">{eur(p.metrics.price)} <span className="muted small">{t('+ {v} de port estimé', { v: eur(shipping(p.metrics.price)) })}</span></div>
            {p.metrics.ref !== p.metrics.price && (
              <p className="muted small">{t('Estimation en état {c} : {v} en Near Mint.', { c: t(`condition.${condition}`), v: eur(p.metrics.ref) })}</p>
            )}
            <PriceMonth cm={c.cm} />
            <p className="breakeven">{t('Pour revendre sans perte, elle doit prendre')} <strong>+{p.metrics.breakEven.toFixed(0)}{getLang() === 'en' ? '%' : ' %'}</strong> {t('(port et commission compris).')}</p>
            {p.flags.map((f) => <p key={f.kind} className="flag">⚠ {t(`flag.${f.kind}`, f.params)}</p>)}
          </div>
          <div>
            <p className="crit-title">{t('Pourquoi cette note ?')}</p>
            <Criteria result={p} />
          </div>
        </div>
        <div className="actions">
          {sellerLinks(c, getLang()).map((l) => <a key={l.label} className="btn" href={l.href} target="_blank" rel="noreferrer">{l.label}</a>)}
          <button type="button" className="btn" onClick={() => onReplace(c.id)}>{t('Remplacer')}</button>
          <button type="button" className="btn btn-primary" onClick={bought}>{t("J'ai acheté")}</button>
        </div>
        {copied === 'saved' && <div className="hint">{t("Ajoutée à ta watchlist avec un prix d'achat de {p}. Tu peux le corriger dans sa fiche.", { p: eur(p.metrics.price) })}</div>}
        {typeof copied === 'string' && copied.startsWith('error:') && <div className="hint error">{t('Échec : {e}', { e: copied.slice(6) })}</div>}
        {copied && copied !== 'saved' && !String(copied).startsWith('error:') && (
          <div className="hint">
            {copied === 'ok' ? t("Ligne copiée avec ton prix d'achat. ") : t('Copie cette ligne : ')}
            {t('github.pasteBought')}
            {copied !== 'ok' && <code className="entry">{copied},</code>}
          </div>
        )}
      </div>
    </article>
  );
}

function MarketList({ title, hint, items, onOpen }) {
  return (
    <div className="market-list">
      <h3>{title}</h3>
      <p className="muted small">{hint}</p>
      <ol>
        {items.map(({ card, right }) => (
          <li key={card.id}>
            <button type="button" className="market-item" onClick={() => onOpen(card.id)}>
              <Img src={cardImages(card.id, card.image ?? null)} alt="" className="market-thumb" />
              <span className="market-name">
                <strong>{card.name}</strong>
                <span className="muted small">{card.setName} · {eur(card.cm.trend)}</span>
              </span>
              <span className="market-right">{right}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function InvestView({ trackedIds, onOpen, backend }) {
  const { market, history, error } = useMarket(backend.mode);
  const [prefs, setPrefs] = useState(loadPrefs);
  const [budgetInput, setBudgetInput] = useState(String(prefs.budget));
  const set = (patch) => setPrefs((p) => {
    const next = { ...p, ...patch };
    try { localStorage.setItem(STORE_KEY, JSON.stringify(next)); } catch { /* navigation privée */ }
    return next;
  });

  const histories = useMemo(() => {
    const m = new Map();
    for (const r of history) {
      if (!m.has(r.card_id)) m.set(r.card_id, []);
      m.get(r.card_id).push([r.date, Number(r.trend)]);
    }
    for (const [k, v] of m) m.set(k, v.sort((a, b) => a[0].localeCompare(b[0])).map(([, x]) => x));
    return m;
  }, [history]);

  const plan = useMemo(() => {
    if (!market || !(prefs.budget > 0)) return null;
    const excludeIds = new Set(prefs.excluded);
    if (prefs.excludeTracked) trackedIds.forEach((id) => excludeIds.add(id));
    const slots = budgetSlots({ split: prefs.split, budget: prefs.budget, count: prefs.count, amounts: parseAmounts(prefs.amounts) });
    return buildPlan(market.cards, {
      budget: prefs.budget, slots, profile: prefs.profile, horizon: prefs.horizon, strategy: prefs.strategy, condition: prefs.condition,
      query: prefs.query, excludeIds, usdEur: market.usdEur, today: market.date, histories,
    });
  }, [market, prefs, trackedIds, histories]);
  const amountsSum = parseAmounts(prefs.amounts).reduce((a, b) => a + b, 0);

  const movers = useMemo(() => (market ? movers30(market.cards, 5) : null), [market]);
  const index = useMemo(() => marketIndex(history), [history]);
  const sims = useMemo(() => (plan?.picks.length ? scenarios(plan.picks) : []), [plan]);

  if (error) return <p className="muted state">{t('Données du marché indisponibles : {e}. Le scan tourne chaque nuit ; reviens après le premier passage.', { e: t(String(error.message || error)) })}</p>;
  if (!market) return <Loading>{t("Le Pokédex analyse le marché…")}</Loading>;

  const top = plan?.ranked.slice(0, 5) || [];
  const breadth = marketBreadth(market.cards);

  return (
    <div className="invest">
      <p className="disclaimer">
        {t('invest.disclaimer')}
      </p>

      <section className="card-box">
        <h2>{t('Ton projet')}</h2>
        <form className="invest-form" onSubmit={(e) => e.preventDefault()}>
          <div className="field">
            <span>{t('Répartition')}</span>
            <Segmented label={t('Répartition')} prefix="split" value={prefs.split} options={{ auto: 1, count: 1, amounts: 1 }} onChange={(split) => set({ split })} />
            <span className="muted small">{t(`split.${prefs.split}.hint`)}</span>
          </div>
          {prefs.split !== 'amounts' ? (
            <label className="field">
              <span>{t('Budget')}</span>
              <span className="money-input">
                <input type="number" inputMode="decimal" min="20" step="10" value={budgetInput}
                       onChange={(e) => { setBudgetInput(e.target.value); const v = Number(e.target.value); if (v > 0) set({ budget: v }); }} />
                <span>€</span>
              </span>
            </label>
          ) : (
            <label className="field">
              <span>{t('Montant de chaque carte')}</span>
              <input className="input" type="text" inputMode="decimal" value={prefs.amounts} placeholder="200 + 100"
                     onChange={(e) => set({ amounts: e.target.value })} />
              <span className="muted small">{t('Total : {v}', { v: eur(amountsSum) })}</span>
            </label>
          )}
          {prefs.split === 'count' && (
            <label className="field">
              <span>{t('Nombre de cartes')}</span>
              <input className="input" type="number" min="1" max="8" step="1" value={prefs.count}
                     onChange={(e) => set({ count: Math.max(1, Math.min(8, Number(e.target.value) || 1)) })} />
              <span className="muted small">{t('Environ {v} par carte', { v: eur(prefs.budget / Math.max(1, prefs.count)) })}</span>
            </label>
          )}
          <div className="field">
            <span>{t('Stratégie')}</span>
            <Segmented label={t('Stratégie')} prefix="strategy" value={prefs.strategy} options={STRATEGIES} onChange={(strategy) => set({ strategy })} />
            <span className="muted small">{t(`strategy.${prefs.strategy}.hint`)}</span>
          </div>
          <label className="field">
            <span>{t('État de la carte')}</span>
            <select className="input" value={prefs.condition} onChange={(e) => set({ condition: e.target.value })}>
              {Object.keys(CONDITIONS).map((c) => <option key={c} value={c}>{t(`condition.${c}`)}</option>)}
            </select>
            <span className="muted small">{t('condition.hint')}</span>
          </label>
          <div className="field"><span>{t('Horizon')}</span><Segmented label={t('Horizon')} prefix="horizon" value={prefs.horizon} options={HORIZONS} onChange={(horizon) => set({ horizon })} /></div>
          <div className="field">
            <span>{t('Profil')}</span>
            <Segmented label={t('Profil')} prefix="profile" value={prefs.profile} options={PROFILES} onChange={(profile) => set({ profile })} />
            <span className="muted small">{t(`profile.${prefs.profile}.hint`)}</span>
          </div>
          <label className="field">
            <span>{t('Pokémon ou extension (optionnel)')}</span>
            <input className="input" type="search" placeholder={t("ex. Charizard, Evolving Skies, Eevee…")} value={prefs.query}
                   onChange={(e) => set({ query: e.target.value })} />
          </label>
          <label className="check">
            <input type="checkbox" checked={prefs.excludeTracked} onChange={(e) => set({ excludeTracked: e.target.checked })} />
            {t('Exclure les cartes déjà dans ma watchlist')}
          </label>
        </form>
      </section>

      {plan && (
        <section className="card-box">
          <h2>{t('Proposition pour {b}', { b: eur(plan.budget) })}</h2>
          {plan.missing?.length > 0 && <p className="flag">⚠ {t('Aucune carte trouvée pour la part de {v} : essaie un autre montant ou une autre recherche.', { v: plan.missing.map(eur).join(', ') })}</p>}
          {plan.picks.length === 0 ? (
            <p className="muted">{t('Aucune carte ne rentre dans ce budget avec ces critères. Augmente le budget ou élargis la recherche (cartes à partir de 10 €).')}</p>
          ) : (
            <>
              <div className="plan-kpis">
                <div><span className="stat-label">{t('Cartes')}</span><span className="stat-value">{plan.picks.length}</span></div>
                <div><span className="stat-label">{t('Achats')}</span><span className="stat-value">{eur(plan.invested)}</span></div>
                <div><span className="stat-label">{t('Port estimé')}</span><span className="stat-value">{eur(plan.fees)}</span></div>
                <div><span className="stat-label">{t('Non investi')}</span><span className="stat-value">{eur(plan.remaining)}</span></div>
              </div>
              <div className="alloc" role="img" aria-label={t("Répartition du budget par carte")}>
                {plan.picks.map((p, i) => (
                  <span key={p.card.id} style={{ width: `${(p.cost / plan.budget) * 100}%`, background: SERIES[i % SERIES.length] }}
                        title={`${p.card.name} : ${eur(p.cost)}`} />
                ))}
                {plan.remaining > 0 && <span className="alloc-rest" style={{ width: `${(plan.remaining / plan.budget) * 100}%` }} title={t('Non investi · {v}', { v: eur(plan.remaining) })} />}
              </div>
              <ul className="alloc-legend">
                {plan.picks.map((p, i) => (
                  <li key={p.card.id}><span className="swatch" style={{ background: SERIES[i % SERIES.length] }} />{p.card.name} · {eur(p.cost)} ({Math.round((p.cost / plan.budget) * 100)}{getLang() === 'en' ? '%' : ' %'})</li>
                ))}
                {plan.remaining > 0 && <li><span className="swatch rest" />{t('Non investi · {v}', { v: eur(plan.remaining) })}</li>}
              </ul>
              <p className="muted small">
                {prefs.split === 'auto'
                  ? t('Règles : au plus {pct} % du budget par carte, 2 cartes par extension, cartes à partir de 10 €, frais de revente estimés à {fees} %.', { pct: Math.round(plan.maxShare * 100), fees: Math.round(SELL_FEES * 100) })
                  : t('Règles : une carte par part (entre 60 % et 100 % de la part, port compris), 2 cartes par extension, frais de revente estimés à {fees} %.', { fees: Math.round(SELL_FEES * 100) })}
              </p>

              <div className="picks">
                {plan.picks.map((p, i) => (
                  <Pick key={p.card.id} p={p} i={i} onOpen={onOpen} backend={backend} condition={prefs.condition}
                        onReplace={(id) => set({ excluded: [...prefs.excluded, id] })} />
                ))}
              </div>
              {prefs.excluded.length > 0 && (
                <button type="button" className="link" onClick={() => set({ excluded: [] })}>
                  {t('Rétablir les {n} carte(s) écartée(s)', { n: prefs.excluded.length })}
                </button>
              )}
            </>
          )}
        </section>
      )}

      {sims.length > 0 && (
        <section className="card-box">
          <h2>{t('Et si tu revendais ?')}</h2>
          <p className="muted">{t('Ce que tu récupérerais en revendant toutes ces cartes, après les frais de revente (environ {fees} %), selon ce que fait le marché. Tu dépenses {spent}, port compris.', { fees: Math.round(SELL_FEES * 100), spent: eur(sims[0].spent) })}</p>
          <div className="scenarios">
            {sims.map((s) => (
              <div key={s.move} className={`scenario ${s.gain >= 0 ? 'gain' : 'loss'}`}>
                <span className="scenario-move">
                  {s.move === 0 ? t('Le marché ne bouge pas') : s.move > 0 ? t('Le marché monte de {m} %', { m: s.move }) : t('Le marché baisse de {m} %', { m: -s.move })}
                </span>
                <span className="scenario-label">{t('Tu récupères')}</span>
                <strong className="scenario-value">{eur(s.value)}</strong>
                <span className={`delta ${s.gain >= 0 ? 'up' : 'down'}`}>
                  {s.gain >= 0 ? t('▲ {v} de gain', { v: eur(s.gain) }) : t('▼ {v} de perte', { v: eur(-s.gain) })}
                </span>
              </div>
            ))}
          </div>
          {breakEvenMove(plan.picks) != null && (
            <p className="callout">
              {t('Pour rentrer dans tes frais, il faut que tes cartes prennent environ')} <strong>+{breakEvenMove(plan.picks).toFixed(0)}{getLang() === 'en' ? '%' : ' %'}</strong>.
              {' '}{t('Même si les prix ne bougent pas, revendre coûte de l’argent : c’est pour ça qu’on investit sur plusieurs mois.')}
            </p>
          )}
        </section>
      )}

      <section className="card-box">
        <h2>{t("Avant d'acheter")}</h2>
        <ul className="checklist">
          {[1, 2, 3, 4, 5].map((i) => <li key={i}>{t(`check.${i}`)}</li>)}
        </ul>
      </section>

      <section className="card-box">
        <h2>{t("Le marché aujourd'hui")}</h2>
        <p className="muted">{t('Ce que font les {n} cartes à 10 € et plus, toutes extensions confondues (relevé du {d}). Une carte « monte » quand son prix du jour dépasse de plus de 5 % sa moyenne du mois.', { n: fmtInt(market.cards.length), d: fmtDate(market.date) })}</p>
        <div className="stats breadth">
          <div className="stat"><span className="stat-label">{t('Cartes en hausse')}</span><span className="stat-value up">▲ {fmtInt(breadth.up)}</span></div>
          <div className="stat"><span className="stat-label">{t('Cartes stables')}</span><span className="stat-value">● {fmtInt(breadth.flat)}</span></div>
          <div className="stat"><span className="stat-label">{t('Cartes en baisse')}</span><span className="stat-value down">▼ {fmtInt(breadth.down)}</span></div>
          <div className="stat"><span className="stat-label">{t('Humeur du marché')}</span><span className="stat-value">{t(breadth.up > breadth.down * 1.2 ? 'mood.up' : breadth.down > breadth.up * 1.2 ? 'mood.down' : 'mood.flat')}</span></div>
        </div>
        <div className="market-cols">
          <MarketList title={t('Les mieux notées pour toi')} hint={t('Les cartes que le moteur note le mieux pour ton profil ({p}).', { p: t(`profile.${prefs.profile}`).toLowerCase() })}
                      items={top.map((r) => ({ card: r.card, right: <span className={`score-chip score-${scoreLabel(r.score)}`}>{r.score}</span> }))} onOpen={onOpen} />
          <MarketList title={t('Ça monte')} hint={t('Prix du jour le plus au-dessus de la moyenne du mois.')}
                      items={movers.up.map((m) => ({ card: m.card, right: <Delta value={m.change} /> }))} onOpen={onOpen} />
          <MarketList title={t('Ça baisse')} hint={t('Peut-être une occasion… ou une carte qui perd la cote.')}
                      items={movers.down.map((m) => ({ card: m.card, right: <Delta value={m.change} /> }))} onOpen={onOpen} />
        </div>
        <h3>{t('Indice du marché')}</h3>
        {index.length >= 2 ? (
          <>
            <p className="muted small">{t('La moyenne des prix de toutes ces cartes, ramenée à 100 le premier jour du suivi : 110 veut dire qu’elles valent en moyenne 10 % de plus qu’au départ.')}</p>
            <MarketIndexChart data={index} />
          </>
        ) : <p className="muted small">{t("L'indice (prix moyen des cartes suivies, base 100 au premier jour) apparaît après deux jours de scan.")}</p>}
      </section>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import Papa from 'papaparse';
import { DATA_BASE } from './loader.js';
import { cardImage } from './tcgdex.js';
import {
  CRITERIA, HORIZONS, PROFILES, SELL_FEES, buildPlan, marketIndex, movers30, reasons, scenarios, sellerLinks, shipping,
} from './invest.js';
import { Delta, Img, Loading, eur } from './components.jsx';
import MarketIndexChart from './MarketIndexChart.jsx';

const GITHUB_EDIT = 'https://github.com/sleepy-clemzer/PokeInvest/edit/main/data/watchlist.json';
const STORE_KEY = 'pokeinvest.invest';
// Couleurs catégorielles validées, dans l'ordre fixe (slot 1 → 8), pour la barre de répartition.
const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];

function loadPrefs() {
  try {
    return { budget: 300, profile: 'equilibre', horizon: 'moyen', query: '', excludeTracked: true, excluded: [], ...JSON.parse(localStorage.getItem(STORE_KEY) || '{}') };
  } catch {
    return { budget: 300, profile: 'equilibre', horizon: 'moyen', query: '', excludeTracked: true, excluded: [] };
  }
}

const monthsToLoad = (date) => {
  const d = new Date(`${date}T00:00:00Z`);
  const prev = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1));
  return [prev.toISOString().slice(0, 7), date.slice(0, 7)];
};

function useMarket() {
  const [state, setState] = useState({ market: null, history: [], error: null });
  useEffect(() => {
    let alive = true;
    (async () => {
      const res = await fetch(`${DATA_BASE}market.json`, { cache: 'no-cache' });
      if (!res.ok) throw new Error(res.status === 404 ? 'premier scan du marché en cours' : `HTTP ${res.status}`);
      const market = await res.json();
      const files = await Promise.all(monthsToLoad(market.date).map((m) =>
        fetch(`${DATA_BASE}market/${m}.csv`, { cache: 'no-cache' }).then((r) => (r.ok ? r.text() : ''))));
      const history = files
        .flatMap((t) => (t ? Papa.parse(t, { header: true, skipEmptyLines: true }).data : []))
        .filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.date || '') && r.card_id && Number(r.trend) > 0);
      if (alive) setState({ market, history, error: null });
    })().catch((error) => alive && setState({ market: null, history: [], error }));
    return () => { alive = false; };
  }, []);
  return state;
}

function Segmented({ value, options, onChange, label }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {Object.entries(options).map(([k, o]) => (
        <button key={k} type="button" role="radio" aria-checked={value === k} className={value === k ? 'on' : ''}
                onClick={() => onChange(k)}>{o.label}</button>
      ))}
    </div>
  );
}

function ScoreBars({ parts }) {
  return (
    <div className="score-bars">
      {Object.entries(CRITERIA).map(([k, label]) => (
        <div key={k} className="score-row">
          <span>{label}</span>
          <span className="bar"><span style={{ width: `${Math.round(parts[k] * 100)}%` }} /></span>
          <span className="num">{Math.round(parts[k] * 100)}</span>
        </div>
      ))}
    </div>
  );
}

/** Trajectoire des moyennes TCGdex (30 j → 7 j → 1 j → tendance) : disponible dès le premier jour. */
function Trajectory({ cm }) {
  const pts = [['Moy. 30 j', cm.avg30], ['Moy. 7 j', cm.avg7], ['Moy. 1 j', cm.avg1], ['Tendance', cm.trend]].filter(([, v]) => v);
  const max = Math.max(...pts.map(([, v]) => v));
  return (
    <div className="traj" aria-label="Évolution des moyennes de prix Cardmarket">
      {pts.map(([l, v]) => (
        <div key={l} className="traj-col" title={`${l} : ${eur(v)}`}>
          <span className="traj-val">{Math.round(v)} €</span>
          <span className="traj-bar" style={{ height: `${Math.max(8, (v / max) * 64)}px` }} />
          <span className="traj-label">{l}</span>
        </div>
      ))}
    </div>
  );
}

function Pick({ p, i, onReplace, onOpen }) {
  const c = p.card;
  const why = reasons(p);
  const [copied, setCopied] = useState(false);
  const bought = async () => {
    window.open(GITHUB_EDIT, '_blank', 'noopener');
    const line = JSON.stringify({ id: c.id, nom: `${c.name} (${c.setName})`, achat: p.metrics.price, alerte: 15 });
    try { await navigator.clipboard.writeText(`${line},`); setCopied('ok'); } catch { setCopied(line); }
  };
  return (
    <article className="pick">
      <button type="button" className="pick-img" onClick={() => onOpen(c.id)} aria-label={`Fiche de ${c.name}`}>
        <Img src={cardImage(c.image)} alt="" className="tile-img" />
      </button>
      <div className="pick-body">
        <header className="pick-head">
          <span className="swatch" style={{ background: SERIES[i % SERIES.length] }} aria-hidden="true" />
          <div>
            <h3>{c.name}</h3>
            <p className="muted small">{c.setName} · n° {c.localId}{c.rarity ? ` · ${c.rarity}` : ''}</p>
          </div>
          <span className="score-badge" title="Score d'opportunité sur 100">{p.score}<small>/100</small></span>
        </header>
        <div className="pick-grid">
          <div>
            <div className="pick-price">{eur(p.metrics.price)} <span className="muted small">+ {eur(shipping(p.metrics.price))} de port estimé</span></div>
            <Delta value={p.metrics.m30} label="vs moyenne 30 j" />
            <p className="breakeven">Point mort : la carte doit prendre <strong>+{p.metrics.breakEven.toFixed(0)} %</strong> pour couvrir les frais d'achat et de revente.</p>
            {why.length > 0 && <ul className="why">{why.map((w) => <li key={w}>{w}</li>)}</ul>}
            {p.flags.map((f) => <p key={f.kind} className="flag">⚠ {f.text}</p>)}
          </div>
          <div>
            <ScoreBars parts={p.parts} />
            <Trajectory cm={c.cm} />
          </div>
        </div>
        <div className="actions">
          {sellerLinks(c).map((l) => <a key={l.label} className="btn" href={l.href} target="_blank" rel="noreferrer">{l.label}</a>)}
          <button type="button" className="btn" onClick={() => onReplace(c.id)}>Remplacer</button>
          <button type="button" className="btn btn-primary" onClick={bought}>J'ai acheté</button>
        </div>
        {copied && (
          <div className="hint">
            {copied === 'ok' ? 'Ligne copiée avec ton prix d\'achat. ' : 'Copie cette ligne : '}
            Colle-la après le « [ » de watchlist.json dans l'onglet GitHub ouvert (corrige le prix si tu as payé un autre montant) : tu suivras ta plus-value.
            {copied !== 'ok' && <code className="entry">{copied},</code>}
          </div>
        )}
      </div>
    </article>
  );
}

export default function InvestView({ trackedIds, onOpen }) {
  const { market, history, error } = useMarket();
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
    return buildPlan(market.cards, {
      budget: prefs.budget, profile: prefs.profile, horizon: prefs.horizon, query: prefs.query,
      excludeIds, usdEur: market.usdEur, today: market.date, histories,
    });
  }, [market, prefs, trackedIds, histories]);

  const movers = useMemo(() => (market ? movers30(market.cards, 5) : null), [market]);
  const index = useMemo(() => marketIndex(history), [history]);
  const sims = useMemo(() => (plan?.picks.length ? scenarios(plan.picks) : []), [plan]);

  if (error) return <p className="muted state">Données du marché indisponibles : {String(error.message || error)}. Le scan tourne chaque nuit ; reviens après le premier passage.</p>;
  if (!market) return <Loading>Chargement du marché…</Loading>;

  const top = plan?.ranked.slice(0, 10) || [];
  const simMax = Math.max(...sims.map((s) => Math.max(s.value, s.spent)), 1);

  return (
    <div className="invest">
      <p className="disclaimer">
        Outil statistique basé sur les prix passés de Cardmarket et TCGplayer (via TCGdex), pas un conseil financier :
        aucune carte n'est garantie de prendre de la valeur. Les achats se font chez les vendeurs (Cardmarket, eBay, TCGplayer).
      </p>

      <section className="card-box">
        <h2>Ton projet</h2>
        <form className="invest-form" onSubmit={(e) => e.preventDefault()}>
          <label className="field">
            <span>Budget</span>
            <span className="money-input">
              <input type="number" inputMode="decimal" min="20" step="10" value={budgetInput}
                     onChange={(e) => { setBudgetInput(e.target.value); const v = Number(e.target.value); if (v > 0) set({ budget: v }); }} />
              <span>€</span>
            </span>
          </label>
          <div className="field"><span>Horizon</span><Segmented label="Horizon" value={prefs.horizon} options={HORIZONS} onChange={(horizon) => set({ horizon })} /></div>
          <div className="field">
            <span>Profil</span>
            <Segmented label="Profil" value={prefs.profile} options={PROFILES} onChange={(profile) => set({ profile })} />
            <span className="muted small">{PROFILES[prefs.profile].hint}</span>
          </div>
          <label className="field">
            <span>Pokémon ou extension (optionnel)</span>
            <input className="input" type="search" placeholder="ex. Charizard, Evolving Skies, Eevee…" value={prefs.query}
                   onChange={(e) => set({ query: e.target.value })} />
          </label>
          <label className="check">
            <input type="checkbox" checked={prefs.excludeTracked} onChange={(e) => set({ excludeTracked: e.target.checked })} />
            Exclure les cartes déjà dans ma watchlist
          </label>
        </form>
      </section>

      {plan && (
        <section className="card-box">
          <h2>Proposition pour {eur(prefs.budget)}</h2>
          {plan.picks.length === 0 ? (
            <p className="muted">Aucune carte ne rentre dans ce budget avec ces critères. Augmente le budget ou élargis la recherche (cartes à partir de 10 €).</p>
          ) : (
            <>
              <div className="plan-kpis">
                <div><span className="stat-label">Cartes</span><span className="stat-value">{plan.picks.length}</span></div>
                <div><span className="stat-label">Achats</span><span className="stat-value">{eur(plan.invested)}</span></div>
                <div><span className="stat-label">Port estimé</span><span className="stat-value">{eur(plan.fees)}</span></div>
                <div><span className="stat-label">Non investi</span><span className="stat-value">{eur(plan.remaining)}</span></div>
              </div>
              <div className="alloc" role="img" aria-label="Répartition du budget par carte">
                {plan.picks.map((p, i) => (
                  <span key={p.card.id} style={{ width: `${(p.cost / prefs.budget) * 100}%`, background: SERIES[i % SERIES.length] }}
                        title={`${p.card.name} : ${eur(p.cost)}`} />
                ))}
                {plan.remaining > 0 && <span className="alloc-rest" style={{ width: `${(plan.remaining / prefs.budget) * 100}%` }} title={`Non investi : ${eur(plan.remaining)}`} />}
              </div>
              <ul className="alloc-legend">
                {plan.picks.map((p, i) => (
                  <li key={p.card.id}><span className="swatch" style={{ background: SERIES[i % SERIES.length] }} />{p.card.name} · {eur(p.cost)} ({Math.round((p.cost / prefs.budget) * 100)} %)</li>
                ))}
                {plan.remaining > 0 && <li><span className="swatch rest" />Non investi · {eur(plan.remaining)}</li>}
              </ul>
              <p className="muted small">
                Règles : au plus {Math.round(plan.maxShare * 100)} % du budget par carte, 2 cartes par extension, cartes à partir de 10 €,
                frais de revente estimés à {Math.round(SELL_FEES * 100)} %.
              </p>

              <div className="picks">
                {plan.picks.map((p, i) => (
                  <Pick key={p.card.id} p={p} i={i} onOpen={onOpen}
                        onReplace={(id) => set({ excluded: [...prefs.excluded, id] })} />
                ))}
              </div>
              {prefs.excluded.length > 0 && (
                <button type="button" className="link" onClick={() => set({ excluded: [] })}>
                  Rétablir les {prefs.excluded.length} carte(s) écartée(s)
                </button>
              )}
            </>
          )}
        </section>
      )}

      {sims.length > 0 && (
        <section className="card-box">
          <h2>Et si le marché bouge ?</h2>
          <p className="muted small">Valeur de revente du panier après {Math.round(SELL_FEES * 100)} % de frais, comparée à ce que tu dépenses ({eur(sims[0].spent)} port compris).</p>
          <div className="sims">
            {sims.map((s) => (
              <div key={s.move} className="sim-row">
                <span className="sim-label">Marché {s.move > 0 ? '+' : ''}{s.move} %</span>
                <span className="sim-bar">
                  <span className={s.gain >= 0 ? 'gain' : 'loss'} style={{ width: `${(s.value / simMax) * 100}%` }} />
                  <span className="sim-spent" style={{ left: `${(s.spent / simMax) * 100}%` }} title="Montant dépensé" />
                </span>
                <span className="num">{eur(s.value)} <span className={`delta ${s.gain >= 0 ? 'up' : 'down'}`}>{s.gain >= 0 ? '▲ +' : '▼ '}{eur(s.gain)}</span></span>
              </div>
            ))}
          </div>
          <p className="muted small">Le trait vertical marque ce que tu as dépensé : à droite du trait, tu gagnes de l'argent.</p>
        </section>
      )}

      <section className="card-box">
        <h2>Avant d'acheter</h2>
        <ul className="checklist">
          <li>Vérifier l'état : « Near Mint » ou mieux, photos réelles recto/verso (centrage, coins, rayures).</li>
          <li>Choisir un vendeur bien noté avec beaucoup de ventes ; éviter les comptes récents sur les grosses cartes.</li>
          <li>Comparer le prix sur Cardmarket et eBay (ventes terminées) avant de valider.</li>
          <li>Envoi suivi obligatoire, assuré au-delà de 100 €.</li>
          <li>Garder les factures : utile pour suivre ta plus-value et pour les impôts sur les plus-values.</li>
        </ul>
      </section>

      <section className="card-box">
        <h2>Le marché aujourd'hui</h2>
        <p className="muted small">{market.cards.length.toLocaleString('fr-FR')} cartes à 10 € ou plus suivies sur toutes les extensions · scan du {new Date(market.date).toLocaleDateString('fr-FR')}</p>
        <div className="market-grid">
          <div>
            <h3>Meilleures opportunités ({PROFILES[prefs.profile].label.toLowerCase()})</h3>
            <ol className="rank">
              {top.map((r) => (
                <li key={r.card.id}>
                  <button type="button" className="link" onClick={() => onOpen(r.card.id)}>{r.card.name}</button>
                  <span className="muted small"> {r.card.setName}</span>
                  <span className="rank-right">{eur(r.metrics.price)} <span className="score-chip">{r.score}</span></span>
                </li>
              ))}
            </ol>
          </div>
          <div>
            <h3>Plus fortes hausses (vs moyenne 30 j)</h3>
            <ol className="rank">
              {movers.up.map((m) => (
                <li key={m.card.id}><button type="button" className="link" onClick={() => onOpen(m.card.id)}>{m.card.name}</button>
                  <span className="rank-right">{eur(m.card.cm.trend)} <Delta value={m.change} /></span></li>
              ))}
            </ol>
            <h3>Plus fortes baisses</h3>
            <ol className="rank">
              {movers.down.map((m) => (
                <li key={m.card.id}><button type="button" className="link" onClick={() => onOpen(m.card.id)}>{m.card.name}</button>
                  <span className="rank-right">{eur(m.card.cm.trend)} <Delta value={m.change} /></span></li>
              ))}
            </ol>
          </div>
        </div>
        <h3>Indice du marché</h3>
        {index.length >= 2
          ? <MarketIndexChart data={index} />
          : <p className="muted small">L'indice (prix moyen des cartes suivies, base 100 au premier jour) apparaît après deux jours de scan.</p>}
      </section>
    </div>
  );
}

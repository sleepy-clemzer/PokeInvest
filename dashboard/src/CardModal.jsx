import { useEffect, useRef, useState } from 'react';
import { cardImage, getCard, watchlistEntry } from './tcgdex.js';
import { chartData, indexPrices, variation } from '../shared/data.js';
import { api, watchApi } from './api.js';
import { cardImages, setLogos } from '../shared/images.js';
import { Delta, ErrorMsg, Img, Loading, eur, usd } from './components.jsx';
import PriceChart from './PriceChart.jsx';

const GITHUB_EDIT = 'https://github.com/sleepy-clemzer/PokeInvest/edit/main/data/watchlist.json';

function Stat({ label, value }) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
    </div>
  );
}

/** Prix TCGplayer « market » de la variante principale. */
function tcgplayerMain(tcg) {
  if (!tcg) return null;
  for (const v of ['holofoil', 'normal', 'reverse-holofoil', 'reverse', 'holo']) {
    if (tcg[v]?.marketPrice) return { variant: v, price: tcg[v].marketPrice };
  }
  const any = Object.entries(tcg).find(([, v]) => v && typeof v === 'object' && v.marketPrice);
  return any ? { variant: any[0], price: any[1].marketPrice } : null;
}

function WatchEditor({ entry, backend, onDone }) {
  const [form, setForm] = useState({ achat: entry.achat ?? '', alerte: entry.alerte ?? '', prixMax: entry.prixMax ?? '' });
  const [msg, setMsg] = useState(null);
  const save = async (e) => {
    e.preventDefault();
    try {
      await watchApi.edit(entry.id, form);
      setMsg('Enregistré.');
      backend.reload();
    } catch (ex) { setMsg(`Échec : ${ex.message}`); }
  };
  const remove = async () => {
    try { await watchApi.remove(entry.id); backend.reload(); onDone(); } catch (ex) { setMsg(`Échec : ${ex.message}`); }
  };
  const field = (k, label) => (
    <label>{label}
      <input type="number" inputMode="decimal" min="0" step="0.01" value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
    </label>
  );
  return (
    <form onSubmit={save}>
      <div className="watch-edit">
        {field('achat', "Prix d'achat (€)")}
        {field('alerte', 'Alerte variation (%)')}
        {field('prixMax', 'Prix visé (€)')}
      </div>
      <div className="actions">
        <button type="submit" className="btn btn-primary">Enregistrer</button>
        <button type="button" className="btn btn-danger" onClick={remove}>Ne plus suivre</button>
      </div>
      {msg && <p className="hint">{msg}</p>}
    </form>
  );
}

export default function CardModal({ cardId, entry, series: watchSeries, backend, onClose }) {
  const tracked = Boolean(entry);
  const [remoteSeries, setRemoteSeries] = useState(null);
  useEffect(() => {
    setRemoteSeries(null);
    if (tracked || backend.mode !== 'api') return;
    api(`/history/${encodeURIComponent(cardId)}`).then((h) => setRemoteSeries(indexPrices(h.prices))).catch(() => {});
  }, [cardId, tracked, backend.mode]);
  const series = tracked ? watchSeries : (remoteSeries ?? watchSeries);
  const [card, setCard] = useState(null);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const closeRef = useRef(null);

  useEffect(() => {
    setCard(null); setError(null);
    getCard(cardId).then((c) => (c ? setCard(c) : setError('carte introuvable'))).catch(setError);
  }, [cardId]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.classList.add('modal-open');
    closeRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('modal-open');
    };
  }, [onClose]);

  const cm = card?.pricing?.cardmarket;
  const tcg = tcgplayerMain(card?.pricing?.tcgplayer);
  const history = chartData(series, cardId);
  const trend = series.get(`${cardId}|cardmarket|trend`);

  const follow = async () => {
    if (backend.canWrite) {
      try {
        await watchApi.add({ id: card.id, nom: card.set?.name ? `${card.name} (${card.set.name})` : card.name, alerte: 15 });
        setCopied('saved');
        backend.reload();
      } catch (e) { setCopied(`error:${e.message}`); }
      return;
    }
    window.open(GITHUB_EDIT, '_blank', 'noopener');
    try {
      await navigator.clipboard.writeText(`${watchlistEntry(card)},`);
      setCopied('ok');
    } catch {
      setCopied('manual');
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={card?.name || 'Fiche carte'}>
        <button ref={closeRef} type="button" className="modal-close" onClick={onClose} aria-label="Fermer">×</button>
        {error && <ErrorMsg error={error} />}
        {!card && !error && <Loading>Chargement de la carte…</Loading>}
        {card && (
          <div className="modal-body">
            <div className="modal-img-wrap">
              <Img src={cardImages(card.id, card.image ?? null, 'high')} alt={card.name} className="modal-img" />
            </div>
            <div className="modal-info">
              <h2>{card.name}</h2>
              <p className="modal-set">
                {card.set && <Img src={setLogos(card.set)} alt="" className="modal-set-logo" />}
                <span>
                  {card.set?.name} · n° {card.localId}
                  {card.set?.cardCount?.official ? `/${card.set.cardCount.official}` : ''}
                </span>
              </p>
              <div className="chips">
                {card.rarity && card.rarity !== 'None' && <span className="chip">{card.rarity}</span>}
                {card.hp && <span className="chip">{card.hp} PV</span>}
                {card.types?.map((t) => <span key={t} className="chip">{t}</span>)}
                {card.illustrator && <span className="chip">Illustration : {card.illustrator}</span>}
              </div>

              <section className="price-box">
                <div className="price-main">
                  <span className="stat-label">Cardmarket (tendance)</span>
                  <span className="price-big">{eur(cm?.trend ?? cm?.avg)}</span>
                  {trend && (
                    <span className="price-deltas">
                      <Delta value={variation(trend, 7)} label="sur 7 j" />
                      <Delta value={variation(trend, 30)} label="sur 30 j" />
                    </span>
                  )}
                </div>
                <div className="stats">
                  <Stat label="Moyenne 7 j" value={eur(cm?.avg7)} />
                  <Stat label="Moyenne 30 j" value={eur(cm?.avg30)} />
                  <Stat label="Prix bas" value={eur(cm?.low)} />
                  <Stat label={`TCGplayer${tcg ? ` (${tcg.variant})` : ''}`} value={usd(tcg?.price)} />
                </div>
                {!cm && !tcg && <p className="muted">Aucun prix publié pour cette carte.</p>}
              </section>

              {history.cardmarket.length >= 2 ? (
                <PriceChart data={history} compact />
              ) : tracked ? (
                <p className="muted small">Carte suivie : la courbe apparaît après deux jours de collecte.</p>
              ) : (
                <p className="muted small">L'historique des prix est enregistré chaque jour pour les cartes de ta watchlist et les cartes à 10 € ou plus.</p>
              )}

              <div className="actions">
                <a className="btn" href={`https://www.cardmarket.com/fr/Pokemon/Products/Search?searchString=${encodeURIComponent(card.name)}`}
                   target="_blank" rel="noreferrer">Voir sur Cardmarket</a>
                {tracked
                  ? <span className="btn btn-done">✓ Dans ta watchlist</span>
                  : backend.mode === 'api' && !backend.canWrite
                    ? <span className="muted small">Entre ton code d'accès (onglet Ma watchlist) pour suivre des cartes.</span>
                  : <button type="button" className="btn btn-primary" onClick={follow}>Suivre cette carte</button>}
              </div>
              {tracked && backend.canWrite && <WatchEditor entry={entry} backend={backend} onDone={onClose} />}
              {copied === 'saved' && <p className="hint">Carte ajoutée à ta watchlist : ses prix seront collectés chaque nuit.</p>}
              {typeof copied === 'string' && copied.startsWith('error:') && <p className="hint error">Échec : {copied.slice(6)}</p>}
              {(copied === 'ok' || copied === 'manual') && (
                <div className="hint">
                  {copied === 'ok' ? 'Ligne copiée. ' : 'Copie cette ligne : '}
                  Dans l'onglet GitHub qui vient de s'ouvrir, colle-la juste après le « [ » de watchlist.json
                  puis valide le commit : la carte sera collectée dès la prochaine collecte.
                  {copied === 'manual' && <code className="entry">{watchlistEntry(card)},</code>}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

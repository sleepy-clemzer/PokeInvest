import { useEffect, useRef, useState } from 'react';
import { cardImage, getCard, watchlistEntry } from './tcgdex.js';
import { chartData, indexPrices, variation } from '../shared/data.js';
import { api, binderApi, trainerApi, watchApi } from './api.js';
import { COPY_LANGS, copyOptions, hasFirstEdition } from '../shared/variants.js';
import { cardImages, setLogos } from '../shared/images.js';
import { Delta, ErrorMsg, Img, Loading, eur, usd, typeClass } from './components.jsx';
import PriceChart from './PriceChart.jsx';
import Grading from './Grading.jsx';
import { useTilt } from './fx.js';
import { getLang, t, useLang } from './i18n.js';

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
      setMsg(t('Enregistré.'));
      backend.reload();
    } catch (ex) { setMsg(t('Échec : {e}', { e: ex.message })); }
  };
  const remove = async () => {
    try { await watchApi.remove(entry.id); backend.reload(); onDone(); } catch (ex) { setMsg(t('Échec : {e}', { e: ex.message })); }
  };
  const field = (k, label) => (
    <label>{label}
      <input type="number" inputMode="decimal" min="0" step="0.01" value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
    </label>
  );
  return (
    <form onSubmit={save}>
      <div className="watch-edit">
        {field('achat', t("Prix d'achat (€)"))}
        {field('alerte', t('Alerte variation (%)'))}
        {field('prixMax', t('Prix visé (€)'))}
      </div>
      <div className="actions">
        <button type="submit" className="btn btn-primary">{t('Enregistrer')}</button>
        <button type="button" className="btn btn-danger" onClick={remove}>{t("Relâcher (ne plus suivre)")}</button>
      </div>
      {msg && <p className="hint">{msg}</p>}
    </form>
  );
}

const variantName = (v) => v.labels.map((l) => t(l)).join(' · ');

/** Version possédée (1re édition, Shadowless…) et cote personnelle, pour les cartes qui existent en plusieurs versions. */
function MyVersion({ card, state, onSaved }) {
  const copy = state.copy || {};
  const multiLang = hasFirstEdition(card);
  const [lang, setLang] = useState(copy.lang || (getLang() === 'fr' ? 'fr' : 'en'));
  const variants = copyOptions(card, state.usdEur, multiLang ? lang : 'en');
  const [variant, setVariant] = useState(copy.variant ?? '');
  const [price, setPrice] = useState(copy.price ?? '');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(null);
  const chosen = variants.find((v) => v.key === variant) || null;

  // le prix de la version bouge : on le rafraîchit à chaque ouverture de la fiche
  useEffect(() => {
    const v = copyOptions(card, state.usdEur, multiLang ? (copy.lang || 'en') : 'en').find((x) => x.key === copy.variant);
    if (v && v.eur != null && v.eur !== copy.priceAuto) {
      trainerApi.copy({ card: card.id, lang: copy.lang ?? null, variant: v.key, priceAuto: v.eur, price: copy.price }).then(onSaved).catch(() => {});
    }
  }, [card.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (clear = false) => {
    setSaving(true); setError(null); setSaved(false);
    try {
      const r = await trainerApi.copy({
        card: card.id, lang: multiLang ? lang : null, variant: chosen ? variant : null,
        priceAuto: chosen?.eur ?? null, price: clear || price === '' ? null : Number(String(price).replace(',', '.')),
      });
      if (clear) setPrice('');
      onSaved(r); setSaved(true);
    } catch (e) { setError(e); } finally { setSaving(false); }
  };
  // carte à une seule version : juste « ma cote », pour corriger un prix absent ou qui ne convient pas
  if (!variants.length) {
    const market = state.market ?? null;
    return (
      <div className="my-version">
        <p className="my-copy-title">{t('Ma cote')}</p>
        <label className="field">
          <span>{market == null
            ? t('Pas de prix récent pour cette carte : saisis ta cote (€), elle comptera dans la valeur de ton classeur.')
            : t('Le prix relevé ne te convient pas ? Saisis ta cote (€) : elle remplace le prix automatique dans ton classeur.')}</span>
          <input className="input" type="number" inputMode="decimal" min="0" step="any" value={price}
                 placeholder={market != null ? String(Math.round(market)) : '—'}
                 onChange={(e) => { setPrice(e.target.value); setSaved(false); }} />
        </label>
        <div className="actions">
          <button type="button" className="btn btn-primary" onClick={() => save()} disabled={saving || price === ''}>{t('Enregistrer ma cote')}</button>
          {copy.price != null && <button type="button" className="btn" onClick={() => save(true)} disabled={saving}>{t('Revenir au prix automatique')}</button>}
          {saved && <span className="muted small">{t('Enregistré.')}</span>}
        </div>
        {error && <p className="hint error">{t('Échec : {e}', { e: error.message })}</p>}
      </div>
    );
  }
  return (
    <div className="my-version">
      <p className="my-copy-title">{t('Ma version')}</p>
      {multiLang && (
        <div className="segmented" role="group" aria-label={t('Langue de ma carte')}>
          {COPY_LANGS.map((l) => (
            <button key={l} type="button" className={lang === l ? 'on' : ''} aria-pressed={lang === l}
                    onClick={() => { setLang(l); setVariant(''); setSaved(false); }}>{t(`copylang.${l}`)}</button>
          ))}
        </div>
      )}
      <div className="variant-list" role="radiogroup" aria-label={t('Ma version')}>
        {variants.map((v) => (
          <label key={v.key} className={`variant-opt${variant === v.key ? ' on' : ''}`}>
            <input type="radio" name="variant" value={v.key} checked={variant === v.key} onChange={() => { setVariant(v.key); setSaved(false); }} />
            <span className="variant-name">{variantName(v)}</span>
            <span className="variant-price">{v.eur != null ? eur(v.eur) : '—'}</span>
            {v.mixed && <span className="variant-note">{v.first
              ? t('Cardmarket mélange 1re édition et Shadowless dans la même fiche : prix approximatif, souvent trop bas pour une 1re édition.')
              : t('Cardmarket mélange Shadowless et 1re édition dans la même fiche : prix approximatif, parfois gonflé par les ventes de 1re édition.')}</span>}
            {v.allLangs && <span className="variant-note">{t('Prix Cardmarket toutes langues confondues : approximatif pour une carte française.')}</span>}
            {v.eur == null && v.first && lang === 'fr' && multiLang && <span className="variant-note">{t('Pas de prix fiable pour la 1re édition française : saisis ta cote ci-dessous.')}</span>}
          </label>
        ))}
      </div>
      <label className="field">
        <span>{t('Ma cote (€, facultatif) : remplace le prix automatique')}</span>
        <input className="input" type="number" inputMode="decimal" min="0" step="any" value={price} placeholder={chosen?.eur != null ? String(Math.round(chosen.eur)) : '—'}
               onChange={(e) => { setPrice(e.target.value); setSaved(false); }} />
      </label>
      <div className="actions">
        <button type="button" className="btn btn-primary" onClick={() => save()} disabled={saving}>{t('Enregistrer ma version')}</button>
        {saved && <span className="muted small">{t('Enregistré.')}</span>}
      </div>
      {error && <p className="hint error">{t('Échec : {e}', { e: error.message })}</p>}
    </div>
  );
}

/** « Ma carte » : possédée (classeur), en double ou recherchée (échanges entre potes). */
function MyCopy({ card, market = null }) {
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => {
    let alive = true;
    trainerApi.card(card.id).then((s) => alive && setState(s)).catch((e) => alive && setError(e));
    return () => { alive = false; };
  }, [card.id]);
  if (!state) return error ? <p className="hint error">{t('Échec : {e}', { e: error.message })}</p> : null;
  const image = cardImages(card.id, card.image ?? null)[0] ?? null;
  const run = async (fn) => {
    setBusy(true); setError(null);
    try { setState(await fn()); } catch (e) { setError(e); } finally { setBusy(false); }
  };
  const toggleOwned = () => run(async () => {
    await binderApi.toggle([card.id], !state.owned);
    return trainerApi.card(card.id);
  });
  const toggle = (kind) => run(() => trainerApi.trade({ card: card.id, kind, on: !state[kind], name: card.name, image }));
  return (
    <div className="my-copy">
      <p className="my-copy-title">{t('Ma carte')}</p>
      <div className="chips-toggle">
        <button type="button" className={`toggle-chip${state.owned ? ' on' : ''}`} aria-pressed={state.owned} disabled={busy} onClick={toggleOwned}>
          {state.owned ? '✓ ' : ''}{t("J'ai cette carte")}
        </button>
        <button type="button" className={`toggle-chip${state.double ? ' on' : ''}`} aria-pressed={state.double} disabled={busy} onClick={() => toggle('double')}>
          {state.double ? '✓ ' : ''}{t("J'en ai un double")}
        </button>
        <button type="button" className={`toggle-chip${state.wanted ? ' on' : ''}`} aria-pressed={state.wanted} disabled={busy} onClick={() => toggle('wanted')}>
          {state.wanted ? '✓ ' : ''}{t('Je la cherche')}
        </button>
      </div>
      {state.owned && <MyVersion card={card} state={{ ...state, market }} onSaved={(copy) => setState((s) => ({ ...s, copy }))} />}
      <p className="muted small">{t('Ton classeur et tes échanges : tes doubles et tes recherches sont visibles par les autres dresseurs pour trouver des échanges.')}</p>
      {error && <p className="hint error">{t('Échec : {e}', { e: error.message })}</p>}
    </div>
  );
}

export default function CardModal({ cardId, entry, series: watchSeries, backend, onClose }) {
  const tilt = useTilt(16);
  const lang = useLang();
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
  // cartes japonaises : prix « japonais seul » relevé chaque nuit pour les cartes des classeurs
  const [jp, setJp] = useState(null);
  useEffect(() => {
    setJp(null);
    if (!cardId.startsWith('ja.') || backend.mode !== 'api') return;
    api(`/market?view=jp&id=${encodeURIComponent(cardId)}`).then((r) => r?.eur && setJp(r)).catch(() => {});
  }, [cardId, backend.mode]);
  const closeRef = useRef(null);

  useEffect(() => {
    setCard(null); setError(null);
    getCard(cardId).then((c) => (c ? setCard(c) : setError(t("cette carte s'est enfuie !")))).catch(setError);
  }, [cardId, lang]);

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
      <div className="modal" role="dialog" aria-modal="true" aria-label={card?.name || t('Fiche carte')}>
        <button ref={closeRef} type="button" className="modal-close" onClick={onClose} aria-label={t("Fermer")}>×</button>
        {error && <ErrorMsg error={error} />}
        {!card && !error && <Loading>{t("Une carte sauvage apparaît !")}</Loading>}
        {card && (
          <div className="modal-body">
            <div className="modal-img-wrap holo holo-big" {...tilt}>
              <Img src={cardImages(card.id, card.image ?? null, 'high')} alt={card.name} className="modal-img" />
            </div>
            <div className="modal-info">
              <h2>{card.name}</h2>
              <p className="modal-set">
                {card.set && <Img src={setLogos(card.set)} alt="" className="modal-set-logo" />}
                <span>
                  {card.set?.name} · {t('n° {n}', { n: card.localId })}
                  {card.set?.cardCount?.official ? `/${card.set.cardCount.official}` : ''}
                </span>
              </p>
              <div className="chips">
                {card.rarity && card.rarity !== 'None' && <span className="chip">{card.rarity}</span>}
                {card.hp && <span className="chip">{t('{hp} PV', { hp: card.hp })}</span>}
                {card.types?.map((ty) => <span key={ty} className={typeClass(ty)}>{ty}</span>)}
                {card.illustrator && <span className="chip">{t('Illustration : {name}', { name: card.illustrator })}</span>}
              </div>

              <section className="price-box">
                {jp && (
                  <div className="price-main">
                    <span className="stat-label">{t('Prix japonais')}</span>
                    <span className="price-big">{eur(jp.eur)}</span>
                    <span className="muted small">{t('TCGplayer, version japonaise uniquement ({usd})', { usd: usd(jp.usd) })}</span>
                  </div>
                )}
                <div className={jp ? 'price-main price-second' : 'price-main'}>
                  <span className="stat-label">{jp ? t('Cardmarket (toutes langues asiatiques)') : t('Cardmarket (tendance)')}</span>
                  <span className={jp ? 'price-mid' : 'price-big'}>{eur(cm?.trend ?? cm?.avg)}</span>
                  {trend && (
                    <span className="price-deltas">
                      <Delta value={variation(trend, 7)} label={t('sur 7 j')} />
                      <Delta value={variation(trend, 30)} label={t('sur 30 j')} />
                    </span>
                  )}
                </div>
                <div className="stats">
                  <Stat label={t('Moyenne 7 j')} value={eur(cm?.avg7)} />
                  <Stat label={t('Moyenne 30 j')} value={eur(cm?.avg30)} />
                  <Stat label={t('Prix bas')} value={eur(cm?.low)} />
                  <Stat label={`TCGplayer${tcg ? ` (${tcg.variant})` : ''}`} value={usd(tcg?.price)} />
                </div>
                {!cm && !tcg && <p className="muted">{t('Aucun prix publié pour cette carte.')}</p>}
              </section>

              {history.cardmarket.length >= 2 ? (
                <PriceChart data={history} compact />
              ) : tracked ? (
                <p className="muted small">{t('Carte suivie : la courbe apparaît après deux jours de collecte.')}</p>
              ) : (
                <p className="muted small">{t("L'historique des prix est enregistré chaque jour pour les cartes de ta watchlist et les cartes à 10 € ou plus.")}</p>
              )}

              <div className="actions">
                <a className="btn" href={`https://www.cardmarket.com/${getLang()}/Pokemon/Products/Search?searchString=${encodeURIComponent(card.lang === 'ja' ? (card.nameLocal || card.nameJa) : card.name)}`}
                   target="_blank" rel="noreferrer">{t('Voir sur Cardmarket')}</a>
                {tracked
                  ? <span className="btn btn-done">{t('✓ Dans ta watchlist')}</span>
                  : backend.mode === 'api' && !backend.canWrite
                    ? <a className="btn btn-discord" href="/api/auth/login">{t('Se connecter pour suivre cette carte')}</a>
                  : <button type="button" className="btn btn-primary" onClick={follow}>{t('Suivre cette carte')}</button>}
              </div>
              {card.lang === 'ja' && <p className="muted small">{t('🇯🇵 Version japonaise. Sur Cardmarket, la fiche mélange les versions japonaise, coréenne et chinoise : filtre la langue « japonais » pour comparer.')}</p>}
              {card.lang !== 'ja' && <Grading key={card.id} card={card} raw={cm?.trend ?? cm?.avg ?? null} backend={backend} />}
              {backend.loggedIn && <MyCopy card={card} market={jp?.eur ?? cm?.trend ?? cm?.avg ?? null} />}
              {tracked && backend.canWrite && <WatchEditor entry={entry} backend={backend} onDone={onClose} />}
              {copied === 'saved' && <p className="hint">{t("Carte capturée ! Elle rejoint ta watchlist et ses prix seront relevés chaque nuit.")}</p>}
              {typeof copied === 'string' && copied.startsWith('error:') && <p className="hint error">{t('Échec : {e}', { e: copied.slice(6) })}</p>}
              {(copied === 'ok' || copied === 'manual') && (
                <div className="hint">
                  {copied === 'ok' ? t('Ligne copiée. ') : t('Copie cette ligne : ')}
                  {t('github.paste')}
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

// Ouverture d'un booster virtuel : on déchire le sachet, on retourne les cartes une à une, puis le bilan en euros.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { boosterValue, openBooster } from '../shared/booster.js';
import { cardImages, setLogos } from '../shared/images.js';
import { Img, eur } from './components.jsx';
import { getLang, rarityName, t } from './i18n.js';
import { useTilt } from './fx.js';

const RARE_SLOTS = new Set(['hit']);
const isBig = (p) => p.slot === 'hit' || (p.price ?? 0) >= 5;

function CardFace({ pull, quality = 'low' }) {
  return <Img src={cardImages(pull.card.id, pull.card.image ?? undefined, quality, getLang())} alt={pull.card.name ?? ''} className="bo-face-img" />;
}

/** Une carte du paquet : dos visible, puis retournée. */
function FlipCard({ pull, flipped, onClick }) {
  const tilt = useTilt(14);
  const hit = RARE_SLOTS.has(pull.slot);
  return (
    <button type="button" className={`bo-card holo${flipped ? ' flipped' : ''}${hit ? ' is-hit' : ''}${pull.slot === 'reverse' ? ' is-reverse' : ''}`}
            onClick={onClick} {...tilt} aria-label={flipped ? (pull.card.name ?? '') : t('Retourner la carte')}>
      <span className="bo-inner">
        <span className="bo-back" aria-hidden="true"><span className="ball ball-lg" /><span className="bo-back-name">Dresseur Capital</span></span>
        <span className="bo-front"><CardFace pull={pull} quality={hit ? 'high' : 'low'} /></span>
      </span>
      {hit && flipped && <span className="bo-sparkles" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} />)}</span>}
    </button>
  );
}

export default function BoosterOpening({ analysis, cards, set, packPrice, onClose, onOpen }) {
  const [round, setRound] = useState(0);
  const pulls = useMemo(() => openBooster(analysis, cards), [analysis, cards, round]); // eslint-disable-line react-hooks/exhaustive-deps
  const [stage, setStage] = useState('pack'); // pack | tearing | reveal | summary
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [session, setSession] = useState({ packs: 0, value: 0 });
  const closeRef = useRef(null);
  const { value, best, unpriced } = boosterValue(pulls);

  useEffect(() => {
    closeRef.current?.focus();
    document.body.classList.add('modal-open');
    return () => document.body.classList.remove('modal-open');
  }, []);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const tear = () => { setStage('tearing'); setTimeout(() => setStage('reveal'), 650); };
  const finish = () => { setStage('summary'); setSession((s) => ({ packs: s.packs + 1, value: Math.round((s.value + value) * 100) / 100 })); };
  const next = () => {
    if (!flipped) { setFlipped(true); return; }
    if (index + 1 >= pulls.length) { finish(); return; }
    setIndex((i) => i + 1); setFlipped(false);
  };
  const again = () => { setRound((r) => r + 1); setIndex(0); setFlipped(false); setStage('pack'); };
  const current = pulls[index];
  const upcomingHit = current && RARE_SLOTS.has(current.slot) && !flipped;
  const diff = Math.round((value - packPrice) * 100) / 100;

  return createPortal(
    <div className="bo-overlay" role="dialog" aria-modal="true" aria-label={t('Ouvrir un booster')}>
      <button ref={closeRef} type="button" className="bo-close" onClick={onClose} aria-label={t('Fermer')}>×</button>

      {(stage === 'pack' || stage === 'tearing') && (
        <div className="bo-stage">
          <button type="button" className={`bo-pack${stage === 'tearing' ? ' tearing' : ''}`} onClick={tear} aria-label={t('Déchirer le booster')}>
            <span className="bo-pack-top" aria-hidden="true" />
            <span className="bo-pack-body">
              <Img src={setLogos(set)} alt="" className="bo-pack-logo" />
              <span className="ball ball-lg still" aria-hidden="true" />
              <span className="bo-pack-name">{set.name}</span>
            </span>
          </button>
          <p className="bo-hint">{t('Clique sur le booster pour le déchirer')}</p>
        </div>
      )}

      {stage === 'reveal' && current && (
        <div className="bo-stage">
          <p className="bo-count">{t('Carte {i} sur {n}', { i: index + 1, n: pulls.length })}</p>
          <div className={`bo-slot${upcomingHit ? ' charging' : ''}`}>
            <FlipCard key={index} pull={current} flipped={flipped} onClick={next} />
          </div>
          <p className="bo-hint" aria-live="polite">
            {flipped
              ? <>{current.rarity && <span className="chip">{rarityName(current.rarity)}</span>} {current.price != null ? eur(current.price) : t('prix inconnu')}{current.slot === 'reverse' && ` · ${t('reverse')}`}</>
              : upcomingHit ? t('Oh ? Cette carte brille…') : t('Clique pour retourner la carte')}
          </p>
          <button type="button" className="link small" onClick={finish}>{t('Tout retourner')}</button>
        </div>
      )}

      {stage === 'summary' && (
        <div className="bo-summary">
          <h2>{t('Ton booster {name}', { name: set.name })}</h2>
          <p className="bo-total">
            {t('Valeur : {v}', { v: eur(value) })}
            <span className={diff >= 0 ? 'gain up' : 'gain down'}> {diff >= 0 ? '▲' : '▼'} {t('{d} par rapport au prix du booster ({p})', { d: `${diff >= 0 ? '+' : '−'}${eur(Math.abs(diff))}`, p: eur(packPrice) })}</span>
          </p>
          <div className="bo-grid">
            {pulls.map((p, i) => (
              <button key={i} type="button" className={`bo-mini${p === best && isBig(p) ? ' best' : ''}${p.slot === 'reverse' ? ' is-reverse' : ''}`}
                      onClick={() => onOpen?.(p.card.id)}>
                <CardFace pull={p} />
                <span className="bo-mini-price">{p.price != null ? eur(p.price) : '–'}</span>
              </button>
            ))}
          </div>
          {unpriced > 0 && <p className="muted small">{t('{n} carte(s) sans prix connu (en général quelques centimes).', { n: unpriced })}</p>}
          <p className="muted small">{t('booster.session', { n: session.packs, v: eur(session.value), c: eur(session.packs * packPrice) })}</p>
          <div className="actions">
            <button type="button" className="btn btn-primary" onClick={again}>{t('Ouvrir un autre booster')}</button>
            <button type="button" className="btn" onClick={onClose}>{t('Fermer')}</button>
          </div>
          <p className="muted small">{t('booster.note')}</p>
        </div>
      )}
    </div>,
    document.body,
  );
}

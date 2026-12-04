// Manches du quiz, communes à l'entraînement (corrigé dans le navigateur) et au défi du jour (corrigé par l'API).
import { useEffect, useRef, useState } from 'react';
import { MAX_TRIES, priceToSlider, sliderToPrice } from '../shared/quiz.js';
import { Img, eur } from './components.jsx';
import { getLang, t } from './i18n.js';

const nameOf = (names) => names?.[getLang()] ?? names?.fr ?? '';

function HintLine({ hint }) {
  const lang = getLang();
  if (hint.kind === 'types') {
    return <li>{t('Type : {t}', { t: hint.types.map((ty) => ty[lang] ?? ty.en).join(' / ') })}</li>;
  }
  const name = nameOf(hint.names);
  return <li>{t('Commence par « {l} » ({n} lettres)', { l: name.slice(0, 1).toUpperCase(), n: [...name].length })}</li>;
}

/**
 * Manche « Quel est ce Pokémon ? ».
 * state : { status: 'playing'|'won'|'lost', tries, hints: [], reveal: { id, names } | null, score, wrong }
 */
export function SilhouetteRound({ image, state, busy, onGuess, onHint, onGiveUp, onNext, nextLabel }) {
  const [guess, setGuess] = useState('');
  const inputRef = useRef(null);
  const playing = state.status === 'playing';
  useEffect(() => { setGuess(''); if (playing) inputRef.current?.focus(); }, [image, playing]);
  const submit = (e) => {
    e.preventDefault();
    if (!guess.trim() || busy) return;
    onGuess(guess.trim());
    setGuess('');
  };
  const left = MAX_TRIES - state.tries;
  const lang = getLang();
  const others = state.reveal ? [...new Set(Object.entries(state.reveal.names).filter(([l]) => l !== lang).map(([, n]) => n))]
    .filter((n) => n !== nameOf(state.reveal.names)) : [];

  return (
    <div className="round">
      <div className={`sil-stage${playing ? '' : ' revealed'}${state.status === 'won' ? ' won' : ''}`}>
        <img src={image} alt={playing ? t('Silhouette mystère') : nameOf(state.reveal?.names)} className="sil-img"
             referrerPolicy="no-referrer" draggable="false" onContextMenu={(e) => playing && e.preventDefault()} />
      </div>

      <div className="round-side">
        {playing ? (
          <>
            <h2 className="round-q">{t('Quel est ce Pokémon ?')}</h2>
            <form className="guess" onSubmit={submit}>
              <input ref={inputRef} className={`input${state.wrong ? ' shake' : ''}`} value={guess} onChange={(e) => setGuess(e.target.value)}
                     placeholder={t('Nom du Pokémon (FR, EN ou ES)')} aria-label={t('Nom du Pokémon')} autoComplete="off"
                     autoCapitalize="off" spellCheck="false" key={state.tries} />
              <button type="submit" className="btn btn-primary" disabled={!guess.trim() || busy}>{t('Valider')}</button>
            </form>
            <p className="muted small" aria-live="polite">
              {state.wrong && <strong className="error">{t('Raté ! ')}</strong>}
              {t('{n} essai(s) restant(s)', { n: left })}
            </p>
            {state.hints.length > 0 && <ul className="hints">{state.hints.map((h, i) => <HintLine key={i} hint={h} />)}</ul>}
            <div className="actions">
              <button type="button" className="btn" onClick={onHint} disabled={busy || state.hints.length >= 2}>
                {t('Indice ({n}/2)', { n: state.hints.length })}
              </button>
              <button type="button" className="btn btn-danger" onClick={onGiveUp} disabled={busy}>{t('Je donne ma langue au chat')}</button>
            </div>
            <p className="muted small">{t('100 points sans indice, 60 avec un indice, 30 avec deux.')}</p>
          </>
        ) : (
          <>
            <h2 className="round-q dialog">
              {state.status === 'won'
                ? t("C'est {name} !", { name: nameOf(state.reveal?.names) })
                : t("Raté ! C'était {name}.", { name: nameOf(state.reveal?.names) })}
            </h2>
            {others.length > 0 && <p className="muted">{others.join(' · ')}</p>}
            <p className="round-score">+{state.score} <small>{t('points')}</small></p>
            {onNext && <div className="actions"><button type="button" className="btn btn-primary" onClick={onNext} autoFocus>{nextLabel || t('Pokémon suivant')}</button></div>}
          </>
        )}
      </div>
    </div>
  );
}

/** Manche « Le Juste Prix ». result : null | { score, price, avg30 } */
export function PriceRound({ card, result, busy, onSubmit, onNext, onOpen, nextLabel }) {
  const [pos, setPos] = useState(priceToSlider(50));
  const [typed, setTyped] = useState('');
  useEffect(() => { setPos(priceToSlider(50)); setTyped(''); }, [card.id]);
  const guess = typed ? Number(typed.replace(',', '.')) : sliderToPrice(pos);
  const submit = (e) => { e.preventDefault(); if (guess > 0 && !busy) onSubmit(guess); };

  return (
    <div className="round">
      <div className="price-stage">
        <Img src={card.image} alt={card.name} className="price-card" />
      </div>
      <div className="round-side">
        <h2 className="round-q">{card.name}</h2>
        <p className="muted">{[card.setName, card.rarity].filter(Boolean).join(' · ')}</p>
        {!result ? (
          <form onSubmit={submit} className="price-form">
            <p className="round-q-sub">{t('Combien vaut cette carte sur Cardmarket ?')}</p>
            <output className="price-guess">{eur(guess)}</output>
            <input type="range" min="0" max="1000" value={typed ? priceToSlider(guess || 1) : pos} aria-label={t('Ton estimation')}
                   onChange={(e) => { setPos(Number(e.target.value)); setTyped(''); }} className="range" />
            <div className="range-ends muted small"><span>5 €</span><span>5 000 €</span></div>
            <label className="field">
              <span>{t('ou tape un montant')}</span>
              <span className="money-input">
                <input type="number" inputMode="decimal" min="1" step="any" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="—" />
                <span>€</span>
              </span>
            </label>
            <div className="actions"><button type="submit" className="btn btn-primary" disabled={!(guess > 0) || busy}>{t('Valider mon estimation')}</button></div>
            <p className="muted small">{t('100 points si tu tombes juste, environ 60 à 1,5 fois le prix près, 0 à 3 fois.')}</p>
          </form>
        ) : (
          <>
            <div className="stats price-reveal">
              <div className="stat"><span className="stat-label">{t('Ton estimation')}</span><span className="stat-value">{eur(result.guess)}</span></div>
              <div className="stat"><span className="stat-label">{t('Prix Cardmarket (tendance)')}</span><span className="stat-value price-big">{eur(result.price)}</span></div>
              {result.avg30 > 0 && <div className="stat"><span className="stat-label">{t('Moyenne 30 j')}</span><span className="stat-value">{eur(result.avg30)}</span></div>}
            </div>
            <p className="round-score">+{result.score} <small>{t('points')}</small></p>
            <div className="actions">
              {onNext && <button type="button" className="btn btn-primary" onClick={onNext} autoFocus>{nextLabel || t('Carte suivante')}</button>}
              {onOpen && <button type="button" className="btn" onClick={() => onOpen(card.id)}>{t('Voir la fiche')}</button>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

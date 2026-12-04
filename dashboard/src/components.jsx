import { useState } from 'react';
import { setLogos } from '../shared/images.js';
import { fmtMoney, getLang, locale, t } from './i18n.js';

export const eur = (v) => fmtMoney(v, 'EUR');
export const usd = (v) => fmtMoney(v, 'USD');

/** Variation signée avec flèche : le sens ne repose jamais sur la couleur seule. */
export function Delta({ value, label }) {
  if (value == null) return null;
  const cls = value > 0 ? 'up' : value < 0 ? 'down' : 'flat';
  const arrow = value > 0 ? '▲' : value < 0 ? '▼' : '=';
  return (
    <span className={`delta ${cls}`}>
      {arrow} {value > 0 ? '+' : ''}{value.toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })}{getLang() === 'en' ? '%' : ' %'}{label ? ` ${label}` : ''}
    </span>
  );
}

/** Image avec replis : `src` peut être une liste d'adresses, essayées dans l'ordre jusqu'à ce qu'une charge. */
export function Img({ src, alt, className }) {
  const list = (Array.isArray(src) ? src : [src]).filter(Boolean);
  const key = list.join('|');
  const [state, setState] = useState({ key, i: 0 });
  const i = state.key === key ? state.i : 0;
  if (i >= list.length) return <div className={`${className} img-fallback`} aria-hidden="true">?</div>;
  return <img key={list[i]} src={list[i]} alt={alt} className={className} loading="lazy" referrerPolicy="no-referrer"
              onError={() => setState({ key, i: i + 1 })} />;
}

export function CardTile({ image, name, sub, price, variation, tracked, onClick }) {
  return (
    <button type="button" className="tile" onClick={onClick}>
      <Img src={image} alt="" className="tile-img" />
      <span className="tile-name">{name}</span>
      {sub && <span className="tile-sub">{sub}</span>}
      {(price != null || variation != null) && (
        <span className="tile-price">
          {price != null && <strong>{eur(price)}</strong>}
          <Delta value={variation} />
        </span>
      )}
      {tracked && <span className="badge" title={t("Dans ta watchlist")}>{t('Suivie')}</span>}
    </button>
  );
}

export function SetTile({ set, onClick }) {
  return (
    <button type="button" className="set-tile" onClick={onClick}>
      <Img src={setLogos(set)} alt="" className="set-logo" />
      <span className="tile-name">{set.name}</span>
      <span className="tile-sub">{t('{id} · {n} cartes', { id: set.id, n: set.cardCount?.total ?? '?' })}</span>
    </button>
  );
}

export function Loading({ children = t('Chargement…') }) {
  return <p className="muted state">{children}</p>;
}

export function ErrorMsg({ error }) {
  return <p className="error state">{t('Impossible de joindre TCGdex : {e}', { e: String(error?.message || error) })}</p>;
}

import { useState } from 'react';

export const eur = (v) => (v == null ? '–' : v.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' }));
export const usd = (v) => (v == null ? '–' : v.toLocaleString('fr-FR', { style: 'currency', currency: 'USD' }));

/** Variation signée avec flèche : le sens ne repose jamais sur la couleur seule. */
export function Delta({ value, label }) {
  if (value == null) return null;
  const cls = value > 0 ? 'up' : value < 0 ? 'down' : 'flat';
  const arrow = value > 0 ? '▲' : value < 0 ? '▼' : '=';
  return (
    <span className={`delta ${cls}`}>
      {arrow} {value > 0 ? '+' : ''}{value.toFixed(1).replace('.', ',')} %{label ? ` ${label}` : ''}
    </span>
  );
}

/** Image avec repli propre si elle manque ou ne charge pas. */
export function Img({ src, alt, className }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <div className={`${className} img-fallback`} aria-hidden="true">?</div>;
  return <img src={src} alt={alt} className={className} loading="lazy" onError={() => setFailed(true)} />;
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
      {tracked && <span className="badge" title="Dans ta watchlist">Suivie</span>}
    </button>
  );
}

export function SetTile({ set, onClick }) {
  return (
    <button type="button" className="set-tile" onClick={onClick}>
      <Img src={set.logo ? `${set.logo}.webp` : null} alt="" className="set-logo" />
      <span className="tile-name">{set.name}</span>
      <span className="tile-sub">{set.id} · {set.cardCount?.total ?? '?'} cartes</span>
    </button>
  );
}

export function Loading({ children = 'Chargement…' }) {
  return <p className="muted state">{children}</p>;
}

export function ErrorMsg({ error }) {
  return <p className="error state">Impossible de joindre TCGdex : {String(error?.message || error)}</p>;
}

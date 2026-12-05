import { useEffect, useRef, useState } from 'react';
import { useTilt } from './fx.js';
import { setLogos } from '../shared/images.js';
import { fmtMoney, getLang, locale, t } from './i18n.js';
import { THEMES, setTheme, spriteUrl, useTheme } from './theme.js';
import { useTrainer } from './trainer.js';
import { artwork } from '../shared/pokedex.js';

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
/** pokemontcg.io renvoie une image de dos de carte (640 × 892, en 404) quand il n'a pas encore le scan : ce n'est pas une vraie image. */
export const isPlaceholderScan = (img) => img.src.includes('images.pokemontcg.io') && img.naturalWidth === 640 && img.naturalHeight === 892;

export function Img({ src, alt, className }) {
  const list = (Array.isArray(src) ? src : [src]).filter(Boolean);
  const key = list.join('|');
  const [state, setState] = useState({ key, i: 0 });
  const i = state.key === key ? state.i : 0;
  const next = () => setState({ key, i: i + 1 });
  if (i >= list.length) {
    const card = /tile-img|bo-face-img|chase-img|modal-img|cv-thumb/.test(className ?? '');
    return (
      <div className={`${className} img-fallback${card ? ' card-fallback' : ''}`} aria-hidden="true">
        {card ? <><span className="ball" /><small>{t('Image bientôt disponible')}</small></> : '?'}
      </div>
    );
  }
  return <img key={list[i]} src={list[i]} alt={alt} className={className} loading="lazy" referrerPolicy="no-referrer"
              onError={next} onLoad={(e) => { if (isPlaceholderScan(e.currentTarget)) next(); }} />;
}

export function CardTile({ image, name, sub, price, variation, tracked, owned, missing, picking, edition, onClick }) {
  const tilt = useTilt(8);
  // capture : quand on coche la carte, une Poké Ball tombe, tremble trois fois… et clic !
  const [catching, setCatching] = useState(false);
  const was = useRef(owned);
  useEffect(() => {
    if (owned && was.current === false && picking) {
      setCatching(true);
      const id = setTimeout(() => setCatching(false), 1600);
      was.current = owned;
      return () => clearTimeout(id);
    }
    was.current = owned;
    return undefined;
  }, [owned, picking]);
  return (
    <button type="button" className={`tile holo${picking ? ' picking' : ''}${owned ? ' owned' : ''}${missing ? ' missing' : ''}${catching ? ' catching' : ''}`}
            onClick={onClick} aria-pressed={picking ? Boolean(owned) : undefined} {...tilt}>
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
      {edition?.variant && (edition.variant.includes('1st-edition') || edition.variant.startsWith('shadowless')) && (
        <span className="edition-tag">
          {edition.variant.includes('1st-edition') ? t('1re éd.') : t('variant.shadowless')}{edition.lang ? ` · ${edition.lang.toUpperCase()}` : ''}
        </span>
      )}
      {(owned || picking || missing) && (
        <span className={`caught${owned ? ' on' : ''}`} title={owned ? t('Dans ton classeur') : t('Pas encore attrapée')}>
          <span className="ball" aria-hidden="true" />
        </span>
      )}
      {catching && (
        <span className="capture-fx" aria-hidden="true">
          <span className="ball capture-ball" />
          <span className="capture-stars"><i /><i /><i /><i /><i /></span>
        </span>
      )}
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

/** Chargement : une Poké Ball qui tremble, comme pendant une capture. */
export function Loading({ children = t("La Poké Ball bouge…") }) {
  const trainer = useTrainer();
  return (
    <div className="loader state" role="status">
      {trainer?.pokemon
        ? <img src={artwork(trainer.pokemon)} alt="" className="loader-partner hop" referrerPolicy="no-referrer" />
        : <span className="ball ball-lg" aria-hidden="true" />}
      <p className="dialog">{children}</p>
    </div>
  );
}

/** Interrupteur jour / nuit : Mentali pour le jour, Noctali pour la nuit. */
export function ThemeToggle() {
  const theme = useTheme();
  const [broken, setBroken] = useState({});
  return (
    <div className="themes" role="group" aria-label={t('Thème')}>
      {Object.entries(THEMES).map(([k, th]) => {
        const label = k === 'light' ? t('Mode jour ({p})', { p: th.pokemon }) : t('Mode nuit ({p})', { p: th.pokemon });
        return (
          <button key={k} type="button" className={`theme-${k}${theme === k ? ' on' : ''}`} aria-pressed={theme === k}
                  title={label} aria-label={label} onClick={() => setTheme(k)}>
            {broken[k]
              ? <span aria-hidden="true">{k === 'light' ? '☀' : '☾'}</span>
              : <img src={spriteUrl(th.sprite)} alt="" width="32" height="32" referrerPolicy="no-referrer"
                     onError={() => setBroken((b) => ({ ...b, [k]: true }))} />}
          </button>
        );
      })}
    </div>
  );
}

// Couleurs des types d'énergie du JCC (noms renvoyés par TCGdex en FR, EN ou ES).
const TYPE_SLUG = {
  grass: ['Plante', 'Grass', 'Planta'], fire: ['Feu', 'Fire', 'Fuego'], water: ['Eau', 'Water', 'Agua'],
  lightning: ['Électrique', 'Lightning', 'Rayo'], psychic: ['Psy', 'Psychic', 'Psíquico'], fighting: ['Combat', 'Fighting', 'Lucha'],
  darkness: ['Obscurité', 'Darkness', 'Oscura'], metal: ['Métal', 'Metal', 'Metálica'], dragon: ['Dragon', 'Dragón'],
  colorless: ['Incolore', 'Colorless', 'Incolora'], fairy: ['Fée', 'Fairy', 'Hada'],
};
const SLUG_OF = new Map(Object.entries(TYPE_SLUG).flatMap(([k, names]) => names.map((n) => [n, k])));
export const typeClass = (name) => `chip type-chip type-${SLUG_OF.get(name) || 'other'}`;

export function ErrorMsg({ error }) {
  return <p className="error state">{t("Le Pokédex ne répond plus (TCGdex) : {e}", { e: String(error?.message || error) })}</p>;
}

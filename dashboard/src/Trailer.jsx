// Vidéo de présentation (54 s) : bouton dans l'en-tête, carte sur l'accueil pour les visiteurs non connectés.
// La vidéo n'est téléchargée qu'au clic (preload="none"), pour ne pas alourdir le site.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { t, useLang } from './i18n.js';

const BASE = import.meta.env.BASE_URL;
const SRC = `${BASE}trailer.mp4`;
const POSTER = `${BASE}trailer-poster.jpg`;
const KEY = 'pokeinvest.trailer.hidden';

export function TrailerModal({ onClose }) {
  useLang();
  const closeRef = useRef(null);
  useEffect(() => {
    closeRef.current?.focus();
    document.body.classList.add('modal-open');
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.classList.remove('modal-open'); window.removeEventListener('keydown', onKey); };
  }, [onClose]);
  return createPortal(
    <div className="modal-backdrop trailer-backdrop" role="dialog" aria-modal="true" aria-label={t('Présentation de Dresseur Capital')}
         onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="trailer-box">
        <button ref={closeRef} type="button" className="trailer-close" onClick={onClose} aria-label={t('Fermer')}>×</button>
        <video className="trailer-video" src={SRC} poster={POSTER} controls autoPlay playsInline preload="none" />
        <p className="muted small trailer-note">{t('Démo avec un compte fictif : les cartes du classeur et les prix gradés sont des exemples, les prix du marché sont réels.')}</p>
      </div>
    </div>,
    document.body,
  );
}

/** Bouton ▶ de l'en-tête. */
export function TrailerButton() {
  useLang();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="help-btn" onClick={() => setOpen(true)} title={t('Voir la présentation (1 min)')} aria-label={t('Voir la présentation (1 min)')}>▶</button>
      {open && <TrailerModal onClose={() => setOpen(false)} />}
    </>
  );
}

/** Carte d'accueil pour les visiteurs non connectés (masquable). */
export function TrailerCard() {
  useLang();
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } });
  if (hidden) return null;
  const hide = () => { try { localStorage.setItem(KEY, '1'); } catch { /* navigation privée */ } setHidden(true); };
  return (
    <aside className="trailer-card card-box">
      <button type="button" className="trailer-thumb" onClick={() => setOpen(true)} aria-label={t('Voir la présentation (1 min)')}>
        <img src={POSTER} alt="" loading="lazy" />
        <span className="trailer-play" aria-hidden="true">▶</span>
      </button>
      <div className="trailer-text">
        <p className="trailer-title">{t('Découvre Dresseur Capital en 1 minute')}</p>
        <p className="muted small">{t('Ton classeur, la valeur de tes cartes, les cartes japonaises, le grading, les boosters virtuels… présentés par Dracaufeu.')}</p>
        <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}>{t('▶ Voir la présentation')}</button>
      </div>
      <button type="button" className="lore-close" onClick={hide} aria-label={t('Masquer')} title={t('Masquer')}>×</button>
      {open && <TrailerModal onClose={() => setOpen(false)} />}
    </aside>
  );
}

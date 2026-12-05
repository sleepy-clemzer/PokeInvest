// Effets visuels façon cartes Pokémon : inclinaison holographique, capture, célébration.
import { useCallback, useRef } from 'react';

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Inclinaison holographique : la carte suit le pointeur (souris ou doigt) avec un reflet arc-en-ciel.
 * Renvoie les props à poser sur l'élément (className « holo » à ajouter soi-même).
 */
export function useTilt(max = 12) {
  const raf = useRef(0);
  const set = (el, x, y, on) => {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      el.style.setProperty('--rx', `${(0.5 - y) * max}deg`);
      el.style.setProperty('--ry', `${(x - 0.5) * max}deg`);
      el.style.setProperty('--mx', `${x * 100}%`);
      el.style.setProperty('--my', `${y * 100}%`);
      el.classList.toggle('holo-on', on);
    });
  };
  const onPointerMove = useCallback((e) => {
    if (reduced() || e.pointerType === 'touch' && e.buttons === 0) return;
    const r = e.currentTarget.getBoundingClientRect();
    set(e.currentTarget, Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)), true);
  }, [max]); // eslint-disable-line react-hooks/exhaustive-deps
  const onPointerLeave = useCallback((e) => set(e.currentTarget, 0.5, 0.5, false), [max]); // eslint-disable-line react-hooks/exhaustive-deps
  return { onPointerMove, onPointerLeave, onPointerCancel: onPointerLeave };
}

/** Fête une extension complétée (écran de célébration, Pokémon partenaire). */
export const celebrate = (detail) => window.dispatchEvent(new CustomEvent('pi:celebrate', { detail }));

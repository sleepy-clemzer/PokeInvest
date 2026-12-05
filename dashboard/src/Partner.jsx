// Pokémon partenaire : ton Pokémon préféré t'accompagne en bas de l'écran, sautille et te parle quand tu cliques dessus.
import { useEffect, useRef, useState } from 'react';
import { artwork, nameIn, pokemonById } from '../shared/pokedex.js';
import { getLang, t, useLang } from './i18n.js';
import { useTrainer } from './trainer.js';

const KEY = 'pokeinvest.partner.hidden';
const animated = (id) => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/showdown/${id}.gif`;
const LINES = ['partner.hello', 'partner.daily', 'partner.binder', 'partner.holo', 'partner.release', 'partner.focus', 'partner.mood'];

export default function Partner() {
  useLang();
  const trainer = useTrainer();
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } });
  const [line, setLine] = useState(null);
  const [art, setArt] = useState(false);
  const timer = useRef(0);
  const p = pokemonById(trainer?.pokemon);

  const say = (key, ms = 5000) => {
    setLine(key);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setLine(null), ms);
  };
  useEffect(() => {
    const onCelebrate = () => say('partner.bravo', 6000);
    window.addEventListener('pi:celebrate', onCelebrate);
    return () => { window.removeEventListener('pi:celebrate', onCelebrate); clearTimeout(timer.current); };
  }, []);
  useEffect(() => setArt(false), [trainer?.pokemon]);

  if (!p) return null;
  const name = nameIn(p, getLang());
  const toggle = (h) => { setHidden(h); setLine(null); try { localStorage.setItem(KEY, h ? '1' : '0'); } catch { /* navigation privée */ } };

  if (hidden) {
    return (
      <div className="partner">
        <button type="button" className="partner-btn partner-min" onClick={() => toggle(false)} title={t('Faire revenir {name}', { name })}
                aria-label={t('Faire revenir {name}', { name })}>
          <span className="ball" aria-hidden="true" />
        </button>
      </div>
    );
  }
  return (
    <div className={`partner${line ? ' talking' : ''}`}>
      {line && <p className="partner-bubble" role="status">{t(line, { name })}</p>}
      <button type="button" className="partner-btn" onClick={() => say(LINES[Math.floor(Math.random() * LINES.length)])}
              aria-label={t('Parler à {name}', { name })} title={t('Parler à {name}', { name })}>
        <img src={art ? artwork(p.id) : animated(p.id)} alt="" className={`partner-sprite${art ? ' art' : ''}`}
             referrerPolicy="no-referrer" onError={() => setArt(true)} />
      </button>
      <button type="button" className="partner-hide" onClick={() => toggle(true)} aria-label={t('Ranger {name} dans sa Poké Ball', { name })}
              title={t('Ranger {name} dans sa Poké Ball', { name })}>×</button>
    </div>
  );
}

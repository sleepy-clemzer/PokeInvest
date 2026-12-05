// Écran de fête quand une extension (ou un Focus Pokémon) est complétée.
import { useEffect, useState } from 'react';
import { t } from './i18n.js';

const COLORS = ['#ec4647', '#ffffff', '#1b1b22', '#ffd84a', '#6fb0f2', '#7cc48b'];

export default function Celebrate() {
  const [party, setParty] = useState(null);
  useEffect(() => {
    let id = 0;
    const on = (e) => {
      setParty({ ...e.detail, key: Date.now() });
      clearTimeout(id);
      id = setTimeout(() => setParty(null), 4000);
    };
    window.addEventListener('pi:celebrate', on);
    return () => { window.removeEventListener('pi:celebrate', on); clearTimeout(id); };
  }, []);
  if (!party) return null;
  return (
    <div className="celebrate" key={party.key} onClick={() => setParty(null)} role="presentation">
      {Array.from({ length: 60 }, (_, i) => (
        <span key={i} className="confetti" style={{
          left: `${(i * 37) % 100}%`, background: COLORS[i % COLORS.length],
          animationDuration: `${2.2 + ((i * 7) % 10) / 6}s`, animationDelay: `${((i * 13) % 10) / 12}s`,
        }} />
      ))}
      <div className="celebrate-box" role="alert">
        <span className="ball ball-lg" aria-hidden="true" />
        <h2>{t('Félicitations !')}</h2>
        <p>{t('Tu as complété {name} !', { name: party.name })}</p>
      </div>
    </div>
  );
}

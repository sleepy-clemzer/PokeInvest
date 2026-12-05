// Calendrier des sorties : prochaines extensions (compte à rebours, étapes, agenda) et dernières sorties.
import { useEffect, useState } from 'react';
import { getSet, listSets } from './tcgdex.js';
import { setLogos } from '../shared/images.js';
import { milestones, releaseName, toIcs, upcoming } from '../shared/releases.js';
import { parisDate } from '../shared/quiz.js';
import { artwork } from '../shared/pokedex.js';
import { Img } from './components.jsx';
import { PushToggle } from './push.jsx';
import { fmtDate, getLang, t, useLang } from './i18n.js';

const LONG = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' };

function downloadIcs(r) {
  const blob = new Blob([toIcs(r, getLang(), window.location.origin)], { type: 'text/calendar;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${r.id}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const countdown = (days) => (days === 0 ? t('Aujourd’hui !') : days === 1 ? t('Demain !') : t('Dans {n} jours', { n: days }));

function Release({ r, big, loggedIn }) {
  const lang = getLang();
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
  return (
    <article className={`release card-box${big ? ' big' : ''}`}>
      {r.pokemon && <img src={artwork(r.pokemon)} alt="" className="release-art" referrerPolicy="no-referrer" />}
      <div className="release-body">
        <p className="release-count">{countdown(r.days)}</p>
        <h3>{releaseName(r, lang)}</h3>
        <p className="muted small">{r.serie} · {t('en boutique le {d}', { d: fmtDate(r.date, LONG) })}</p>
        {(r.highlight?.[lang] || r.highlight?.en) && <p>{r.highlight[lang] || r.highlight.en}</p>}
        <ol className="milestones">
          {milestones(r).map((m) => (
            <li key={m.kind} className={m.date <= parisDate() ? 'done' : ''}>
              <strong>{fmtDate(m.date, { day: 'numeric', month: 'short' })}</strong> {t(`release.${m.kind}`)}
            </li>
          ))}
        </ol>
        <div className="actions">
          <button type="button" className="btn small-btn" onClick={() => downloadIcs(r)}>{t('Ajouter à mon agenda')}</button>
        </div>
        {big && (
          <div className="release-remind">
            <p className="small muted">{t('release.remind')}</p>
            {loggedIn ? <PushToggle /> : <p className="small muted">{t('Connecte-toi pour activer les notifications.')}</p>}
          </div>
        )}
        <p className="small muted">{t('Sources :')} {r.sources.map((u, i) => (
          <span key={u}>{i > 0 && ' · '}<a href={u} target="_blank" rel="noreferrer">{host(u)}</a></span>
        ))}</p>
      </div>
    </article>
  );
}

export default function CalendarView({ backend, onOpenSet }) {
  useLang();
  const next = upcoming(parisDate());
  const [recent, setRecent] = useState(null);
  useEffect(() => {
    let alive = true;
    listSets()
      .then((sets) => Promise.all(sets.slice(0, 4).map((s) => getSet(s.id).catch(() => null))))
      .then((list) => alive && setRecent(list.filter(Boolean)))
      .catch(() => alive && setRecent([]));
    return () => { alive = false; };
  }, []);

  return (
    <section className="calendar">
      <h2>{t('Calendrier des sorties')}</h2>
      <p className="muted">{t('calendar.intro')}</p>
      {next.length === 0 && <p className="muted state">{t('Aucune sortie annoncée pour l’instant.')}</p>}
      {next.map((r, i) => <Release key={r.id} r={r} big={i === 0} loggedIn={backend?.loggedIn} />)}

      <h3>{t('Dernières sorties')}</h3>
      {!recent && <p className="muted small">{t('Chargement…')}</p>}
      <div className="recent-sets">
        {recent?.map((s) => (
          <button key={s.id} type="button" className="recent-set card-box" onClick={() => onOpenSet(s.id)}>
            <Img src={setLogos(s)} alt="" className="recent-logo" />
            <span className="tile-name">{s.name}</span>
            {s.releaseDate && <span className="tile-sub">{fmtDate(s.releaseDate, { day: 'numeric', month: 'long', year: 'numeric' })}</span>}
          </button>
        ))}
      </div>
    </section>
  );
}

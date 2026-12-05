// Échanges entre potes et profil de dresseur public (badges).
import { useEffect, useState } from 'react';
import { BADGES } from '../shared/badges.js';
import { artwork } from '../shared/pokedex.js';
import { typeBySlug } from '../shared/trainer.js';
import { LOGIN_URL, trainerApi } from './api.js';
import { ErrorMsg, Img, Loading, eur } from './components.jsx';
import { PushToggle } from './push.jsx';
import { fmtDate, fmtInt, getLang, t } from './i18n.js';

function Avatar({ user, size = 36 }) {
  if (user.pokemon) return <img src={artwork(user.pokemon)} alt="" className="avatar partner" width={size} height={size} referrerPolicy="no-referrer" />;
  if (user.avatar) return <img src={user.avatar} alt="" className="avatar" width={size} height={size} />;
  return <span className="avatar ph" aria-hidden="true" />;
}

function MiniCard({ c, onOpen, onRemove }) {
  return (
    <li className="mini-card">
      <button type="button" className="mini-card-open" onClick={() => onOpen(c.card)}>
        {c.image ? <Img src={[c.image]} alt="" className="mini-thumb" /> : <span className="mini-thumb ph" />}
        <span className="mini-name">
          <strong>{c.name}</strong>
          <span className="muted small">{c.card}{c.price ? ` · ${eur(c.price)}` : ''}</span>
        </span>
      </button>
      {onRemove && <button type="button" className="link small" onClick={() => onRemove(c.card)} aria-label={t('Retirer {name}', { name: c.name })}>✕</button>}
    </li>
  );
}

/* ---------- Onglet Échanges ---------- */

export function TradesView({ backend, onOpen, onProfile }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const load = () => trainerApi.trades().then(setData).catch(setError);
  useEffect(() => { if (backend.loggedIn) load(); }, [backend.loggedIn]);

  if (backend.mode !== 'api' || !backend.loggedIn) {
    return (
      <div className="gate card-box">
        <h2>{t('Échanges entre dresseurs')}</h2>
        <p className="muted">{t('Indique tes doubles et les cartes que tu cherches : le site repère les échanges possibles avec tes potes.')}</p>
        {backend.mode === 'api' && <a className="btn btn-discord" href={LOGIN_URL}>{t('Se connecter avec Discord')}</a>}
      </div>
    );
  }
  if (error) return <ErrorMsg error={error} />;
  if (!data) return <Loading>{t('On cherche des échanges…')}</Loading>;

  const remove = (kind) => async (card) => { await trainerApi.trade({ card, kind, on: false }); load(); };
  const empty = !data.mine.doubles.length && !data.mine.wanted.length;

  return (
    <div className="trades">
      <p className="muted">{t('Pour ajouter une carte, ouvre sa fiche (recherche, collections ou watchlist) et clique sur « J’en ai un double » ou « Je la cherche ».')}</p>

      <section className="card-box">
        <h2>{t('Échanges possibles')}</h2>
        {data.matches.length === 0 ? (
          <p className="dialog">{empty
            ? t('Commence par ajouter tes doubles et les cartes que tu cherches : les échanges apparaîtront ici.')
            : t('Pas encore d’échange possible. Plus tes potes remplissent leurs listes, plus il y aura de chances !')}</p>
        ) : (
          <div className="matches">
            {data.matches.map((m) => {
              const diff = m.valueGet - m.valueGive;
              return (
                <article key={m.user.id} className={`match${m.mutual ? ' mutual' : ''}`}>
                  <header className="match-head">
                    <button type="button" className="match-user" onClick={() => onProfile(m.user.id)}>
                      <Avatar user={m.user} />
                      <strong>{m.user.name}</strong>
                    </button>
                    <span className={`match-tag${m.mutual ? ' on' : ''}`}>{m.mutual ? t('Échange possible !') : t('Échange à compléter')}</span>
                  </header>
                  <div className="match-cols">
                    <div>
                      <p className="match-label">{t('Tu donnes (ton double, il la cherche)')}</p>
                      {m.give.length ? <ul className="mini-list">{m.give.map((c) => <MiniCard key={c.card} c={c} onOpen={onOpen} />)}</ul>
                        : <p className="muted small">{t('Aucune de ses recherches dans tes doubles.')}</p>}
                    </div>
                    <div>
                      <p className="match-label">{t('Tu reçois (son double, tu la cherches)')}</p>
                      {m.get.length ? <ul className="mini-list">{m.get.map((c) => <MiniCard key={c.card} c={c} onOpen={onOpen} />)}</ul>
                        : <p className="muted small">{t('Aucun de ses doubles dans tes recherches.')}</p>}
                    </div>
                  </div>
                  {m.mutual && (m.valueGive > 0 || m.valueGet > 0) && (
                    <p className="match-balance">
                      {t('Valeur : tu donnes {a}, tu reçois {b}', { a: eur(m.valueGive), b: eur(m.valueGet) })}
                      {Math.abs(diff) >= 1 && <> · {diff > 0 ? t('à ton avantage de {v}', { v: eur(diff) }) : t('à son avantage de {v}', { v: eur(-diff) })}</>}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <div className="trade-lists">
        <section className="card-box">
          <h2>{t('Mes doubles ({n})', { n: data.mine.doubles.length })}</h2>
          {data.mine.doubles.length ? <ul className="mini-list">{data.mine.doubles.map((c) => <MiniCard key={c.card} c={c} onOpen={onOpen} onRemove={remove('double')} />)}</ul>
            : <p className="muted small">{t('Aucun double pour l’instant.')}</p>}
        </section>
        <section className="card-box">
          <h2>{t('Je cherche ({n})', { n: data.mine.wanted.length })}</h2>
          {data.mine.wanted.length ? <ul className="mini-list">{data.mine.wanted.map((c) => <MiniCard key={c.card} c={c} onOpen={onOpen} onRemove={remove('wanted')} />)}</ul>
            : <p className="muted small">{t('Aucune recherche pour l’instant.')}</p>}
        </section>
      </div>
    </div>
  );
}

/* ---------- Profil de dresseur ---------- */

export function BadgeCase({ badges }) {
  return (
    <ul className="badges">
      {BADGES.map((b) => {
        const earned = badges.find((x) => x.id === b.id)?.earned;
        return (
          <li key={b.id} className={`badge-item${earned ? ' earned' : ''}`} title={t(`badge.${b.id}.how`)}>
            <span className="badge-medal" style={{ '--b': b.color }} aria-hidden="true">{b.emoji}</span>
            <span className="badge-name">{t(`badge.${b.id}`)}</span>
            <span className="badge-how muted small">{earned ? t('Obtenu') : t(`badge.${b.id}.how`)}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function TrainerProfile({ id, onClose, onEdit, onLogout }) {
  const [p, setP] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    setP(null); setError(null);
    trainerApi.profile(id).then(setP).catch(setError);
  }, [id]);
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const ty = p?.trainer ? typeBySlug(p.trainer.type) : null;
  const earned = p ? p.badges.filter((b) => b.earned).length : 0;
  const toggleValue = async () => {
    const r = await trainerApi.settings({ showValue: !p.showValue });
    setP({ ...p, showValue: r.showValue });
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal profile" role="dialog" aria-modal="true" aria-label={t('Profil de dresseur')}>
        <button type="button" className="modal-close" onClick={onClose} aria-label={t('Fermer')}>×</button>
        {error && <ErrorMsg error={error} />}
        {!p && !error && <Loading>{t('Le Pokédex ouvre la carte de dresseur…')}</Loading>}
        {p && (
          <>
            <header className="profile-head" style={ty ? { '--c': ty.color, '--ci': ty.ink } : undefined}>
              {p.trainer?.pokemon ? <img src={artwork(p.trainer.pokemon)} alt="" className="profile-partner" referrerPolicy="no-referrer" />
                : p.avatar ? <img src={p.avatar} alt="" className="profile-partner round" /> : <span className="ball ball-lg" aria-hidden="true" />}
              <div>
                <p className="muted small">{t('Carte de dresseur')}</p>
                <h2>{p.name}</h2>
                <p className="profile-meta">
                  {ty && <span className="type-pick on static">{ty.names[getLang()]}</span>}
                  <span className="muted small">{t('Dresseur depuis le {d}', { d: fmtDate(p.since?.slice(0, 10)) })}</span>
                </p>
              </div>
            </header>

            <h3>{t('Badges d’arène ({n}/{m})', { n: earned, m: p.badges.length })}</h3>
            <BadgeCase badges={p.badges} />

            <div className="stats">
              <div className="stat"><span className="stat-label">{t('Classeur')}</span><span className="stat-value">{t('{n} carte(s)', { n: fmtInt(p.binder.cards) })}</span></div>
              <div className="stat"><span className="stat-label">{t('Extensions complètes')}</span><span className="stat-value">{fmtInt(p.binder.complete)} / {fmtInt(p.binder.sets)}</span></div>
              {p.binder.value != null && <div className="stat"><span className="stat-label">{t('Valeur de la collection')}</span><span className="stat-value">{eur(p.binder.value)}</span></div>}
              <div className="stat"><span className="stat-label">{t('Défis du jour')}</span><span className="stat-value">{fmtInt(p.quiz.games)}{p.quiz.streak > 1 ? ` · 🔥 ${p.quiz.streak}` : ''}</span></div>
              <div className="stat"><span className="stat-label">{t('Meilleur défi')}</span><span className="stat-value">{fmtInt(p.quiz.best)} / 1000</span></div>
              <div className="stat"><span className="stat-label">{t('Doubles · recherches')}</span><span className="stat-value">{fmtInt(p.doubles)} · {fmtInt(p.wanted)}</span></div>
            </div>

            {p.me && (
              <div className="profile-me">
                <label className="check">
                  <input type="checkbox" checked={p.showValue} onChange={toggleValue} />
                  {t('Montrer la valeur de ma collection aux autres dresseurs')}
                </label>
                <PushToggle />
                <div className="actions">
                  <button type="button" className="btn" onClick={onEdit}>{t('Changer de type ou de Pokémon')}</button>
                  {onLogout && <button type="button" className="btn btn-danger" onClick={onLogout}>{t('Se déconnecter')}</button>}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

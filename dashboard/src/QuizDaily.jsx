import { useCallback, useEffect, useState } from 'react';
import { scoreEmoji } from '../shared/quiz.js';
import { artwork } from '../shared/pokedex.js';
import { cardImages } from '../shared/images.js';
import { LOGIN_URL, quizApi } from './api.js';
import { Loading } from './components.jsx';
import { PriceRound, SilhouetteRound } from './QuizRounds.jsx';
import { fmtInt, t } from './i18n.js';

const isDone = (q) => (q.kind === 'price' ? !!q.result : q.state.status !== 'playing');
const scoreOf = (q) => (q.kind === 'price' ? q.result?.score : q.state.score) ?? 0;

export default function DailyQuiz({ backend, onOpen, onProfile }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [view, setView] = useState(0);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState(null);

  useEffect(() => {
    if (backend.mode !== 'api' || !backend.loggedIn) return;
    quizApi.daily()
      .then((d) => { setData(d); const i = d.questions.findIndex((q) => !isDone(q)); setView(i < 0 ? d.questions.length : i); })
      .catch(setError);
  }, [backend.mode, backend.loggedIn]);

  const play = useCallback(async (body) => {
    setBusy(true); setFlash(null);
    try {
      const r = await quizApi.play(body);
      setData((d) => ({
        ...d, total: r.total, done: r.done, share: r.share, streak: r.streak ?? d.streak,
        questions: d.questions.map((q, i) => (i === body.index ? r.question : q)),
      }));
    } catch (e) { setFlash(e.message); } finally { setBusy(false); }
  }, []);

  if (backend.mode !== 'api') return <p className="muted state">{t('Le défi du jour a besoin du serveur Dresseur Capital (mode en ligne).')}</p>;
  if (!backend.loggedIn) {
    return (
      <div className="gate card-box">
        <h2>{t('Connecte-toi pour relever le défi')}</h2>
        <p className="muted">{t('Une partie par jour et par Dresseur : il faut un compte pour compter les points et apparaître au classement.')}</p>
        <a className="btn btn-discord" href={LOGIN_URL}>{t('Se connecter avec Discord')}</a>
      </div>
    );
  }
  if (error) return <p className="error state">{t('Défi indisponible : {e}', { e: error.message })}</p>;
  if (!data) return <Loading>{t('Le Professeur prépare les questions…')}</Loading>;

  const n = data.questions.length;
  const q = data.questions[view];
  const nextUnfinished = () => {
    const i = data.questions.findIndex((x, k) => k > view && !isDone(x));
    const j = i >= 0 ? i : data.questions.findIndex((x) => !isDone(x));
    setView(j >= 0 ? j : n);
  };
  const lastOne = data.questions.filter((x) => !isDone(x)).length === 0;

  return (
    <div className="daily">
      <div className="daily-head">
        <span className="daily-num">{t('Défi n° {n}', { n: data.number })}</span>
        <ol className="dots" aria-label={t('Progression')}>
          {data.questions.map((x, i) => (
            <li key={i} className={i === view ? 'current' : ''} title={x.kind === 'price' ? t('Le Juste Prix') : t('Quel est ce Pokémon ?')}>
              {isDone(x) ? scoreEmoji(scoreOf(x)) : x.kind === 'price' ? '💶' : '❔'}
            </li>
          ))}
        </ol>
        <span className="daily-total">{t('{s} / {m} points', { s: fmtInt(data.total), m: fmtInt(data.max) })}</span>
      </div>
      {flash && <p className="hint error">{flash}</p>}

      {view >= n || !q ? (
        <DailyResult data={data} onProfile={onProfile} />
      ) : q.kind === 'silhouette' ? (
        <SilhouetteRound image={q.image} state={q.state} busy={busy}
                         onGuess={(guess) => play({ index: q.index, action: 'guess', guess })}
                         onHint={() => play({ index: q.index, action: 'hint' })}
                         onGiveUp={() => play({ index: q.index, action: 'giveup' })}
                         onNext={nextUnfinished} nextLabel={lastOne ? t('Voir mon résultat') : t('Question suivante')} />
      ) : (
        <PriceRound card={{ ...q.card, image: cardImages(q.card.id, q.card.image) }} result={q.result} busy={busy}
                    onSubmit={(price) => play({ index: q.index, action: 'price', price })} onOpen={onOpen}
                    onNext={nextUnfinished} nextLabel={lastOne ? t('Voir mon résultat') : t('Question suivante')} />
      )}
    </div>
  );
}

function DailyResult({ data, onProfile }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(data.share); setCopied(true); } catch { setCopied(false); }
  };
  return (
    <div className="daily-result card-box">
      <span className="ball ball-lg still" aria-hidden="true" />
      <h2>{data.total >= 800 ? t('Maître Pokémon !') : data.total >= 500 ? t('Beau travail, Dresseur !') : t('Continue de t’entraîner !')}</h2>
      <p className="price-big">{t('{s} / {m} points', { s: fmtInt(data.total), m: fmtInt(data.max) })}</p>
      {data.streak > 0 && <p>{t('🔥 Série : {n} jour(s) d’affilée', { n: data.streak })}</p>}
      {data.share && (
        <>
          <pre className="share">{data.share}</pre>
          <button type="button" className="btn btn-primary" onClick={copy}>{copied ? t('Copié !') : t('Copier pour Discord')}</button>
        </>
      )}
      <p className="muted small">{t('Nouveau défi demain à minuit (heure de Paris).')}</p>
      <Leaderboard backend={{ mode: 'api' }} initial="day" onProfile={onProfile} />
    </div>
  );
}

const PERIODS = { day: "Aujourd'hui", week: 'Cette semaine', all: 'Depuis le début' };

export function Leaderboard({ backend, initial = 'week', onProfile }) {
  const [period, setPeriod] = useState(initial);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (backend.mode !== 'api') return;
    let alive = true;
    setData(null); setError(null);
    quizApi.leaderboard(period).then((d) => alive && setData(d)).catch((e) => alive && setError(e));
    return () => { alive = false; };
  }, [period, backend.mode]);

  return (
    <section className="card-box leaderboard">
      <div className="lb-head">
        <h2>{t('Classement des Dresseurs')}</h2>
        <div className="segmented" role="group" aria-label={t('Période')}>
          {Object.entries(PERIODS).map(([k, l]) => (
            <button key={k} type="button" className={period === k ? 'on' : ''} aria-pressed={period === k} onClick={() => setPeriod(k)}>{t(l)}</button>
          ))}
        </div>
      </div>
      {error ? <p className="error">{error.message}</p>
        : !data ? <Loading />
          : data.rows.length === 0 ? <p className="muted">{t('Personne n’a encore terminé de défi sur cette période. À toi de jouer !')}</p>
            : (
              <ol className="lb">
                {data.rows.map((r) => (
                  <li key={r.rank} className={r.me ? 'me' : ''}>
                    <span className="lb-rank">{r.rank === 1 ? '🥇' : r.rank === 2 ? '🥈' : r.rank === 3 ? '🥉' : r.rank}</span>
                    {r.pokemon ? <img src={artwork(r.pokemon)} alt="" className="avatar partner" referrerPolicy="no-referrer" />
                      : r.avatar ? <img src={r.avatar} alt="" className="avatar" /> : <span className="avatar ph" aria-hidden="true" />}
                    {onProfile ? <button type="button" className="lb-name link" onClick={() => onProfile(r.id)}>{r.name}</button>
                      : <span className="lb-name">{r.name}</span>}
                    <span className="lb-streak" title={r.streak > 1 ? t('Série en cours') : undefined}>{r.streak > 1 ? `🔥 ${r.streak}` : ''}</span>
                    <span className="lb-games muted small">{t('{n} partie(s)', { n: r.games })}</span>
                    <span className="lb-score">{fmtInt(r.score)}</span>
                  </li>
                ))}
              </ol>
            )}
    </section>
  );
}

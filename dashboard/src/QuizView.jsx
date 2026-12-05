import { useCallback, useEffect, useMemo, useState } from 'react';
import { ALL_IDS, GENERATIONS, POKEMON, allNames, artwork, typeTriple } from '../shared/pokedex.js';
import { MAX_TRIES, nameMatches, playableCards, priceScore, silhouetteScore } from '../shared/quiz.js';
import { cardImages } from '../shared/images.js';
import { loadMarket } from './loader.js';
import { Loading } from './components.jsx';
import { PriceRound, SilhouetteRound } from './QuizRounds.jsx';
import { t } from './i18n.js';
import DailyQuiz, { Leaderboard } from './QuizDaily.jsx';

const randomOf = (arr, not) => {
  if (arr.length < 2) return arr[0];
  let x;
  do x = arr[Math.floor(Math.random() * arr.length)]; while (x === not);
  return x;
};

export default function QuizView({ mode, backend, onOpen, onProfile, initialGame }) {
  const [game, setGame] = useState(['daily', 'silhouette', 'price'].includes(initialGame) ? initialGame : null);
  const back = () => setGame(null);

  if (game === 'silhouette') return <Training title={t('Quel est ce Pokémon ?')} onBack={back}><SilhouetteTraining /></Training>;
  if (game === 'price') return <Training title={t('Le Juste Prix')} onBack={back}><PriceTraining mode={mode} onOpen={onOpen} /></Training>;
  if (game === 'daily') return <Training title={t('Défi du jour')} onBack={back}><DailyQuiz backend={backend} onOpen={onOpen} onProfile={backend.loggedIn ? onProfile : null} /></Training>;

  return (
    <div className="quiz-hub">
      <div className="quiz-tiles">
        <button type="button" className="quiz-tile daily" onClick={() => setGame('daily')}>
          <span className="quiz-icon" aria-hidden="true"><img src={artwork(25)} alt="" referrerPolicy="no-referrer" /></span>
          <strong>{t('Défi du jour')}</strong>
          <span className="muted small">{t('10 questions, les mêmes pour tout le monde. Une partie par jour, classement entre Dresseurs.')}</span>
        </button>
        <button type="button" className="quiz-tile" onClick={() => setGame('silhouette')}>
          <span className="quiz-sil" aria-hidden="true"><img src={artwork(197)} alt="" referrerPolicy="no-referrer" /></span>
          <strong>{t('Quel est ce Pokémon ?')}</strong>
          <span className="muted small">{t('Devine le Pokémon à partir de sa silhouette. Entraînement illimité, sans compte.')}</span>
        </button>
        <button type="button" className="quiz-tile" onClick={() => setGame('price')}>
          <span className="quiz-icon" aria-hidden="true"><img src={artwork(52)} alt="" referrerPolicy="no-referrer" /></span>
          <strong>{t('Le Juste Prix')}</strong>
          <span className="muted small">{t('Estime le prix Cardmarket des cartes du marché. Parfait pour apprendre à jauger.')}</span>
        </button>
      </div>
      {backend.mode === 'api' && <Leaderboard backend={backend} onProfile={backend.loggedIn ? onProfile : null} />}
    </div>
  );
}

function Training({ title, onBack, children }) {
  return (
    <div className="quiz">
      <button type="button" className="link back" onClick={onBack}>{t('← Tous les jeux')}</button>
      <h2 className="quiz-title">{title}</h2>
      {children}
    </div>
  );
}

function SessionBar({ score, played, streak }) {
  return (
    <div className="summary">
      <span>{t('{s} points en {n} manche(s)', { s: score, n: played })}</span>
      {streak > 1 && <span>{t('🔥 {n} bonnes réponses d’affilée', { n: streak })}</span>}
    </div>
  );
}

/* ---------- Entraînement : silhouettes ---------- */

const FRESH = { status: 'playing', tries: 0, hints: [], reveal: null, score: 0, wrong: false };

function SilhouetteTraining() {
  const [gens, setGens] = useState([]); // vide = toutes
  const pool = useMemo(() => (gens.length ? POKEMON.filter((p) => gens.includes(p.generation)).map((p) => p.id) : ALL_IDS), [gens]);
  const [id, setId] = useState(() => randomOf(ALL_IDS));
  const [state, setState] = useState(FRESH);
  const [session, setSession] = useState({ score: 0, played: 0, streak: 0 });
  const p = POKEMON[id - 1];

  const finish = (won, hints) => {
    const score = silhouetteScore(won, hints);
    setState((s) => ({ ...s, status: won ? 'won' : 'lost', reveal: { id, names: p.names }, score, wrong: false }));
    setSession((s) => ({ score: s.score + score, played: s.played + 1, streak: won ? s.streak + 1 : 0 }));
  };
  const onGuess = (guess) => {
    if (nameMatches(guess, allNames(p))) return finish(true, state.hints.length);
    const tries = state.tries + 1;
    if (tries >= MAX_TRIES) return finish(false, state.hints.length);
    setState((s) => ({ ...s, tries, wrong: true }));
  };
  const onHint = () => setState((s) => ({
    ...s,
    wrong: false,
    hints: [...s.hints, s.hints.length === 0
      ? { kind: 'types', types: p.types.map(typeTriple) }
      : { kind: 'letter', names: p.names }],
  }));
  const next = useCallback(() => { setId((cur) => randomOf(pool, cur)); setState(FRESH); }, [pool]);
  const toggleGen = (g) => {
    const nextGens = gens.includes(g) ? gens.filter((x) => x !== g) : [...gens, g].sort();
    setGens(nextGens);
    const nextPool = nextGens.length ? POKEMON.filter((x) => nextGens.includes(x.generation)).map((x) => x.id) : ALL_IDS;
    setId(randomOf(nextPool)); setState(FRESH);
  };

  return (
    <>
      <div className="toolbar">
        <span className="muted small">{t('Générations')}</span>
        <div className="segmented" role="group" aria-label={t('Générations')}>
          <button type="button" className={gens.length ? '' : 'on'} aria-pressed={!gens.length} onClick={() => { setGens([]); setId((cur) => randomOf(ALL_IDS, cur)); setState(FRESH); }}>{t('Toutes')}</button>
          {GENERATIONS.map((g) => (
            <button key={g} type="button" className={gens.includes(g) ? 'on' : ''} aria-pressed={gens.includes(g)} onClick={() => toggleGen(g)}>{g}</button>
          ))}
        </div>
      </div>
      <SessionBar {...session} />
      <SilhouetteRound image={artwork(id)} state={state} onGuess={onGuess} onHint={onHint}
                       onGiveUp={() => finish(false, state.hints.length)} onNext={next} />
    </>
  );
}

/* ---------- Entraînement : Juste Prix ---------- */

function PriceTraining({ mode, onOpen }) {
  const [cards, setCards] = useState(null);
  const [error, setError] = useState(null);
  const [card, setCard] = useState(null);
  const [result, setResult] = useState(null);
  const [session, setSession] = useState({ score: 0, played: 0, streak: 0 });

  useEffect(() => {
    let alive = true;
    loadMarket(mode)
      .then(({ market }) => {
        if (!alive) return;
        const list = playableCards(market.cards);
        setCards(list);
        setCard(randomOf(list));
      })
      .catch((e) => alive && setError(e));
    return () => { alive = false; };
  }, [mode]);

  if (error) return <p className="error state">{t('Données du marché indisponibles : {e}. Le scan tourne chaque nuit ; reviens après le premier passage.', { e: String(error.message || error) })}</p>;
  if (!card) return <Loading>{t('Le Pokédex analyse le marché…')}</Loading>;

  const view = { id: card.id, name: card.name, setName: card.setName, rarity: card.rarity, image: cardImages(card.id, card.image) };
  const submit = (guess) => {
    const score = priceScore(guess, card.cm.trend);
    setResult({ guess, score, price: card.cm.trend, avg30: card.cm.avg30 });
    setSession((s) => ({ score: s.score + score, played: s.played + 1, streak: score >= 60 ? s.streak + 1 : 0 }));
  };
  return (
    <>
      <SessionBar {...session} />
      <PriceRound card={view} result={result} onSubmit={submit} onOpen={onOpen}
                  onNext={() => { setCard((c) => randomOf(cards, c)); setResult(null); }} />
    </>
  );
}

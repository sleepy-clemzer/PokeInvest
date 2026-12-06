// Questionnaire de première connexion (et édition du profil) : test de personnalité, type préféré, Pokémon préféré.
import { useEffect, useMemo, useRef, useState } from 'react';
import { QUESTIONS, TYPES, personalityRanking, typeBySlug, typeSlugOfId } from '../shared/trainer.js';
import { POKEMON, artwork, nameIn, pokemonById } from '../shared/pokedex.js';
import { normalize } from '../shared/quiz.js';
import { authApi } from './api.js';
import { previewType, setTrainer } from './trainer.js';
import { getLang, t } from './i18n.js';

const typeName = (slug) => typeBySlug(slug)?.names[getLang()] ?? slug;

export default function TrainerSetup({ user, initial, onDone, onLater }) {
  const editing = Boolean(initial);
  const [step, setStep] = useState(editing ? 'type' : 'intro');
  const [answers, setAnswers] = useState([]);
  const [type, setType] = useState(initial?.type ?? null);
  const [pokemon, setPokemon] = useState(initial?.pokemon ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const ranking = useMemo(() => (answers.length === QUESTIONS.length ? personalityRanking(answers) : null), [answers]);

  useEffect(() => () => previewType(null), []);
  useEffect(() => { previewType(type); }, [type]);
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && close();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  const close = () => { previewType(null); (editing ? onDone : onLater)(); };

  const answer = (i) => {
    const next = [...answers, i];
    setAnswers(next);
    if (next.length === QUESTIONS.length) {
      setType(personalityRanking(next)[0].slug);
      setStep('result');
    }
  };

  const save = async () => {
    setSaving(true); setError(null);
    try {
      const r = await authApi.saveProfile({ type, pokemon });
      setTrainer(r.trainer);
      previewType(null);
      setStep('done');
    } catch (e) { setError(e.message); } finally { setSaving(false); }
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal trainer" role="dialog" aria-modal="true" aria-label={t('Profil de dresseur')}>
        <button type="button" className="modal-close" onClick={close} aria-label={t('Fermer')}>×</button>

        {step === 'intro' && (
          <div className="trainer-step center">
            <span className="ball ball-lg" aria-hidden="true" />
            <p className="dialog">
              {t('Bienvenue dans le monde des cartes Pokémon, {name} !', { name: user.name })}<br />
              {t('Avant de commencer : quel genre de Dresseur es-tu ? Ton type préféré donnera sa couleur au site.')}
            </p>
            <div className="actions center">
              <button type="button" className="btn btn-primary" onClick={() => setStep('quiz')}>{t('Faire le test de personnalité')}</button>
              <button type="button" className="btn" onClick={() => setStep('type')}>{t('Choisir directement')}</button>
            </div>
            <button type="button" className="link small" onClick={close}>{t('Plus tard')}</button>
          </div>
        )}

        {step === 'quiz' && answers.length < QUESTIONS.length && (
          <div className="trainer-step">
            <p className="muted small">{t('Question {n} sur {m}', { n: answers.length + 1, m: QUESTIONS.length })}</p>
            <h2 className="dialog trainer-q">{t(QUESTIONS[answers.length].q)}</h2>
            <div className="trainer-answers">
              {QUESTIONS[answers.length].a.map(([label], i) => (
                <button key={i} type="button" className="btn trainer-answer" onClick={() => answer(i)}>{t(label)}</button>
              ))}
            </div>
            {answers.length > 0 && <button type="button" className="link small" onClick={() => setAnswers(answers.slice(0, -1))}>{t('← Question précédente')}</button>}
          </div>
        )}

        {step === 'result' && ranking && (
          <div className="trainer-step center">
            <p className="dialog">
              {t('Tu es un Dresseur de type {type} !', { type: typeName(ranking[0].slug) })}<br />
              {t('Autres affinités : {a}.', { a: ranking.slice(1, 3).map((r) => typeName(r.slug)).join(', ') })}
            </p>
            <TypeBadge slug={ranking[0].slug} big />
            <div className="actions center">
              <button type="button" className="btn btn-primary" onClick={() => { setType(ranking[0].slug); setStep('pokemon'); }}>
                {t('Garder le type {type}', { type: typeName(ranking[0].slug) })}
              </button>
              <button type="button" className="btn" onClick={() => setStep('type')}>{t('Choisir un autre type')}</button>
            </div>
          </div>
        )}

        {step === 'type' && (
          <div className="trainer-step">
            <h2>{t('Ton type préféré')}</h2>
            <p className="muted">{t('Survole un type pour voir le site dans sa couleur.')}</p>
            <div className="type-grid" onMouseLeave={() => previewType(type)}>
              {TYPES.map((ty) => (
                <button key={ty.slug} type="button" className={`type-pick${type === ty.slug ? ' on' : ''}${ranking?.slice(0, 3).some((r) => r.slug === ty.slug) ? ' suggested' : ''}`}
                        style={{ '--c': ty.color, '--ci': ty.ink }} aria-pressed={type === ty.slug}
                        onMouseEnter={() => previewType(ty.slug)} onFocus={() => previewType(ty.slug)} onClick={() => setType(ty.slug)}>
                  {ty.names[getLang()]}
                </button>
              ))}
            </div>
            <div className="actions">
              <button type="button" className="btn btn-primary" disabled={!type} onClick={() => setStep('pokemon')}>{t('Continuer')}</button>
              {!editing && <button type="button" className="link small" onClick={close}>{t('Plus tard')}</button>}
              {editing && <button type="button" className="btn" onClick={() => { setAnswers([]); setStep('quiz'); }}>{t('Refaire le test de personnalité')}</button>}
            </div>
          </div>
        )}

        {step === 'pokemon' && (
          <PokemonPicker type={type} value={pokemon} onChange={setPokemon}
                         onBack={() => setStep('type')} onSave={save} saving={saving} error={error} />
        )}

        {step === 'done' && (
          <div className="trainer-step center">
            <img src={artwork(pokemon)} alt="" className="trainer-partner hop" referrerPolicy="no-referrer" />
            <p className="dialog">
              {t('C’est parti ! {name} et toi formez une sacrée équipe de type {type}.', { name: nameIn(pokemonById(pokemon), getLang()), type: typeName(type) })}
            </p>
            <div className="actions center"><button type="button" className="btn btn-primary" onClick={onDone} autoFocus>{t('Explorer Dresseur Capital')}</button></div>
          </div>
        )}
      </div>
    </div>
  );
}

function TypeBadge({ slug, big }) {
  const ty = typeBySlug(slug);
  return <span className={`type-pick on static${big ? ' big' : ''}`} style={{ '--c': ty.color, '--ci': ty.ink }}>{ty.names[getLang()]}</span>;
}

function PokemonPicker({ type, value, onChange, onBack, onSave, saving, error }) {
  const [q, setQ] = useState('');
  const inputRef = useRef(null);
  useEffect(() => { inputRef.current?.focus(); }, []);
  const typeId = typeBySlug(type)?.id;
  const list = useMemo(() => {
    const n = normalize(q);
    const pool = n
      ? POKEMON.filter((p) => Object.values(p.names).some((name) => normalize(name).includes(n)))
        .sort((a, b) => (b.types.includes(typeId) - a.types.includes(typeId)) || a.id - b.id)
      : POKEMON.filter((p) => p.types.includes(typeId));
    return pool.slice(0, 30);
  }, [q, typeId]);
  const chosen = value ? pokemonById(value) : null;

  return (
    <div className="trainer-step">
      <h2>{t('Ton Pokémon préféré')}</h2>
      <p className="muted">{q ? t('Résultats (ceux de ton type en premier)') : t('Quelques Pokémon de type {type} pour commencer, ou cherche n’importe lequel :', { type: typeName(type) })}</p>
      <input ref={inputRef} className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)}
             placeholder={t('Nom du Pokémon (FR, EN ou ES)')} aria-label={t('Nom du Pokémon')} />
      <div className="poke-grid" role="listbox" aria-label={t('Pokémon')}>
        {list.map((p) => (
          <button key={p.id} type="button" role="option" aria-selected={value === p.id} className={`poke-pick${value === p.id ? ' on' : ''}`} onClick={() => onChange(p.id)}>
            <img src={artwork(p.id)} alt="" loading="lazy" referrerPolicy="no-referrer" />
            <span>{nameIn(p, getLang())}</span>
            <span className="poke-types">
              {p.types.map((id) => { const s = typeSlugOfId(id); return s && <i key={id} style={{ background: typeBySlug(s).color }} title={typeName(s)} />; })}
            </span>
          </button>
        ))}
        {list.length === 0 && <p className="muted">{t('Aucun Pokémon ne s’appelle « {q} ».', { q })}</p>}
      </div>
      {error && <p className="error">{error}</p>}
      <div className="actions">
        <button type="button" className="btn" onClick={onBack}>{t('← Type')}</button>
        <button type="button" className="btn btn-primary" disabled={!chosen || saving} onClick={onSave}>
          {chosen ? t('Choisir {name}', { name: nameIn(chosen, getLang()) }) : t('Choisis un Pokémon')}
        </button>
      </div>
    </div>
  );
}

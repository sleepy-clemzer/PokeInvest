// « Faut-il la faire grader ? » : écart entre la carte brute et la PSA 10, frais compris, avec un verdict.
import { useEffect, useState } from 'react';
import { trainerApi } from './api.js';
import { GRADING_DEFAULTS, gradingVerdict } from '../shared/grading.js';
import { eur } from './components.jsx';
import { fmtDate, locale, t } from './i18n.js';

const num = (v) => (v === '' || v == null ? null : Number(String(v).replace(',', '.')));

function Field({ label, value, onChange, suffix = '€', step = '1' }) {
  return (
    <label className="grade-field">
      <span className="stat-label">{label}</span>
      <span className="grade-input">
        <input type="number" inputMode="decimal" min="0" step={step} className="input" value={value ?? ''}
               onChange={(e) => onChange(e.target.value)} />
        <span className="muted">{suffix}</span>
      </span>
    </label>
  );
}

export default function Grading({ card, raw, backend }) {
  const [open, setOpen] = useState(false);
  const [remote, setRemote] = useState(null); // réponse de /trainer/graded
  const [f, setF] = useState({ raw: raw ?? '', psa10: '', psa9: '', ...GRADING_DEFAULTS });
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));

  // on n'interroge la cote gradée qu'à l'ouverture : chaque recherche consomme du quota
  useEffect(() => {
    if (!open || remote || !backend?.loggedIn) return;
    trainerApi.graded(card.id).then((r) => {
      setRemote(r);
      if (r?.eur) setF((s) => ({ ...s, psa10: s.psa10 || r.eur.psa10 || '', psa9: s.psa9 || r.eur.psa9 || '', raw: s.raw || r.eur.raw || '' }));
    }).catch((e) => setRemote({ error: e.message }));
  }, [open, remote, backend?.loggedIn, card.id]);

  const v = gradingVerdict({
    raw: num(f.raw), psa10: num(f.psa10), psa9: num(f.psa9),
    fee: num(f.fee) ?? 0, shipping: num(f.shipping) ?? 0, sellPct: num(f.sellPct) ?? 0, chance10: num(f.chance10) ?? 0,
  });

  return (
    <section className={`grading card-box${open ? ' open' : ''}`}>
      <div className="grading-head">
        <span className="ball ball-lg still grading-icon" aria-hidden="true" />
        <div className="grading-intro">
          <strong>{t('Faire grader cette carte ?')}</strong>
          <span className="muted small">{t('grading.teaser')}</span>
        </div>
        <button type="button" className={`btn${open ? '' : ' btn-primary'}`} aria-expanded={open} aria-controls={`grading-${card.id}`}
                onClick={() => setOpen((o) => !o)}>
          {open ? t('Masquer') : t('Calculer')}
        </button>
      </div>
      {open && (
      <div id={`grading-${card.id}`} className="grading-body">
      {remote?.found && remote.eur?.psa10 && (
        <p className="small muted">
          {t('grading.source', { n: remote.sales?.psa10 ?? 0, d: fmtDate(remote.at) })}
        </p>
      )}
      {remote && !remote.found && !remote.error && (
        <p className="small muted">{remote.enabled ? (remote.quota ? t('grading.quota') : t('grading.notfound')) : t('grading.manual')}</p>
      )}
      {!backend?.loggedIn && <p className="small muted">{t('grading.manual')}</p>}
      {remote?.error && <p className="small error">{remote.error}</p>}
      <div className="grade-grid">
        <Field label={t('Carte brute')} value={f.raw} onChange={set('raw')} />
        <Field label="PSA 10" value={f.psa10} onChange={set('psa10')} />
        <Field label={t('PSA 9 (facultatif)')} value={f.psa9} onChange={set('psa9')} />
        <Field label={t('Frais de grading')} value={f.fee} onChange={set('fee')} />
        <Field label={t('Envoi et assurance')} value={f.shipping} onChange={set('shipping')} />
        <Field label={t('Frais de revente')} value={f.sellPct} onChange={set('sellPct')} suffix="%" />
      </div>
      <label className="grade-field">
        <span className="stat-label">{t('Chances d’obtenir un 10 : {p} %', { p: num(f.chance10) ?? 0 })}</span>
        <input type="range" min="0" max="100" step="5" value={num(f.chance10) ?? 0} onChange={(e) => set('chance10')(e.target.value)} />
      </label>
      {v ? (
        <div className={`grade-verdict verdict-${v.verdict}`}>
          <p className="grade-title">{t(`grading.verdict.${v.verdict}`)}</p>
          <ul className="small">
            <li>{t('PSA 10 = {x} × le prix brut (écart {gap})', { x: v.multiple.toLocaleString(locale()), gap: eur(v.gap) })}</li>
            <li>{t('Si elle prend 10 : {g} après frais', { g: eur(v.gain10) })}</li>
            <li>{t('Sinon : {g}', { g: eur(v.gainOther) })}</li>
            <li>{t('Gain moyen attendu : {g}', { g: eur(v.expected) })}</li>
            {v.breakEven != null && <li>{t('Rentable dès {p} % de chances de 10', { p: v.breakEven })}</li>}
          </ul>
        </div>
      ) : (
        <p className="small muted">{t('Renseigne le prix brut et le prix PSA 10 pour avoir un verdict.')}</p>
      )}
      <p className="small muted">{t('grading.disclaimer')}</p>
      </div>
      )}
    </section>
  );
}

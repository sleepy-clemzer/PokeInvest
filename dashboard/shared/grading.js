// Faut-il faire grader une carte ? Comparaison entre la carte brute et sa version PSA 10 (ou PSA 9), frais compris.

export const GRADING_DEFAULTS = { fee: 25, shipping: 15, sellPct: 10, chance10: 30 };

const round = (v) => Math.round(v * 100) / 100;

/**
 * raw : prix de la carte brute ; psa10 / psa9 : prix des cartes gradées (psa9 facultatif) ;
 * fee + shipping : coût du grading par carte ; sellPct : frais de revente (%) ; chance10 : chances d'obtenir un 10 (%).
 * Si la carte n'a pas 10, on suppose un 9 (ou, sans prix du 9, qu'on la revend au prix brut).
 */
export function gradingVerdict({ raw, psa10, psa9 = null, fee = GRADING_DEFAULTS.fee, shipping = GRADING_DEFAULTS.shipping,
  sellPct = GRADING_DEFAULTS.sellPct, chance10 = GRADING_DEFAULTS.chance10 }) {
  if (!(raw > 0) || !(psa10 > 0)) return null;
  const cost = (fee || 0) + (shipping || 0);
  const net = (v) => v * (1 - (sellPct || 0) / 100);
  const p = Math.min(100, Math.max(0, chance10 || 0)) / 100;
  const fallback = psa9 > 0 ? psa9 : raw;
  const gain10 = net(psa10) - raw - cost;
  const gainOther = net(fallback) - raw - cost;
  const expected = p * gain10 + (1 - p) * gainOther;
  // chances de 10 qu'il faut pour rentrer dans ses frais
  const breakEven = gain10 > gainOther ? Math.max(0, Math.min(1, -gainOther / (gain10 - gainOther))) : null;
  const verdict = gain10 <= 0 ? 'no' : expected > Math.max(10, raw * 0.1) ? 'go' : expected > 0 ? 'maybe' : 'risky';
  return {
    cost, multiple: round(psa10 / raw), gap: round(psa10 - raw),
    gain10: round(gain10), gainOther: round(gainOther), expected: round(expected),
    breakEven: breakEven == null ? null : Math.round(breakEven * 100), verdict,
  };
}

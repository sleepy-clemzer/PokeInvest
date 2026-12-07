// Identifiants des prix japonais (collection jpprices) : numéro de carte sans zéros devant.

/** « 142/103 » → « 142 » ; « 001 » → « 1 » ; « TG05 » → « TG05 ». */
export const numKey = (s) => { const n = String(s).split('/')[0].trim(); return /^\d+$/.test(n) ? String(Number(n)) : n.toUpperCase(); };

/** « ja.M6a-017 » → « ja.M6a-17 ». */
export const jpKey = (id) => { const i = id.lastIndexOf('-'); return `${id.slice(0, i)}-${numKey(id.slice(i + 1))}`; };

// Page « Scellé » : benchmark des prix des boosters, ETB, displays, UPC… par extension, sur plusieurs sources.
import { useEffect, useMemo, useState } from 'react';
import { api, trainerApi } from './api.js';
import { SEALED_TYPES, bestPrice, productLinks, storeLinks } from '../shared/sealed.js';
import { listSets } from './tcgdex.js';
import { setLogos } from '../shared/images.js';
import { ErrorMsg, Img, Loading, eur } from './components.jsx';
import { fmtDate, getLang, t, useLang } from './i18n.js';

const typeLabel = (type) => t(`sealed.type.${type}`);
const setName = (s) => (getLang() === 'en' ? s.names.en : s.names.fr || s.names.en);
const rank = (type) => SEALED_TYPES.indexOf(type);
const priced = (r) => r.tcgplayer != null || r.ebay?.all || r.ebay?.fr || r.ebay?.en;
/** Lignes d'une extension : seulement les produits dont on connaît au moins un prix, dans l'ordre habituel. */
const pricedRows = (rows) => rows.filter(priced).sort((a, b) => rank(a.type) - rank(b.type));
const SOURCE = { tcgplayer: 'TCGplayer', 'ebay-fr': 'eBay VF', 'ebay-en': 'eBay VA', ebay: 'eBay' };
const ownKey = (set, type) => `${set}|${type}`;

/** − n + : nombre d'exemplaires possédés. */
function Stepper({ qty, onChange, busy }) {
  return (
    <span className="stepper">
      <button type="button" className="btn btn-sm" disabled={busy || !qty} onClick={() => onChange(qty - 1)} aria-label={t('Un de moins')}>−</button>
      <span className="stepper-n">{qty}</span>
      <button type="button" className="btn btn-sm" disabled={busy} onClick={() => onChange(qty + 1)} aria-label={t('Un de plus')}>+</button>
    </span>
  );
}

function Price({ value, best, count, title }) {
  if (value == null) return <span className="muted">–</span>;
  return (
    <span className={`sealed-price${best ? ' best' : ''}`} title={title}>
      {eur(value)}{count != null && <small className="muted"> · {t('{n} ann.', { n: count })}</small>}
    </span>
  );
}

/** Une ligne : un type de produit d'une extension, le meilleur prix et le détail des sources. */
function Row({ row, set, label, cols, own }) {
  const best = bestPrice(row);
  const product = row.products?.[0];
  const links = productLinks(set.names, row.type);
  return (
    <tr>
      <th scope="row">
        <span className="sealed-product">
          {product?.image && <img src={product.image} alt="" loading="lazy" referrerPolicy="no-referrer" />}
          <span>{label}{row.products?.length > 1 && <small className="muted"> · {t('{n} versions', { n: row.products.length })}</small>}</span>
        </span>
      </th>
      <td data-label={t('Meilleur prix')}>
        {best ? (() => {
          const inner = <span className="sealed-best">{eur(best.price)}<small>{SOURCE[best.source]}</small></span>;
          const url = best.source === 'tcgplayer' ? product?.url : null;
          return url ? <a href={url} target="_blank" rel="noreferrer" className="plain-link">{inner}</a> : inner;
        })() : <span className="muted">–</span>}
      </td>
      {cols.tcgplayer && (
        <td data-label="TCGplayer">
          {product?.url ? <a href={product.url} target="_blank" rel="noreferrer"><Price value={row.tcgplayer} /></a> : <Price value={row.tcgplayer} />}
        </td>
      )}
      {cols.ebay && (
        <>
          <td data-label={t('eBay VF')}><Price value={row.ebay?.fr?.low} count={row.ebay?.fr?.count}
               title={row.ebay?.fr ? t('Médiane : {m}', { m: eur(row.ebay.fr.median) }) : undefined} /></td>
          <td data-label={t('eBay VA')}><Price value={row.ebay?.en?.low} count={row.ebay?.en?.count}
               title={row.ebay?.en ? t('Médiane : {m}', { m: eur(row.ebay.en.median) }) : undefined} /></td>
        </>
      )}
      {own && <td data-label={t('Ma collection')}><Stepper qty={own.qty(set.id, row.type)} busy={own.busy} onChange={(q) => own.set(set.id, row.type, q)} /></td>}
      <td data-label={t('Acheter')}><span className="sealed-buy">
        {row.ebay?.cheapest?.[0] && <a className="chip-link hot" href={row.ebay.cheapest[0].url} target="_blank" rel="noreferrer" title={row.ebay.cheapest[0].title}>{t('Annonce à {p}', { p: eur(row.ebay.cheapest[0].price) })}</a>}
        {links.map(([name, url]) => <a key={name} className="chip-link" href={url} target="_blank" rel="noreferrer">{name}</a>)}
      </span></td>
    </tr>
  );
}

function Table({ rows, cols, own }) {
  return (
    <div className="sealed-table-wrap">
      <table className="sealed-table">
        <thead>
          <tr>
            <th scope="col">{t('Produit')}</th>
            <th scope="col">{t('Meilleur prix')}</th>
            {cols.tcgplayer && <th scope="col" title={t('sealed.tcgplayer.help')}>TCGplayer</th>}
            {cols.ebay && <th scope="col" title={t('sealed.ebay.help')}>{t('eBay VF')}</th>}
            {cols.ebay && <th scope="col" title={t('sealed.ebay.help')}>{t('eBay VA')}</th>}
            {own && <th scope="col">{t('Ma collection')}</th>}
            <th scope="col">{t('Acheter')}</th>
          </tr>
        </thead>
        <tbody>{rows}</tbody>
      </table>
    </div>
  );
}

/** Colonnes utiles : on n'affiche pas une source sans aucun prix. */
const columns = (rows) => {
  const ebay = rows.some((r) => r.ebay?.fr || r.ebay?.en);
  // une seule source : la colonne « Meilleur prix » suffit
  return { ebay, tcgplayer: ebay && rows.some((r) => r.tcgplayer != null) };
};

function Stores({ name }) {
  return (
    <p className="sealed-stores small">
      <span className="muted">{t('Chercher « {s} » en boutique :', { s: name })}</span>
      {storeLinks(name).map(([n, url]) => <a key={n} className="chip-link" href={url} target="_blank" rel="noreferrer">{n}</a>)}
    </p>
  );
}

export default function SealedView({ mode, backend }) {
  useLang();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [view, setView] = useState('set'); // set | type
  const [setId, setSetId] = useState(null);
  const [type, setType] = useState('etb');

  useEffect(() => {
    if (!mode) return;
    (mode === 'api' ? api('/market?view=sealed') : Promise.reject(new Error('static')))
      .catch(() => ({ at: null, sets: [] }))
      // pas encore de scan : les extensions récentes de TCGdex, sans prix, pour les liens boutiques
      .then(async (d) => (d.sets.length ? d : {
        ...d,
        sets: (await listSets()).slice(0, 24).map((x) => ({ id: x.id, names: { en: x.name, fr: x.name }, logo: x.logo, releaseDate: null, rows: [] })),
      }))
      .then((d) => { setData(d); setSetId(d.sets[0]?.id ?? null); })
      .catch(setError);
  }, [mode]);

  // scellé du dresseur connecté : « j'en ai » directement depuis le tableau
  const [mine, setMine] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (backend?.loggedIn) trainerApi.sealed().then(setMine).catch(() => {}); }, [backend?.loggedIn]);
  const own = mine && {
    busy,
    qty: (set, type) => mine.items.find((i) => i.set === set && i.type === type)?.qty ?? 0,
    set: async (set, type, qty) => { setBusy(true); try { setMine(await trainerApi.setSealed({ set, type, qty })); } finally { setBusy(false); } },
  };

  const set = data?.sets.find((s) => s.id === setId);
  const types = useMemo(() => {
    const all = new Set((data?.sets ?? []).flatMap((s) => s.rows.filter(priced).map((r) => r.type)));
    return SEALED_TYPES.filter((x) => all.has(x));
  }, [data]);

  if (error) return <ErrorMsg error={error} />;
  if (!data) return <Loading>{t('On compare les prix des boosters…')}</Loading>;

  const empty = data.sets.every((s) => !s.rows.some(priced));
  return (
    <section className="sealed">
      <h2>{t('Produits scellés')}</h2>
      <p className="muted">{t('sealed.intro')}</p>
      {mine?.qty > 0 && <p className="small">{t('Ton scellé : {n} produit(s), {v} au prix du jour (détail dans « Mon classeur »).', { n: mine.qty, v: eur(mine.value) })}</p>}
      {backend?.loggedIn && !mine?.qty && <p className="small muted">{t('Connecté : utilise + dans la colonne « Ma collection » pour ajouter tes ETB, displays, boosters… à ton classeur.')}</p>}
      {empty && <p className="card-box small">{t('sealed.empty')}</p>}
      {data.sets.length > 0 && (
        <>
          <div className="segmented" role="group" aria-label={t('Comparer')}>
            {[['set', t('Par extension')], ['type', t('Par produit')]].map(([k, l]) => (
              <button key={k} type="button" className={view === k ? 'on' : ''} aria-pressed={view === k} onClick={() => setView(k)}>{l}</button>
            ))}
          </div>

          {view === 'set' && (
            <>
              <div className="sealed-sets" role="group" aria-label={t('Extension')}>
                {data.sets.map((s) => (
                  <button key={s.id} type="button" className={`sealed-set${s.id === setId ? ' on' : ''}`} aria-pressed={s.id === setId}
                          onClick={() => setSetId(s.id)} title={setName(s)}>
                    <Img src={setLogos(s)} alt="" className="sealed-set-logo" />
                    <span>{setName(s)}</span>
                  </button>
                ))}
              </div>
              {set && (
                <>
                  <h3>{setName(set)}{set.releaseDate && <small className="muted"> · {t('sortie le {d}', { d: fmtDate(set.releaseDate) })}</small>}</h3>
                  {pricedRows(set.rows).length
                    ? <Table own={own} cols={columns(pricedRows(set.rows))} rows={pricedRows(set.rows).map((r) => <Row key={r.type} row={r} set={set} label={typeLabel(r.type)} cols={columns(pricedRows(set.rows))} own={own} />)} />
                    : <p className="card-box small muted">{t('Pas encore de prix relevés pour cette extension : regarde directement en boutique.')}</p>}
                  <Stores name={setName(set)} />
                  {set.tcgplayerAt && set.ebayAt && <p className="small muted">{t('sealed.dates', { tp: fmtDate(set.tcgplayerAt), eb: fmtDate(set.ebayAt) })}</p>}
                  {set.tcgplayerAt && !set.ebayAt && <p className="small muted">{t('Prix TCGplayer du {d}.', { d: fmtDate(set.tcgplayerAt) })}</p>}
                </>
              )}
            </>
          )}

          {view === 'type' && (
            <>
              <div className="segmented" role="group" aria-label={t('Produit')}>
                {types.map((x) => (
                  <button key={x} type="button" className={type === x ? 'on' : ''} aria-pressed={type === x} onClick={() => setType(x)}>{typeLabel(x)}</button>
                ))}
              </div>
              {(() => {
                const list = data.sets.map((s) => ({ s, row: s.rows.find((r) => r.type === type && priced(r)) })).filter((x) => x.row);
                const cols = columns(list.map((x) => x.row));
                return list.length
                  ? <Table own={own} cols={cols} rows={list.map(({ s, row }) => <Row key={s.id} row={row} set={s} label={setName(s)} cols={cols} own={own} />)} />
                  : <p className="card-box small muted">{t('Pas encore de prix relevés pour ce produit.')}</p>;
              })()}
            </>
          )}
        </>
      )}
      {!empty && <p className="small muted">{t('sealed.footer', { d: data.at ? fmtDate(data.at) : '–' })}</p>}
    </section>
  );
}

/** « Mon scellé » dans le classeur : produits possédés, valeur du jour, prix d'achat et cote personnelle. */
export function MySealed() {
  useLang();
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => { trainerApi.sealed().then(setData).catch(setError); }, []);
  const save = async (it, patch) => {
    setBusy(true); setError(null);
    try { setData(await trainerApi.setSealed({ set: it.set, type: it.type, qty: it.qty, buy: it.buy, price: it.price, ...patch })); }
    catch (e) { setError(e); } finally { setBusy(false); }
  };
  const num = (v) => (v === '' || v == null ? null : Number(String(v).replace(',', '.')));
  if (!data) return null;
  return (
    <section className="my-sealed">
      <h3>{t('Mon scellé')}</h3>
      {!data.items.length ? (
        <p className="muted small">{t('Aucun produit scellé pour l’instant. Dans l’onglet « Scellé », clique sur + pour ajouter tes ETB, displays, boosters, UPC…')}</p>
      ) : (
        <>
          <p className="small">
            {t('{n} produit(s) · valeur du jour {v}', { n: data.qty, v: eur(data.value) })}
            {data.buy > 0 && <> · {t('payé {b}', { b: eur(data.buy) })} · <b className={data.value - data.buy >= 0 ? 'up' : 'down'}>{data.value - data.buy >= 0 ? '+' : ''}{eur(data.value - data.buy)}</b></>}
          </p>
          <div className="sealed-table-wrap">
            <table className="sealed-table">
              <thead><tr>
                <th scope="col">{t('Produit')}</th><th scope="col">{t('Quantité')}</th><th scope="col">{t('Prix du jour')}</th>
                <th scope="col">{t('Ma cote')}</th><th scope="col">{t("Prix d'achat")}</th><th scope="col">{t('Total')}</th>
              </tr></thead>
              <tbody>
                {data.items.map((it) => (
                  <tr key={ownKey(it.set, it.type)}>
                    <th scope="row"><span className="sealed-product">
                      {it.image ? <img src={it.image} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <Img src={setLogos({ id: it.set, logo: it.logo })} alt="" className="sealed-mini-logo" />}
                      <span>{typeLabel(it.type)}<small className="muted"> · {setName(it)}</small></span>
                    </span></th>
                    <td data-label={t('Quantité')}><Stepper qty={it.qty} busy={busy} onChange={(q) => save(it, { qty: q })} /></td>
                    <td data-label={t('Prix du jour')}>{it.market ? <span className="sealed-best">{eur(it.market.eur)}<small>{SOURCE[it.market.source]}{it.market.count ? ` · ${t('médiane de {n} ann.', { n: it.market.count })}` : ''}</small></span> : <span className="muted">–</span>}</td>
                    <td data-label={t('Ma cote')}><input className="input input-sm" type="number" min="0" step="any" inputMode="decimal" defaultValue={it.price ?? ''} placeholder="—"
                      onBlur={(e) => num(e.target.value) !== it.price && save(it, { price: num(e.target.value) })} /></td>
                    <td data-label={t("Prix d'achat")}><input className="input input-sm" type="number" min="0" step="any" inputMode="decimal" defaultValue={it.buy ?? ''} placeholder="—"
                      onBlur={(e) => num(e.target.value) !== it.buy && save(it, { buy: num(e.target.value) })} /></td>
                    <td data-label={t('Total')}><b>{it.value != null ? eur(it.value) : '–'}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="small muted">{t('Valeur : médiane des annonces eBay du jour (VF en priorité), sinon prix TCGplayer ; ta cote la remplace. Prix d’achat et cote : à l’unité.')}</p>
        </>
      )}
      {error && <p className="hint error">{t('Échec : {e}', { e: error.message })}</p>}
    </section>
  );
}

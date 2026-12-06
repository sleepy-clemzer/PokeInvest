// Page « Scellé » : benchmark des prix des boosters, ETB, displays, UPC… par extension, sur plusieurs sources.
import { useEffect, useMemo, useState } from 'react';
import { api } from './api.js';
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
const SOURCE = { tcgplayer: 'TCGplayer', 'ebay-fr': 'eBay VF', 'ebay-en': 'eBay VA' };

function Price({ value, best, count, title }) {
  if (value == null) return <span className="muted">–</span>;
  return (
    <span className={`sealed-price${best ? ' best' : ''}`} title={title}>
      {eur(value)}{count != null && <small className="muted"> · {t('{n} ann.', { n: count })}</small>}
    </span>
  );
}

/** Une ligne : un type de produit d'une extension, le meilleur prix et le détail des sources. */
function Row({ row, set, label, cols }) {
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
      <td data-label={t('Acheter')}><span className="sealed-buy">
        {row.ebay?.cheapest?.[0] && <a className="chip-link hot" href={row.ebay.cheapest[0].url} target="_blank" rel="noreferrer" title={row.ebay.cheapest[0].title}>{t('Annonce à {p}', { p: eur(row.ebay.cheapest[0].price) })}</a>}
        {links.map(([name, url]) => <a key={name} className="chip-link" href={url} target="_blank" rel="noreferrer">{name}</a>)}
      </span></td>
    </tr>
  );
}

function Table({ rows, cols }) {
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

export default function SealedView({ mode }) {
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
                    ? <Table cols={columns(pricedRows(set.rows))} rows={pricedRows(set.rows).map((r) => <Row key={r.type} row={r} set={set} label={typeLabel(r.type)} cols={columns(pricedRows(set.rows))} />)} />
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
                  ? <Table cols={cols} rows={list.map(({ s, row }) => <Row key={s.id} row={row} set={s} label={setName(s)} cols={cols} />)} />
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

// Page « Scellé » : benchmark des prix des boosters, ETB, displays, UPC… par extension, sur plusieurs sources.
import { useEffect, useMemo, useState } from 'react';
import { api } from './api.js';
import { DEFAULT_TYPES, SEALED_TYPES, bestPrice, shopLinks } from '../shared/sealed.js';
import { listSets } from './tcgdex.js';
import { setLogos } from '../shared/images.js';
import { ErrorMsg, Img, Loading, eur } from './components.jsx';
import { fmtDate, getLang, t, useLang } from './i18n.js';

const typeLabel = (type) => t(`sealed.type.${type}`);
const setName = (s) => (getLang() === 'en' ? s.names.en : s.names.fr || s.names.en);
const rank = (type) => SEALED_TYPES.indexOf(type);
/** Lignes d'une extension : les types relevés, plus les types courants sans prix (pour les liens boutiques). */
const withDefaults = (rows) => {
  const have = new Set(rows.map((r) => r.type));
  return [...rows, ...DEFAULT_TYPES.filter((x) => !have.has(x)).map((type) => ({ type, tcgplayer: null, products: [], ebay: null }))]
    .sort((a, b) => rank(a.type) - rank(b.type));
};
const priced = (r) => r.tcgplayer != null || r.ebay?.all || r.ebay?.fr || r.ebay?.en;

function Price({ value, best, count, title }) {
  if (value == null) return <span className="muted">–</span>;
  return (
    <span className={`sealed-price${best ? ' best' : ''}`} title={title}>
      {eur(value)}{count != null && <small className="muted"> · {t('{n} ann.', { n: count })}</small>}
    </span>
  );
}

/** Une ligne : un type de produit d'une extension, avec chaque source et les liens boutiques. */
function Row({ row, set, label }) {
  const best = bestPrice(row);
  const links = shopLinks(set.names.fr || set.names.en, row.type);
  const product = row.products?.[0];
  return (
    <tr>
      <th scope="row">
        <span className="sealed-product">
          {product?.image && <img src={product.image} alt="" loading="lazy" referrerPolicy="no-referrer" />}
          <span>{label}{row.products?.length > 1 && <small className="muted"> · {t('{n} versions', { n: row.products.length })}</small>}</span>
        </span>
      </th>
      <td data-label="TCGplayer">
        {product?.url ? <a href={product.url} target="_blank" rel="noreferrer"><Price value={row.tcgplayer} best={best?.source === 'tcgplayer'} /></a>
          : <Price value={row.tcgplayer} best={best?.source === 'tcgplayer'} />}
      </td>
      <td data-label={t('eBay VF')}>
        <Price value={row.ebay?.fr?.low} count={row.ebay?.fr?.count} best={best?.source === 'ebay-fr'}
               title={row.ebay?.fr ? t('Médiane : {m}', { m: eur(row.ebay.fr.median) }) : undefined} />
      </td>
      <td data-label={t('eBay VA')}>
        <Price value={row.ebay?.en?.low} count={row.ebay?.en?.count} best={best?.source === 'ebay-en'}
               title={row.ebay?.en ? t('Médiane : {m}', { m: eur(row.ebay.en.median) }) : undefined} />
      </td>
      <td data-label={t('Moins cher sur eBay')}>
        {row.ebay?.cheapest?.[0]
          ? <a href={row.ebay.cheapest[0].url} target="_blank" rel="noreferrer" title={row.ebay.cheapest[0].title}>{eur(row.ebay.cheapest[0].price)}</a>
          : <span className="muted">–</span>}
      </td>
      <td><span className="sealed-links">
        {links.map(([name, url]) => <a key={name} href={url} target="_blank" rel="noreferrer">{name}</a>)}
      </span></td>
    </tr>
  );
}

function Table({ rows }) {
  return (
    <div className="sealed-table-wrap">
      <table className="sealed-table">
        <thead>
          <tr>
            <th scope="col">{t('Produit')}</th>
            <th scope="col" title={t('sealed.tcgplayer.help')}>TCGplayer</th>
            <th scope="col" title={t('sealed.ebay.help')}>{t('eBay VF')}</th>
            <th scope="col" title={t('sealed.ebay.help')}>{t('eBay VA')}</th>
            <th scope="col">{t('Moins cher sur eBay')}</th>
            <th scope="col">{t('Chercher en boutique')}</th>
          </tr>
        </thead>
        <tbody>{rows}</tbody>
      </table>
    </div>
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
    const all = new Set([...DEFAULT_TYPES, ...(data?.sets ?? []).flatMap((s) => s.rows.map((r) => r.type))]);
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
                  <Table rows={withDefaults(set.rows).map((r) => <Row key={r.type} row={r} set={set} label={typeLabel(r.type)} />)} />
                  {(set.tcgplayerAt || set.ebayAt) && <p className="small muted">{t('sealed.dates', {
                    tp: set.tcgplayerAt ? fmtDate(set.tcgplayerAt) : t('pas encore'),
                    eb: set.ebayAt ? fmtDate(set.ebayAt) : t('pas encore'),
                  })}</p>}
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
              <Table rows={data.sets.map((s) => ({ s, row: withDefaults(s.rows).find((r) => r.type === type) })).filter((x) => x.row)
                .map(({ s, row }) => <Row key={s.id} row={row} set={s} label={setName(s)} />)} />
            </>
          )}
        </>
      )}
      {!empty && <p className="small muted">{t('sealed.footer', { d: data.at ? fmtDate(data.at) : '–' })}</p>}
    </section>
  );
}

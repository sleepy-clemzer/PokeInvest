import Papa from 'papaparse';

// En production, on lit les données directement dans le repo (toujours à jour après le commit
// quotidien, sans redéployer la page). En dev, la copie locale de data/ (npm run copy-data).
const RAW_BASE = 'https://raw.githubusercontent.com/sleepy-clemzer/PokeInvest/main/data/';
export const DATA_BASE = import.meta.env.VITE_DATA_BASE
  || (import.meta.env.DEV ? `${import.meta.env.BASE_URL}data/` : RAW_BASE);

async function fetchText(file, optional = false) {
  const res = await fetch(`${DATA_BASE}${file}`, { cache: 'no-cache' });
  if (!res.ok) {
    if (optional) return '';
    throw new Error(`${file} : HTTP ${res.status}`);
  }
  return res.text();
}

const parseCsv = (text) => (text ? Papa.parse(text, { header: true, skipEmptyLines: true }).data : []);

export async function loadData() {
  const [watchlist, prices, alerts] = await Promise.all([
    fetchText('watchlist.json').then(JSON.parse),
    fetchText('prices.csv', true).then(parseCsv),
    fetchText('alerts.csv', true).then(parseCsv),
  ]);
  return { watchlist, prices, alerts };
}

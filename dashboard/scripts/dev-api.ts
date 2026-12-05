// Serveur local des fonctions /api pour le développement (Vite redirige /api vers ce port).
//   MONGODB_URI=... ACCESS_CODE=... npm run dev:api
import { createServer } from 'node:http';

const routes: [RegExp, string, string?][] = [
  [/^\/api\/health$/, '../api/health.js'],
  [/^\/api\/auth\/(\w+)$/, '../api/auth/[action].js', 'action'],
  [/^\/api\/dashboard$/, '../api/dashboard.js'],
  [/^\/api\/market$/, '../api/market.js'],
  [/^\/api\/watchlist$/, '../api/watchlist/index.js'],
  [/^\/api\/watchlist\/([^/]+)$/, '../api/watchlist/[id].js', 'id'],
  [/^\/api\/history\/([^/]+)$/, '../api/history/[id].js', 'id'],
  [/^\/api\/pullrates$/, '../api/pullrates/index.js'],
  [/^\/api\/pullrates\/([^/]+)$/, '../api/pullrates/[set].js', 'set'],
  [/^\/api\/quiz\/(\w+)$/, '../api/quiz/[action].js', 'action'],
  [/^\/api\/trainer\/([\w-]+)$/, '../api/trainer/[action].js', 'action'],
];

const port = Number(process.env.API_PORT || 3001);
createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://localhost');
  for (const [re, mod, name] of routes) {
    const m = url.pathname.match(re);
    if (!m) continue;
    const query: Record<string, string> = Object.fromEntries(url.searchParams);
    if (name) query[name] = decodeURIComponent(m[1]);
    Object.assign(req, { query });
    return (await import(mod)).default(req, res);
  }
  res.statusCode = 404;
  res.end('{"error":"route inconnue"}');
}).listen(port, () => console.log(`API locale sur http://localhost:${port}/api`));

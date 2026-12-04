// Copie data/ (watchlist, prix, alertes) dans public/data pour le dev local et le build.
// En production, le dashboard lit les données fraîches sur raw.githubusercontent.com.
import { cpSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = join(root, 'data');
const dest = join(root, 'dashboard', 'public', 'data');
mkdirSync(dest, { recursive: true });
if (existsSync(src)) {
  for (const f of readdirSync(src)) {
    if (/\.(csv|json)$/.test(f)) cpSync(join(src, f), join(dest, f));
  }
}
console.log(`données copiées dans ${dest}`);

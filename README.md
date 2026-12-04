# PokeInvest

Suivi du marché Pokémon TCG pour décider **quoi acheter, à quel prix, et quand revendre**.
Version 1 à 0 € : un job Java lancé chaque jour par GitHub Actions, un CSV comme base de données,
et un dashboard React statique sur GitHub Pages.

**Dashboard : https://sleepy-clemzer.github.io/PokeInvest/**

> Outil d'aide à la décision, pas un conseil financier. Les frais réels (commission, port, gradation)
> mangent souvent 15 à 25 % de la plus-value.

## Architecture

```
Vercel (dossier dashboard/)
 ├─ front React (Vite)
 └─ api/*  fonctions Node.js / TypeScript ──► MongoDB Atlas
                                                  ▲
GitHub Actions (jobs Java, chaque nuit)            │
 └─ sync export → collecte / scan → sync import ───┘
```

- **API** (`dashboard/api`, `dashboard/server`) : `GET /api/health`, `/api/auth/login|callback|me|logout`,
  `GET /api/dashboard`, `POST /api/watchlist`, `PATCH|DELETE /api/watchlist/:id` (connecté), `GET /api/market`,
  `GET /api/history/:id`, `GET /api/pullrates[/:set]`.
- **Comptes** : connexion avec Discord (OAuth2, scope `identify`), session signée dans un cookie HttpOnly (30 jours).
  Chaque compte a sa watchlist ; le premier compte créé a récupéré l'ancienne watchlist partagée.
- **MongoDB** : `cards` (marché ≥ 10 €), `history` (un document par carte et par mois), `watchlist`, `alerts`, `meta`.
- **Jobs Java** inchangés : `dashboard/scripts/sync.ts` exporte de Mongo les fichiers dont ils ont besoin et réimporte leurs résultats.
- **MongoDB est la source de vérité** depuis le 4 décembre 2026 (migration faite). Les anciens fichiers `data/` ont été
  retirés du repo ; ils restent dans l'historique git. Sans le secret `MONGODB_URI`, les workflows repasseraient
  en mode fichiers (secours).

### Mise en route du backend

1. Vercel → projet → **Storage** → MongoDB Atlas (offre gratuite) : crée `MONGODB_URI` (ou `MONGODB_URL`).
2. Discord Developer Portal → application → **OAuth2** : redirect `https://<site>/api/auth/callback`.
   Vercel → **Environment Variables** : `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `SESSION_SECRET` (≥ 32 caractères), `APP_URL`.
3. GitHub → **Settings → Secrets and variables → Actions** : `MONGODB_URI` (même valeur).
4. GitHub → **Actions → Migration des fichiers vers MongoDB → Run workflow** (une seule fois).

En local : `cd dashboard && MONGODB_URI=... SESSION_SECRET=... DISCORD_CLIENT_ID=... DISCORD_CLIENT_SECRET=... APP_URL=http://localhost:5173 npm run dev:api` puis `npm run dev` dans un autre terminal.

## Fonctionnement (jobs)

```
GitHub Actions (06:17 UTC)
  └─ collector/ (Java 21)  ──►  API TCGdex (gratuite, sans clé)
        ├─ ajoute l'instantané du jour à data/prices.csv
        └─ calcule les alertes → data/alerts.csv + message Discord  ──►  commit automatique
```

| Fichier | Rôle |
|---|---|
| `data/watchlist.json` | Cartes suivies : `id` TCGdex, `nom`, `achat` (prix payé, EUR), `alerte` (% sur 7 j, 15 par défaut), `prixMax` (prix d'achat visé, EUR) |
| `data/alerts.csv` | Alertes déclenchées : `date,card_id,type,price,variation_pct,message` |
| `data/prices.csv` | Historique : `date,card_id,source,metric,price,currency`, une ligne par carte, source, métrique et jour |

Métriques collectées :

- `cardmarket` (EUR) : `trend`, `avg7`, `avg30`, `low` (+ variantes `-holo` si publiées)
- `tcgplayer` (USD) : `market-<variante>`, `low-<variante>` (ex. `market-holofoil`)

La collecte est idempotente : la relancer le même jour n'ajoute pas de doublons.

## Alertes

Calculées chaque jour sur le prix **Cardmarket trend** (EUR), après la collecte :

| Type | Règle |
|---|---|
| 📈 HAUSSE | +`alerte` % sur 7 jours, **confirmée 3 jours de suite** (filtre le bruit) ; envoyée une fois |
| 📉 BAISSE | −`alerte` % sur 7 jours ; envoyée le premier jour |
| 🎯 SEUIL | prix passé sous `prixMax` ; envoyée le jour du franchissement |

Les cartes sous 5 € sont ignorées pour les variations. Les premières alertes de variation
arrivent après 7 jours d'historique.

**Brancher Discord** : sur ton serveur, *Paramètres du salon → Intégrations → Webhooks → Nouveau webhook*,
copie l'URL, puis sur GitHub *Settings → Secrets and variables → Actions → New repository secret*
nommé `DISCORD_WEBHOOK_URL`. Sans ce secret, les alertes sont seulement écrites dans `data/alerts.csv`.

## Dashboard

`dashboard/` (React + Vite + Recharts + Papa Parse), déployé sur GitHub Pages à chaque push qui le modifie.
Il lit `data/` directement sur `raw.githubusercontent.com` : les nouveaux prix apparaissent après
le commit quotidien, sans redéploiement (cache GitHub de quelques minutes).

- **Ma watchlist** : tes cartes en grille (image, prix Cardmarket, variation 7 j), tri par prix ou par variation
- **Fiche carte** (clic sur n'importe quelle carte) : image HD, set, numéro, rareté, illustrateur, prix Cardmarket
  (tendance, moyennes 7/30 j, prix bas) et TCGplayer, courbe d'historique pour les cartes suivies,
  lien Cardmarket et bouton « Suivre cette carte » (copie la ligne et ouvre `watchlist.json` sur GitHub)
- **Collections** : toutes les extensions avec leur logo, de la plus récente à la plus ancienne,
  filtre par identifiant ou nom (`me6`, `30th`, `Evolving Skies`…), puis la liste des cartes de l'extension
- **Recherche** : barre en haut, par nom de carte (en anglais, ex. `Charizard`) ou de collection

- **Investir** : tu entres un budget, un horizon et un profil (prudent, équilibré, dynamique) ; l'appli classe
  toutes les cartes à 10 € ou plus de toutes les extensions avec un **score d'opportunité** (tendance, stabilité,
  cycle de l'extension, liquidité, décote EU/US, pénalité de frais), propose une répartition du budget
  (30 % max par carte, 2 cartes max par extension), affiche le **point mort** de chaque carte, un simulateur
  de scénarios, une checklist d'achat et les liens vers Cardmarket, eBay et TCGplayer. Aucune vente sur le site.
  Données : `data/market.json` et `data/market/AAAA-MM.csv`, produits chaque nuit par `market.yml`.

- **Taux de drop** : pour 22 extensions Écarlate et Violet et Méga-Évolution, chances par rareté et par carte
  (source : articles « Pull Rates » de TCGplayer, échantillons de 700 à 8 500 boosters, `shared/pullrates.json`),
  valeur moyenne d'un booster, simulateur (1 booster, ETB, display) et coût moyen pour tirer chaque carte recherchée
  comparé à son prix à l'unité. Le scan garde le prix de toutes les cartes de ces extensions (`setcards`).

- **Quiz** :
  - *Quel est ce Pokémon ?* : silhouette d'un des 1 025 Pokémon, réponse en FR, EN ou ES (accents et une faute
    tolérés), 3 essais, 2 indices (type, première lettre), filtre par génération. Noms et types :
    `shared/pokedex.json`, généré depuis les CSV de PokeAPI (`node scripts/build-pokedex.mjs`).
  - *Le Juste Prix* : estimer le prix Cardmarket d'une carte du marché (score 100 si exact, 0 à ×3).
  - *Défi du jour* (connecté) : 10 questions identiques pour tous, tirées avec une graine secrète
    (`HMAC(SESSION_SECRET, date)`) et figées au premier appel (`quizdays`) ; une partie par jour, corrigée
    par l'API (`api/quiz/[action].ts`, collection `quiz`), silhouettes noircies côté serveur ; série de jours,
    résultat à partager, classement du jour, de la semaine et de tous les temps.
- **Jour / nuit** : interrupteur Mentali / Noctali, choix gardé dans le navigateur.

La recherche, les collections et les fiches interrogent l'API TCGdex directement depuis le navigateur.

```bash
cd dashboard && npm install && npm run dev   # utilise la copie locale de data/
```

### Déployer sur Vercel

1. Sur [vercel.com/new](https://vercel.com/new), importer le repo `sleepy-clemzer/PokeInvest`.
2. **Root Directory** : `dashboard` (le reste est lu dans `dashboard/vercel.json`).
3. Deploy. Chaque push sur `main` redéploie ; les prix, eux, sont lus en direct sur GitHub.

## Ajouter une carte

1. Trouver son identifiant TCGdex : `https://api.tcgdex.net/v2/en/cards/<set>-<numéro>`
   (ex. [`sv03.5-199`](https://api.tcgdex.net/v2/en/cards/sv03.5-199) = Charizard ex SIR de 151).
2. L'ajouter dans `data/watchlist.json`, committer. Elle sera collectée au prochain passage.

## Lancer en local

```bash
mvn -f collector/pom.xml package
java -jar collector/target/collector.jar data/watchlist.json data/prices.csv
```

Lancement manuel sur GitHub : onglet **Actions** → *Collecte quotidienne des prix* → **Run workflow**.

## Roadmap

- [x] Étape 1 – Collecte quotidienne
- [x] Étape 2 – Alertes Discord (variation sur 7 jours, seuil de prix)
- [x] Étape 3 – Dashboard React sur GitHub Pages
- [ ] Étape 4 – Portefeuille détaillé, classements, arbitrage EU/US (après 60 jours d'historique)

Données : [TCGdex](https://tcgdex.dev) (prix Cardmarket et TCGplayer). Usage personnel, quotas respectés.

# Dresseur Capital

**Le Pokédex du collectionneur-investisseur Pokémon TCG.**

Dresseur Capital rassemble au même endroit tout ce qu'il faut savoir avant d'acheter une carte Pokémon :
son prix réel et son évolution, ce qu'elle a de chances de sortir d'un booster, et si c'est un bon moment pour l'acheter.
Le site ne vend rien. Il t'aide à décider, puis il t'envoie chez les vendeurs (Cardmarket, eBay, TCGplayer).

> Outil d'aide à la décision, pas un conseil financier. Les frais réels (commission, port, gradation)
> mangent souvent 15 à 25 % de la plus-value. Site de fan non officiel : Pokémon est une marque de
> Nintendo, Creatures et GAME FREAK (The Pokémon Company).

## Pourquoi ce site ?

Le marché des cartes Pokémon bouge vite, et l'information est éparpillée : les prix sont sur Cardmarket,
les taux de drop dans des articles de blog, l'historique nulle part. Dresseur Capital répond à trois questions simples :

1. **Combien vaut ma carte, et est-ce que ça monte ?** Suivi quotidien des prix, courbes et alertes.
2. **Qu'est-ce que je devrais acheter avec mon budget ?** Recommandations classées et expliquées.
3. **Vaut-il mieux ouvrir des boosters ou acheter la carte à l'unité ?** Taux de drop et valeur d'un booster.

Et comme c'est fait entre potes dresseurs : un quiz quotidien avec classement.

## Ce que tu peux faire

| Section | À quoi ça sert |
|---|---|
| 📋 **Ma watchlist** | Ta liste de cartes suivies, privée, avec le prix Cardmarket du jour, la variation sur 7 jours et ton portefeuille (prix d'achat, plus-value). Les prix sont relevés chaque nuit. |
| 🔔 **Bilan Discord quotidien** | Un seul message par jour dans le salon de ton serveur : l'humeur du marché, puis les alertes de chaque dresseur sous son nom (sans @), selon ses propres seuils : une carte qui monte (+X % sur 7 jours, confirmé 3 jours), qui baisse, ou qui passe sous le prix visé. |
| 📒 **Mon classeur** | Coche les cartes que tu possèdes dans chaque extension : barre de complétion (« 151 : 87/207 »), valeur de ta collection, et ce qu'il te manque trié de la moins chère à la plus chère. Une courbe montre la valeur du classeur jour par jour (30 jours, 90 jours, 1 an), reconstituée à partir des prix relevés chaque nuit et de la date d'ajout de chaque carte, avec la plus-value depuis l'ajout et les cartes qui ont le plus monté ou baissé. |
| 🇯🇵 **Cartes japonaises** | Dans « Collections », le bouton « Cartes japonaises » ouvre le catalogue japonais (121 extensions, de 1996 à 30th CELEBRATION) : chaque carte a sa propre fiche et son propre prix Cardmarket. On les coche dans le classeur comme les autres ; chaque nuit, le scan relève le prix de toutes les cartes des extensions japonaises présentes dans un classeur (`setcards-ja.json`). Les identifiants portent le préfixe `ja.` (ja.SV2a-201) pour ne jamais se mélanger avec les cartes internationales. |
| 🎯 **Focus Pokémon** | Choisis un Pokémon (Magicarpe, Pikachu, ton préféré par défaut) : toutes ses cartes, toutes extensions confondues (hors TCG Pocket), celles que tu as et celles qui te manquent, avec la valeur de chacune. |
| 📚 **Collections** | Toutes les extensions, de la plus récente à la plus ancienne, avec leurs cartes. Une recherche par nom de carte ou d'extension (`Dracaufeu`, `me6`, `30th`…). |
| 🎴 **Versions (1re édition, Shadowless…)** | Pour les cartes qui existent en plusieurs versions (set de base, Jungle…), tu indiques la langue (anglaise : Unlimited, Shadowless, 1st Edition ; française : Illimitée, 1re édition) et la version dans la fiche : le site prend le prix de cette version (Cardmarket ou TCGplayer via TCGdex), signale les prix « mixtes » quand Cardmarket regroupe plusieurs versions, et accepte ta propre cote. |
| 🃏 **Fiche carte** | Image, rareté, prix Cardmarket (tendance, moyennes 7 et 30 jours, prix bas) et TCGplayer, courbe d'historique, lien vers Cardmarket, bouton « Suivre ». |
| 🏆 **Faut-il la faire grader ?** | Dans chaque fiche carte : prix brut contre PSA 10 (et PSA 9), frais de grading, d'envoi et de revente, chances d'obtenir un 10. Verdict, gain moyen attendu et seuil de rentabilité. Prix gradés issus des ventes eBay (via PokemonPriceTracker) si la clé est configurée, sinon saisis à la main. |
| 📅 **Sorties** | Les prochaines extensions : compte à rebours, avant-premières, JCC Pokémon Live, ajout à ton agenda (.ics), notification la veille et ligne dans le bilan Discord. Liste tenue à la main dans `dashboard/shared/releases.json` (TCGdex n'ajoute une extension qu'à sa sortie). |
| 📈 **Investir** | Tu donnes un budget et sa répartition (automatique, un nombre de cartes, ou des montants précis comme « 200 + 100 »), un horizon, un profil, une stratégie (« acheter en baisse » : cartes sous leur moyenne du mois sans chute brutale, ou « suivre la tendance ») et l'état visé (Near Mint, Excellent… avec une décote type, les prix du marché mélangeant les états). Le site note toutes les cartes à 10 € ou plus et propose une carte par part, avec pour chacune le prix à atteindre pour rentrer dans tes frais. |
| 📦 **Scellé** | Benchmark des boosters, bundles, ETB, displays, UPC… des 24 dernières extensions : prix TCGplayer (converti en euros), annonces eBay France neuves en VF et en VA (prix bas, médiane, annonce la moins chère), source la moins chère en vert, liens de recherche Cardmarket, Amazon, Fnac et eBay. Vue par extension ou par produit (toutes les ETB côte à côte). |
| 🎴 **Taux de drop** | Pour 22 extensions Écarlate et Violet et Méga-Évolution : chances par rareté et par carte, valeur moyenne d'un booster, simulateur (booster, ETB, display) et coût moyen pour tirer chaque carte recherchée, comparé à son prix à l'unité. |
| 🎁 **Booster virtuel** | Depuis une extension (Collections ou Taux de drop) : on déchire le sachet, on retourne les 10 cartes une à une (4 communes, 3 peu communes, 2 reverses, puis la rare ou la « hit » tirée avec les vrais taux de drop), aura dorée et étincelles sur les grosses cartes, puis la valeur du booster comparée à son prix. |
| 🤝 **Échanges** | Chacun indique ses doubles et les cartes qu'il cherche (bouton dans la fiche carte) ; le site repère les échanges possibles entre potes, avec l'écart de valeur. |
| 🏅 **Badges et profil** | 8 badges d'arène (première capture, 25 cartes suivies, extension complète, 7 jours de Défi, 800 points, plus-value, échange trouvé, Maître Pokémon) sur un profil de dresseur que les potes consultent depuis le classement ou les échanges. |
| ❓ **Quiz** | *Quel est ce Pokémon ?* (silhouettes des 1 025 Pokémon), *Le Juste Prix* (devine le prix d'une carte) et le **défi du jour** : 10 questions identiques pour tous, une partie par jour, série de jours et classement des Dresseurs. |

À la première connexion, un **questionnaire de dresseur** (test de personnalité façon Donjon Mystère, ou choix direct)
fixe ton **type préféré**, qui donne sa couleur au site (en-tête, boutons, onglets), et ton **Pokémon préféré**,
qui t'accompagne dans l'en-tête, les chargements et le classement du quiz. Modifiable à tout moment en cliquant sur ton pseudo.

Les cartes ont un **reflet holographique** qui suit la souris ou le doigt. Cocher une carte lance une **animation de capture** (la Poké Ball tremble trois fois… clic !), et compléter une extension déclenche une **fête**. Ton **Pokémon partenaire** t'accompagne en bas de l'écran (sprite animé) et te parle quand tu cliques dessus ; on peut le ranger dans sa Poké Ball.

Quand tu regardes une extension, le bas de la page prend le **paysage de sa région en pixel art façon GBA** (herbes hautes de Kanto, pagode de Johto, plage de Hoenn, sapins de Sinnoh, ville d'Unys, tour Prisme de Kalos, volcan d'Alola, château de Galar, moulin de Paldea), en version nuit étoilée avec fenêtres allumées en mode sombre.

Sur la page d'accueil, un encart **« Le savais-tu ? »** donne chaque jour une anecdote Pokémon (jeux ou cartes), en trois langues.

Une **visite guidée** (driver.js) présente chaque section à la première visite ; le bouton **?** de l'en-tête la relance.

Le site est en **français, anglais et espagnol**, avec un mode **jour (Mentali)** et **nuit (Noctali)**.
Il s'**installe comme une appli** sur le téléphone (écran d'accueil, icône Pokédex) et peut envoyer chaque matin
un **rappel du Défi du jour** à ceux qui ne l'ont pas encore joué.
Chacun se connecte avec **Discord** pour avoir sa propre watchlist et apparaître au classement du quiz.
Les collections, Investir, les taux de drop et l'entraînement au quiz restent accessibles sans compte.

## D'où viennent les données ?

- **Prix et cartes** : [TCGdex](https://tcgdex.dev) (prix Cardmarket en euros et TCGplayer en dollars), relevés chaque nuit.
- **Images manquantes** : [pokemontcg.io](https://pokemontcg.io) en secours.
- **Taux de drop** : articles « Pull Rates » de TCGplayer (estimations sur des centaines ou milliers de boosters ouverts, pas des chiffres officiels).
- **Pokédex du quiz** (noms FR/EN/ES, types, illustrations) : [PokeAPI](https://pokeapi.co).
- **Taux de change USD → EUR** : Banque centrale européenne (via Frankfurter).

## Comment ça marche (technique)

```
Vercel (dossier dashboard/)
 ├─ site React (Vite)
 └─ api/*  fonctions Node.js / TypeScript ──► MongoDB Atlas
                                                  ▲
GitHub Actions (jobs Java, chaque nuit)            │
 ├─ collect.yml : prix de toutes les watchlists, alertes Discord
 └─ market.yml  : scan du marché (cartes ≥ 10 €, cartes des extensions « taux de drop »)
```

- **Front** (`dashboard/src`) : React 19, Recharts, traductions dans `src/locales.js`, thème dans `src/theme.js`.
- **API** (`dashboard/api`, `dashboard/server`) : connexion Discord (OAuth2, cookie de session signé),
  watchlist par utilisateur, marché, historique, taux de drop, quiz (`/api/quiz/daily|play|leaderboard|img`).
- **Logique partagée** front / API (`dashboard/shared`) : moteur Investir, taux de drop, quiz, Pokédex, testée avec `node:test`.
- **Jobs Java 21** (`collector/`) : collecte, alertes et scan du marché. `dashboard/scripts/sync.ts` fait
  l'aller-retour entre MongoDB et les fichiers que lisent les jobs.
- **Vidéo de présentation** : `public/trailer.mp4` (720p, 54 s, ~8 Mo) et `public/trailer-poster.jpg`, ouvertes par le bouton ▶ de l'en-tête et par la carte d'accueil des visiteurs non connectés (chargement au clic seulement).
- **Audience** : Vercel Web Analytics (sans cookie, pas de bandeau de consentement), visible dans le tableau de bord Vercel → projet → onglet Analytics.
- **MongoDB** : `cards`, `history`, `watchlist`, `users`, `alerts`, `meta`, `setcards`, `quizdays`, `quiz`, `owned` (classeur), `settotals`, `trades`, `push`, `graded`, `sealed`.

### Installer sa propre instance

1. **Vercel** : importer le repo, *Root Directory* `dashboard`. *Storage* → MongoDB Atlas (offre gratuite),
   qui crée `MONGODB_URI` (ou `MONGODB_URL`).
2. **Discord** ([Developer Portal](https://discord.com/developers/applications)) → OAuth2 → redirection
   `https://<ton-site>/api/auth/callback`. Sur Vercel : `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`,
   `SESSION_SECRET` (32 caractères ou plus), `APP_URL` (adresse du site, sans `/` final).
3. **GitHub** → *Settings → Secrets and variables → Actions* : `MONGODB_URI` (même valeur), et
   `DISCORD_WEBHOOK_URL` pour les alertes.
4. Vérifier `https://<ton-site>/api/health` : `db`, `discord` et `session` doivent être à `true`.
5. **Notifications (facultatif)** : générer une paire de clés une fois avec `npx web-push generate-vapid-keys`,
   puis `VAPID_PUBLIC_KEY` sur Vercel, et `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
   (`mailto:ton@adresse`) dans les secrets GitHub. Le workflow `push.yml` envoie le rappel chaque matin,
   et un rappel la veille de chaque sortie d'extension.
6. **Cote gradée (facultatif)** : clé gratuite sur [PokemonPriceTracker](https://www.pokemonpricetracker.com/api),
   à mettre dans `PPT_API_KEY` sur Vercel. L'offre gratuite (100 crédits par jour) est réservée aux projets
   personnels sans revenus (ni pub ni affiliation) ; le site limite les recherches (`PPT_DAILY_LOOKUPS`, 10 par défaut)
   et garde chaque cote une semaine en cache. La même clé, en secret GitHub `PPT_API_KEY`, donne les prix TCGplayer
   des produits scellés (`SEALED_CREDITS`, 50 crédits par jour par défaut : quelques extensions par jour, à tour de rôle).
7. **eBay (facultatif, page Scellé)** : créer une appli sur le [portail développeur eBay](https://developer.ebay.com),
   clés de production, puis `EBAY_CLIENT_ID` et `EBAY_CLIENT_SECRET` dans les secrets GitHub. Le scan du marché
   (`market.yml`) relève chaque nuit les annonces eBay France. Amazon et la Fnac n'ont pas d'API de prix ouverte :
   le site propose un lien de recherche.

### Développer en local

```bash
cd dashboard
npm install
npm test                 # tests (le test MongoDB tourne si MONGODB_URI_TEST est défini)
npm run dev:api          # API locale (avec les variables d'environnement ci-dessus)
npm run dev              # site sur http://localhost:5173

mvn -f collector/pom.xml package   # jobs Java
node scripts/build-pokedex.mjs     # régénère shared/pokedex.json depuis PokeAPI
```

Chaque PR passe la CI (`ci.yml`) : tests Java, tests et build du site, test d'intégration sur un vrai MongoDB.

## Idées pour la suite

- Produits scellés dans Investir (historique des prix, plus-value depuis la sortie)

# PokeInvest

Suivi du marché Pokémon TCG pour décider **quoi acheter, à quel prix, et quand revendre**.
Version 1 à 0 € : un job Java lancé chaque jour par GitHub Actions, un CSV comme base de données,
et (étape 3) un dashboard React statique sur GitHub Pages.

> Outil d'aide à la décision, pas un conseil financier. Les frais réels (commission, port, gradation)
> mangent souvent 15 à 25 % de la plus-value.

## Fonctionnement

```
GitHub Actions (06:17 UTC)
  └─ collector/ (Java 21)  ──►  API TCGdex (gratuite, sans clé)
        └─ ajoute l'instantané du jour à data/prices.csv  ──►  commit automatique
```

| Fichier | Rôle |
|---|---|
| `data/watchlist.json` | Cartes suivies : `id` TCGdex, `nom`, `achat` (prix d'achat, EUR), `alerte` (% sur 7 j) |
| `data/prices.csv` | Historique : `date,card_id,source,metric,price,currency`, une ligne par carte, source, métrique et jour |

Métriques collectées :

- `cardmarket` (EUR) : `trend`, `avg7`, `avg30`, `low` (+ variantes `-holo` si publiées)
- `tcgplayer` (USD) : `market-<variante>`, `low-<variante>` (ex. `market-holofoil`)

La collecte est idempotente : la relancer le même jour n'ajoute pas de doublons.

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
- [ ] Étape 2 – Alertes Discord (variation sur 7 jours)
- [ ] Étape 3 – Dashboard React sur GitHub Pages
- [ ] Étape 4 – Portefeuille détaillé, classements, arbitrage EU/US (après 60 jours d'historique)

Données : [TCGdex](https://tcgdex.dev) (prix Cardmarket et TCGplayer). Usage personnel, quotas respectés.

# Comparateur de prix — Extension Firefox (v1.2.0)

[English](./README.EN.MD)

Extension Firefox (Manifest V3) permettant de comparer instantanément les prix d'un produit sur **11 sites Amazon** et **38 enseignes e-commerce régionales** en survolant simplement son prix sur Amazon.

## Fonctionnalités

- **Interface multilingue (5 langues)** : Français, Anglais, Allemand, Espagnol et Italien — détection automatique de la langue de Firefox (`_locales/`) et sélecteur de langue instantané dans le popup.
- **Comparaison au survol** : passez la souris sur le prix d'une fiche produit ou d'une carte de recherche Amazon pour afficher un tableau comparatif flottant (isolé en Shadow DOM via l'API native `popover`).
- **11 places de marché Amazon** : France (`.fr`), Allemagne (`.de`), Italie (`.it`), Espagne (`.es`), Belgique (`.com.be`), Pays-Bas (`.nl`), Royaume-Uni (`.co.uk`), Pologne (`.pl`), Suède (`.se`), États-Unis (`.com`) et Canada (`.ca`).
- **Autres sites e-commerce par localisation** : 38 enseignes réparties sur 9 régions (ex. Fnac, Boulanger, Darty, Cdiscount, LDLC, Rakuten, Idealo en France ; MediaMarkt, Saturn, Otto, Cyberport en Allemagne ; Coolblue, Bol.com en Belgique/Pays-Bas ; PcComponentes, El Corte Inglés en Espagne ; Unieuro, MediaWorld en Italie ; Argos, Currys au Royaume-Uni ; Walmart, Best Buy, Target, Newegg aux États-Unis/Canada).
- **Liste déroulante de localisation** : changez de pays directement depuis le tableau au survol ou depuis le popup de l'extension (`Auto` s'adapte au site Amazon visité).
- **Filtres par source** : basculez entre `Tous`, `Amazon` et `Autres sites`.
- **Conversion de devises & écarts** : conversion automatique vers la devise du site actuel (taux `api.frankfurter.app` mis en cache 24 h avec taux de repli), mise en avant du **Meilleur prix** et calcul de l'écart en montant et en pourcentage.
- **Filtrage intelligent** : ignore les prix barrés sur Amazon et écarte les accessoires (coques, câbles, coussinets, etc.) sur les sites marchands ; propose un lien direct de recherche si un site applique une protection anti-bot.

## Installation dans Firefox

### Option 1 : Depuis la Release GitHub
1. Téléchargez `amazon_e-commerce_price_compare-1.2.0.zip` depuis la page **Releases** du dépôt.
2. Décompressez l'archive (ou chargez le `.zip` directement dans Firefox Developer Edition / Nightly).
3. Ouvrez `about:debugging#/runtime/this-firefox` dans Firefox.
4. Cliquez sur **Charger un module complémentaire temporaire…** et sélectionnez le fichier `manifest.json` (ou le `.zip`).

### Option 2 : Depuis les sources
```bash
npm install
npm run start:firefox
```

## Développement et tests

```bash
# Tests unitaires (21 tests)
npm test

# Linter Mozilla web-ext
npm run lint

# Build du paquet .zip dans dist/
npm run build

# Tests E2E dans Firefox headless (nécessite Firefox + geckodriver)
npm run test:e2e
```

## Structure du projet

```text
extension/
├── manifest.json            # Manifest V3 Firefox (>= 142.0)
├── background.js            # Requêtes parallèles, cache, conversion FX, streaming
├── content.js               # Détection au survol et tableau comparatif (Shadow DOM)
├── popup.html / .css / .js  # Popup de configuration (localisation, sites, cache)
├── icons/                   # Icônes SVG et PNG (48px, 96px)
└── shared/
    ├── sites.js             # Définition des 11 sites Amazon
    ├── retailers.js         # Catalogue des 38 sites e-commerce & 9 localisations
    ├── currency.js          # Conversion et formatage des devises
    ├── parser.js            # Extraction ASIN et prix Amazon
    └── retailer-parser.js   # Construction de requêtes et parsing JSON-LD / HTML
tests/
├── unit/                    # Tests unitaires Node (node:test)
└── e2e/                     # Tests E2E Selenium + Firefox
```

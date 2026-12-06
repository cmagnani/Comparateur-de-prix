# Price Comparator — Firefox Extension (v1.2.0)

[Français](./README.md)

Firefox extension (Manifest V3) to instantly compare product prices across **11 Amazon marketplaces** and **38 regional e-commerce retailers** simply by hovering over a price on Amazon.

## Features

- **Multilingual UI (5 languages)**: English, French, German, Spanish, and Italian — automatic Firefox UI language detection (`_locales/`) plus an instant language switcher in the popup.
- **Hover comparison**: Hover over a price on an Amazon product page or search result card to display a floating comparison table (isolated in a Shadow DOM using the native `popover` API).
- **11 Amazon marketplaces**: France (`.fr`), Germany (`.de`), Italy (`.it`), Spain (`.es`), Belgium (`.com.be`), Netherlands (`.nl`), United Kingdom (`.co.uk`), Poland (`.pl`), Sweden (`.se`), United States (`.com`), and Canada (`.ca`).
- **Regional e-commerce retailers**: 38 stores across 9 regions (e.g., Fnac, Boulanger, Darty, Cdiscount, LDLC, Rakuten, Idealo in France; MediaMarkt, Saturn, Otto, Cyberport in Germany; Coolblue, Bol.com in Belgium/Netherlands; PcComponentes, El Corte Inglés in Spain; Unieuro, MediaWorld in Italy; Argos, Currys in the UK; Walmart, Best Buy, Target, Newegg in the US/Canada).
- **Location dropdown**: Switch countries directly from the hover comparison table or from the extension popup (`Auto` adapts to the current Amazon site).
- **Source filters**: Toggle between `Tous` (All), `Amazon`, and `Autres sites` (Other sites).
- **Currency conversion & price differences**: Automatic conversion to the current site's currency (`api.frankfurter.app` rates cached for 24h with static fallback), highlighting the **Best price** and calculating absolute and percentage differences.
- **Smart filtering**: Ignores strikethrough prices on Amazon and filters out accessories (cases, cables, earpads, etc.) on external retailers; provides a direct clickable search link if a store uses anti-bot protection.

## Installation in Firefox

### Option 1: From GitHub Releases
1. Download `amazon_e-commerce_price_compare-1.2.0.zip` from the repository's **Releases** page.
2. Extract the archive (or load the `.zip` directly in Firefox Developer Edition / Nightly).
3. Open `about:debugging#/runtime/this-firefox` in Firefox.
4. Click **Load Temporary Add-on…** and select `manifest.json` (or the `.zip`).

### Option 2: From Source
```bash
npm install
npm run start:firefox
```

## Development & Testing

```bash
# Unit tests (21 tests)
npm test

# Mozilla web-ext linter
npm run lint

# Build .zip package into dist/
npm run build

# Headless Firefox E2E tests (requires Firefox + geckodriver)
npm run test:e2e
```

## Project Structure

```text
extension/
├── manifest.json            # Firefox Manifest V3 (>= 142.0)
├── background.js            # Parallel fetches, caching, FX conversion, streaming
├── content.js               # Hover detection & comparison table (Shadow DOM)
├── popup.html / .css / .js  # Settings popup (location, sites, cache)
├── icons/                   # SVG and PNG icons (48px, 96px)
└── shared/
    ├── sites.js             # 11 Amazon marketplaces configuration
    ├── retailers.js         # 38 e-commerce retailers & 9 locations catalog
    ├── currency.js          # Currency conversion and formatting
    ├── parser.js            # ASIN & Amazon price extraction
    └── retailer-parser.js   # Search query builder & JSON-LD / HTML parser
tests/
├── unit/                    # Node unit tests (node:test)
└── e2e/                     # Selenium + Firefox E2E tests
```

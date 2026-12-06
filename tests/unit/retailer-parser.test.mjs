import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  buildProductSearchQuery,
  detectRetailerBlock,
  isAccessoryMismatch,
  computeTitleRelevance,
  parseRetailerSearchHtml
} = require('../../extension/shared/retailer-parser.js');

test('buildProductSearchQuery cleans promo tags, deduplicates brand, and caps length', () => {
  const q = buildProductSearchQuery({
    brand: 'Sony',
    title: 'Sony WH-1000XM5 Casque Sans Fil [Édition 2026] — Réduction de bruit active, Bluetooth 5.3, Autonomie 30h'
  });
  assert.equal(q, 'Sony WH-1000XM5 Casque Sans Fil');

  const qWithBrand = buildProductSearchQuery({
    brand: 'Logitech',
    title: 'MX Master 3S Souris Sans Fil Ergonomique'
  });
  assert.match(qWithBrand, /^Logitech MX Master 3S/);
});

test('isAccessoryMismatch rejects accessories unless present in target title', () => {
  assert.equal(
    isAccessoryMismatch('Coussinets de rechange pour Casque Studio Pro', 'Casque Audio Sans Fil Pro'),
    true
  );
  assert.equal(
    isAccessoryMismatch('Coque de protection silicone', 'Casque Audio Sans Fil Pro'),
    true
  );
  assert.equal(
    isAccessoryMismatch('Coque transparente antichoc', 'Coque iPhone 16 Pro'),
    false
  );
});

test('computeTitleRelevance measures token overlap ignoring stopwords', () => {
  const high = computeTitleRelevance(
    'Casque Audio Sans Fil Studio Pro Noir',
    'Casque Audio Sans Fil Pro'
  );
  assert.ok(high >= 0.75);

  const low = computeTitleRelevance('Grille-pain inox 2 tranches', 'Casque Audio Sans Fil Pro');
  assert.equal(low, 0);
});

test('parseRetailerSearchHtml extracts JSON-LD product and rejects cheap accessory traps', () => {
  const html = `
    <html><head>
      <script type="application/ld+json">
      {
        "@context": "https://schema.org",
        "@type": "ItemList",
        "itemListElement": [
          {
            "@type": "ListItem",
            "position": 1,
            "item": {
              "@type": "Product",
              "name": "Coussinets de rechange pour Casque Studio Pro",
              "url": "/p/coussinets-123",
              "offers": { "@type": "Offer", "price": "12.99", "priceCurrency": "EUR" }
            }
          },
          {
            "@type": "ListItem",
            "position": 2,
            "item": {
              "@type": "Product",
              "name": "Casque Audio Sans Fil Pro Studio",
              "url": "/p/casque-studio-pro",
              "offers": { "@type": "Offer", "price": "104.99", "priceCurrency": "EUR" }
            }
          }
        ]
      }
      </script>
    </head><body></body></html>
  `;

  const res = parseRetailerSearchHtml(
    html,
    { id: 'fnac_fr', currency: 'EUR' },
    {
      query: 'Casque Audio Sans Fil Pro',
      targetTitle: 'Casque Audio Sans Fil Pro — Édition Studio',
      referencePriceInRetailerCurrency: 129.99,
      httpStatus: 200,
      searchUrl: 'https://www.fnac.com/SearchResult/ResultList.aspx?Search=Casque'
    }
  );

  assert.equal(res.status, 'ok');
  assert.equal(res.price, 104.99);
  assert.equal(res.url, 'https://www.fnac.com/p/casque-studio-pro');
  assert.equal(res.matchedTitle, 'Casque Audio Sans Fil Pro Studio');
});

test('parseRetailerSearchHtml extracts HTML product cards, detects blocks and no_match', () => {
  const htmlCards = `
    <html><body>
      <article class="product-card" data-price="124,99 €">
        <h2><a href="/produit/casque-pro">Casque Audio Sans Fil Pro</a></h2>
      </article>
    </body></html>
  `;
  const okRes = parseRetailerSearchHtml(
    htmlCards,
    { id: 'boulanger_fr', currency: 'EUR' },
    {
      query: 'Casque Audio Sans Fil Pro',
      referencePriceInRetailerCurrency: 129.99,
      searchUrl: 'https://www.boulanger.com/resultats?tr=Casque'
    }
  );
  assert.equal(okRes.status, 'ok');
  assert.equal(okRes.price, 124.99);
  assert.equal(okRes.url, 'https://www.boulanger.com/produit/casque-pro');

  assert.equal(detectRetailerBlock('Attention Required! | Cloudflare', 403), true);
  const blocked = parseRetailerSearchHtml(
    '<html>Cloudflare</html>',
    { id: 'cdiscount_fr', currency: 'EUR' },
    {
      query: 'Casque Audio Sans Fil Pro',
      httpStatus: 403,
      searchUrl: 'https://www.cdiscount.com/search/10/Casque.html'
    }
  );
  assert.equal(blocked.status, 'blocked');

  const noMatch = parseRetailerSearchHtml(
    '<html><body><article class="product-card" data-price="59,00 €"><h2>Machine à café</h2></article></body></html>',
    { id: 'darty_fr', currency: 'EUR' },
    {
      query: 'Casque Audio Sans Fil Pro',
      referencePriceInRetailerCurrency: 129.99,
      searchUrl: 'https://www.darty.com/nav/recherche?text=Casque'
    }
  );
  assert.equal(noMatch.status, 'no_match');
});

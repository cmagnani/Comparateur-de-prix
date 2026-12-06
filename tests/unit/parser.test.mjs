import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  isValidAsin,
  extractAsinFromUrl,
  parsePriceString,
  detectCaptchaOrBlock,
  parseAmazonProductHtml
} = require('../../extension/shared/parser.js');

test('isValidAsin and extractAsinFromUrl parse Amazon URLs', () => {
  assert.equal(isValidAsin('B09TEST123'), true);
  assert.equal(isValidAsin('short'), false);
  assert.equal(
    extractAsinFromUrl('https://www.amazon.fr/Some-Product/dp/b09test123/ref=sr_1_1?qid=1'),
    'B09TEST123'
  );
  assert.equal(
    extractAsinFromUrl('https://www.amazon.de/gp/product/B08N5WRWNW?th=1'),
    'B08N5WRWNW'
  );
  assert.equal(extractAsinFromUrl('https://www.amazon.fr/s?k=keyboard'), null);
});

test('parsePriceString handles European, UK/US, NBSP, and Polish/Swedish formats', () => {
  assert.equal(parsePriceString('129,99 €'), 129.99);
  assert.equal(parsePriceString('1\u202f299,99\u00a0€'), 1299.99);
  assert.equal(parsePriceString('1.299,90 €'), 1299.9);
  assert.equal(parsePriceString('£95.00'), 95.0);
  assert.equal(parsePriceString('$1,249.50'), 1249.5);
  assert.equal(parsePriceString('499,00 zł'), 499.0);
  assert.equal(parsePriceString('1 190,00 kr'), 1190.0);
  assert.equal(parsePriceString('CDN$ 199.99'), 199.99);
  assert.equal(parsePriceString('Gratuit'), null);
});

test('detectCaptchaOrBlock identifies 503 and Amazon captcha pages', () => {
  assert.equal(detectCaptchaOrBlock('<html></html>', 503), true);
  assert.equal(
    detectCaptchaOrBlock('<form action="/errors/validateCaptcha">Type the characters you see</form>', 200),
    true
  );
  assert.equal(detectCaptchaOrBlock('<html><body>Normal page</body></html>', 200), false);
});

test('parseAmazonProductHtml ignores strikethrough price and extracts modern corePrice', () => {
  const html = `
    <html><body>
      <div id="corePriceDisplay_desktop_feature_div">
        <span class="a-price a-text-price" data-a-strike="true">
          <span class="a-offscreen">199,99 €</span>
        </span>
        <span class="a-price priceToPay">
          <span class="a-offscreen">109,90 €</span>
          <span aria-hidden="true"><span class="a-price-whole">109,</span><span class="a-price-fraction">90</span></span>
        </span>
      </div>
      <div id="mir-layout-DELIVERY_BLOCK">Livraison GRATUITE demain</div>
    </body></html>
  `;
  const res = parseAmazonProductHtml(html, { currency: 'EUR' }, 200);
  assert.equal(res.status, 'ok');
  assert.equal(res.price, 109.9);
  assert.equal(res.shipping, 'Livraison gratuite');
});

test('parseAmazonProductHtml supports hidden input and JSON-LD fallbacks', () => {
  const htmlInput = `
    <html><body>
      <input type="hidden" id="twister-plus-price-data-price" value="84.50" />
    </body></html>
  `;
  const resInput = parseAmazonProductHtml(htmlInput, { currency: 'GBP' }, 200);
  assert.equal(resInput.status, 'ok');
  assert.equal(resInput.price, 84.5);

  const htmlJson = `
    <html><body>
      <script type="application/ld+json">{"offers":{"price":"249.00","priceCurrency":"EUR"}}</script>
    </body></html>
  `;
  const resJson = parseAmazonProductHtml(htmlJson, { currency: 'EUR' }, 200);
  assert.equal(resJson.status, 'ok');
  assert.equal(resJson.price, 249.0);
});

test('parseAmazonProductHtml detects unavailable and 404 products', () => {
  const unavailHtml = `<html><body><div id="availability"><span>Actuellement indisponible.</span></div></body></html>`;
  assert.equal(parseAmazonProductHtml(unavailHtml, { currency: 'EUR' }, 200).status, 'unavailable');
  assert.equal(parseAmazonProductHtml('Not Found', { currency: 'EUR' }, 404).status, 'not_found');
});

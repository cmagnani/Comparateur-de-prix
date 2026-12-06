import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  FALLBACK_RATES_EUR,
  convertCurrency,
  formatPrice,
  formatDiff
} = require('../../extension/shared/currency.js');

test('convertCurrency returns identical amount for same currency', () => {
  assert.equal(convertCurrency(129.99, 'EUR', 'EUR', FALLBACK_RATES_EUR), 129.99);
});

test('convertCurrency converts GBP and USD to EUR accurately', () => {
  const gbpToEur = convertCurrency(85, 'GBP', 'EUR', { EUR: 1, GBP: 0.85 });
  assert.ok(Math.abs(gbpToEur - 100) < 0.001);

  const usdToGbp = convertCurrency(108, 'USD', 'GBP', { EUR: 1, USD: 1.08, GBP: 0.85 });
  assert.ok(Math.abs(usdToGbp - 85) < 0.001);
});

test('formatPrice formats currency strings', () => {
  const fr = formatPrice(129.99, 'EUR', 'fr-FR');
  assert.match(fr, /129,99/);
  assert.match(fr, /€/);
});

test('formatDiff computes cheaper, expensive, and identical diffs', () => {
  const cheaper = formatDiff(109.99, 129.99, 'EUR', 'fr-FR');
  assert.equal(cheaper.direction, 'cheaper');
  assert.match(cheaper.text, /^-/);
  assert.match(cheaper.text, /20,00/);

  const expensive = formatDiff(149.99, 129.99, 'EUR', 'fr-FR');
  assert.equal(expensive.direction, 'expensive');
  assert.match(expensive.text, /^\+/);

  const same = formatDiff(129.99, 129.99, 'EUR', 'fr-FR');
  assert.equal(same.direction, 'same');
  assert.equal(same.text, 'Identique');
});

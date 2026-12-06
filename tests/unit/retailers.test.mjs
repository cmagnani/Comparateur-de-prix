import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  LOCATIONS,
  ECOMMERCE_RETAILERS,
  resolveLocation,
  getRetailersByLocation,
  getRetailerById,
  buildRetailerSearchUrl
} = require('../../extension/shared/retailers.js');

test('LOCATIONS and ECOMMERCE_RETAILERS cover all 9 target regions', () => {
  const regionIds = LOCATIONS.filter((l) => l.id !== 'auto').map((l) => l.id);
  assert.equal(regionIds.length, 9);
  for (const reg of regionIds) {
    const list = getRetailersByLocation(reg);
    assert.ok(list.length >= 3, `Expected >= 3 retailers for ${reg}`);
  }
  assert.ok(ECOMMERCE_RETAILERS.length >= 35);
});

test('resolveLocation maps auto to Amazon site country and honors explicit overrides', () => {
  assert.equal(resolveLocation('auto', 'fr'), 'fr');
  assert.equal(resolveLocation('auto', 'de'), 'de');
  assert.equal(resolveLocation('auto', 'com'), 'us');
  assert.equal(resolveLocation('auto', 'pl'), 'fr');
  assert.equal(resolveLocation('de', 'fr'), 'de');
  assert.equal(resolveLocation('us', 'fr'), 'us');
});

test('buildRetailerSearchUrl encodes search query and supports custom base URLs', () => {
  const fnac = getRetailerById('fnac_fr');
  assert.equal(
    buildRetailerSearchUrl(fnac, 'Sony WH-1000XM5'),
    'https://www.fnac.com/SearchResult/ResultList.aspx?Search=Sony%20WH-1000XM5'
  );
  assert.equal(
    buildRetailerSearchUrl(fnac, 'Casque Studio', 'http://127.0.0.1:4000/retailer/fnac_fr'),
    'http://127.0.0.1:4000/retailer/fnac_fr/SearchResult/ResultList.aspx?Search=Casque%20Studio'
  );
});

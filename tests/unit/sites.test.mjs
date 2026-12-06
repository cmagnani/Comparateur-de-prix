import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  AMAZON_SITES,
  DEFAULT_SETTINGS,
  getSiteByHost,
  getSiteById,
  getProductUrl
} = require('../../extension/shared/sites.js');

test('AMAZON_SITES contains expected European and international marketplaces', () => {
  assert.equal(AMAZON_SITES.length, 11);
  assert.ok(DEFAULT_SETTINGS.enabledSites.includes('fr'));
  assert.ok(DEFAULT_SETTINGS.enabledSites.includes('de'));
  assert.ok(DEFAULT_SETTINGS.enabledSites.includes('uk'));
});

test('getSiteByHost resolves both www and bare hostnames', () => {
  assert.equal(getSiteByHost('www.amazon.fr')?.id, 'fr');
  assert.equal(getSiteByHost('amazon.de')?.id, 'de');
  assert.equal(getSiteByHost('WWW.AMAZON.CO.UK')?.id, 'uk');
  assert.equal(getSiteByHost('www.amazon.com.be')?.id, 'be');
  assert.equal(getSiteByHost('example.com'), null);
});

test('getProductUrl builds canonical and custom override URLs', () => {
  const de = getSiteById('de');
  assert.equal(getProductUrl(de, 'b09test123'), 'https://www.amazon.de/dp/B09TEST123');
  assert.equal(
    getProductUrl(de, 'b09test123', 'http://127.0.0.1:4500/de/'),
    'http://127.0.0.1:4500/de/dp/B09TEST123'
  );
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCALES_DIR = path.resolve(__dirname, '../../extension/_locales');

const require = createRequire(import.meta.url);
const {
  SUPPORTED_LANGUAGES,
  TRANSLATIONS,
  resolveLanguage,
  getLocaleForLanguage,
  t
} = require('../../extension/shared/i18n.js');

test('TRANSLATIONS has 100% key parity across en, fr, de, es, and it', () => {
  const langs = SUPPORTED_LANGUAGES.filter((l) => l.id !== 'auto').map((l) => l.id);
  assert.deepEqual(langs, ['en', 'fr', 'de', 'es', 'it']);

  const enKeys = Object.keys(TRANSLATIONS.en).sort();
  for (const lang of langs) {
    assert.ok(TRANSLATIONS[lang], `Missing language dictionary: ${lang}`);
    assert.deepEqual(
      Object.keys(TRANSLATIONS[lang]).sort(),
      enKeys,
      `Translation keys mismatch for language: ${lang}`
    );
  }
});

test('all _locales messages.json files are valid and define extName and extDescription', async () => {
  for (const lang of ['en', 'fr', 'de', 'es', 'it']) {
    const filePath = path.join(LOCALES_DIR, lang, 'messages.json');
    const raw = await fs.readFile(filePath, 'utf8');
    const data = JSON.parse(raw);
    assert.ok(data.extName?.message?.trim(), `Missing extName in ${lang}`);
    assert.ok(data.extDescription?.message?.trim(), `Missing extDescription in ${lang}`);
  }
});

test('resolveLanguage and getLocaleForLanguage handle auto, regional variants, and fallback', () => {
  assert.equal(resolveLanguage('fr', 'en-US'), 'fr');
  assert.equal(resolveLanguage('de', 'fr-FR'), 'de');
  assert.equal(resolveLanguage('auto', 'fr-FR'), 'fr');
  assert.equal(resolveLanguage('auto', 'de-AT'), 'de');
  assert.equal(resolveLanguage('auto', 'es-MX'), 'es');
  assert.equal(resolveLanguage('auto', 'it-IT'), 'it');
  assert.equal(resolveLanguage('auto', 'ja-JP'), 'en');
  assert.equal(getLocaleForLanguage('fr'), 'fr-FR');
  assert.equal(getLocaleForLanguage('en'), 'en-US');
  assert.equal(getLocaleForLanguage('unknown'), 'en-US');
});

test('t() interpolates parameters and falls back safely', () => {
  assert.equal(t('bestPrice', 'en'), 'Best price');
  assert.equal(t('bestPrice', 'de'), 'Bester Preis');
  assert.equal(
    t('footerSearch', 'en', { query: 'Sony WH-1000XM5' }),
    'Search: "Sony WH-1000XM5"'
  );
  assert.equal(t('unknownKey', 'fr'), 'unknownKey');
});

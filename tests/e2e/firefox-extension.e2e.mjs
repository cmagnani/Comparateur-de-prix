import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Builder, By, Key, until } from 'selenium-webdriver';
import firefox from 'selenium-webdriver/firefox.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../..');
const EXTENSION_DIR = path.join(ROOT_DIR, 'extension');
const ARTIFACTS_DIR = path.join(__dirname, 'artifacts');
const GECKODRIVER_PATH = '/tmp/geckodriver-0.37.1';
const FIREFOX_BIN = '/usr/bin/firefox';

function renderMockProductPage({
  siteId,
  asin,
  title,
  priceHtml,
  strikeHtml = '',
  delivery = 'Livraison GRATUITE',
  availabilityHtml = ''
}) {
  return `<!doctype html>
<html lang="fr" data-apc-mock-site="${siteId}">
<head>
  <meta charset="utf-8">
  <title>${title} - Amazon.${siteId}</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 0; background: #fff; color: #0f1111; }
    .nav { background: #131921; color: #fff; padding: 12px 24px; font-weight: bold; }
    .container { max-width: 960px; margin: 32px auto; padding: 0 20px; display: grid; grid-template-columns: 280px 1fr; gap: 32px; }
    .thumb { width: 280px; height: 280px; background: linear-gradient(135deg, #f3f4f6, #e5e7eb); border-radius: 10px; display: flex; align-items: center; justify-content: center; color: #565959; font-weight: bold; }
    h1 { font-size: 22px; margin: 0 0 12px; }
    .price-row { display: flex; align-items: baseline; gap: 12px; margin: 16px 0; }
    .a-price.priceToPay { font-size: 28px; font-weight: 700; color: #0f1111; display: inline-block; }
    .a-offscreen { position: absolute; left: -9999px; }
    .a-text-price { text-decoration: line-through; color: #565959; font-size: 16px; }
  </style>
</head>
<body>
  <header class="nav">amazon.${siteId}</header>
  <main class="container" data-asin="${asin}">
    <div class="thumb">Image Produit (${asin})</div>
    <div>
      <h1 id="productTitle">${title}</h1>
      <div id="corePriceDisplay_desktop_feature_div">
        <div class="price-row">
          ${strikeHtml}
          ${priceHtml}
        </div>
      </div>
      ${availabilityHtml}
      <div id="mir-layout-DELIVERY_BLOCK">${delivery}</div>
    </div>
  </main>
</body>
</html>`;
}

function renderMockSearchPage() {
  return `<!doctype html>
<html lang="fr" data-apc-mock-site="fr">
<head>
  <meta charset="utf-8">
  <title>Résultats Amazon.fr</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 24px; }
    .grid { display: flex; gap: 20px; }
    .card { border: 1px solid #d5d9d9; border-radius: 8px; padding: 16px; width: 260px; }
    .a-offscreen { position: absolute; left: -9999px; }
    .a-price { font-size: 20px; font-weight: bold; }
  </style>
</head>
<body>
  <h1>Résultats de recherche</h1>
  <div class="grid">
    <article class="card" data-asin="B09TEST123">
      <h2>Casque Audio Sans Fil Pro</h2>
      <span class="a-price priceToPay"><span class="a-offscreen">129,99 €</span><span aria-hidden="true">129,99 €</span></span>
    </article>
    <article class="card" data-asin="B09CARD002">
      <h2>Souris Ergonomique</h2>
      <span class="a-price priceToPay"><span class="a-offscreen">49,90 €</span><span aria-hidden="true">49,90 €</span></span>
    </article>
  </div>
</body>
</html>`;
}

function renderJsonLdRetailerHtml(items) {
  const payload = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      item: {
        '@type': 'Product',
        name: item.name,
        url: item.url,
        offers: {
          '@type': 'Offer',
          price: String(item.price),
          priceCurrency: item.currency || 'EUR'
        }
      }
    }))
  };
  return `<!doctype html><html><head><script type="application/ld+json">${JSON.stringify(payload)}</script></head><body></body></html>`;
}

function startMockServer() {
  const server = http.createServer((req, res) => {
    const urlObj = new URL(req.url, 'http://127.0.0.1');
    const reqPath = urlObj.pathname;

    // Amazon mock routes
    if (reqPath === '/fr/dp/B09TEST123') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        renderMockProductPage({
          siteId: 'fr',
          asin: 'B09TEST123',
          title: 'Casque Audio Sans Fil Pro — Édition Studio',
          strikeHtml: `<span class="a-price a-text-price" data-a-strike="true"><span class="a-offscreen">179,99 €</span><span aria-hidden="true">179,99 €</span></span>`,
          priceHtml: `<span id="fr-main-price" class="a-price priceToPay"><span class="a-offscreen">129,99 €</span><span aria-hidden="true"><span class="a-price-whole">129,</span><span class="a-price-fraction">99</span><span> €</span></span></span>`
        })
      );
      return;
    }

    if (reqPath === '/fr/s') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(renderMockSearchPage());
      return;
    }

    if (reqPath === '/de/dp/B09TEST123') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        renderMockProductPage({
          siteId: 'de',
          asin: 'B09TEST123',
          title: 'Studio Kabelloser Kopfhörer',
          priceHtml: `<span class="a-price priceToPay"><span class="a-offscreen">109,90 €</span></span>`,
          delivery: 'Gratisversand morgen'
        })
      );
      return;
    }

    if (reqPath === '/it/dp/B09TEST123') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        renderMockProductPage({
          siteId: 'it',
          asin: 'B09TEST123',
          title: 'Cuffie Studio Wireless',
          priceHtml: `<span class="a-price priceToPay"><span class="a-offscreen">134,50 €</span></span>`,
          delivery: 'Consegna gratuita'
        })
      );
      return;
    }

    if (reqPath === '/es/dp/B09TEST123') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        renderMockProductPage({
          siteId: 'es',
          asin: 'B09TEST123',
          title: 'Auriculares Studio',
          priceHtml: '',
          availabilityHtml: `<div id="availability"><span>No disponible.</span></div>`
        })
      );
      return;
    }

    if (reqPath === '/uk/dp/B09TEST123') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        renderMockProductPage({
          siteId: 'uk',
          asin: 'B09TEST123',
          title: 'Wireless Studio Headphones',
          priceHtml: `<span class="a-price priceToPay"><span class="a-offscreen">£95.00</span></span>`,
          delivery: 'FREE delivery'
        })
      );
      return;
    }

    if (reqPath === '/nl/dp/B09TEST123') {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<html><body>Not Found</body></html>');
      return;
    }

    if (reqPath === '/be/dp/B09TEST123') {
      res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<html><body><form action="/errors/validateCaptcha">Type the characters you see</form></body></html>');
      return;
    }

    if (reqPath === '/de/dp/B09CARD002') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        renderMockProductPage({
          siteId: 'de',
          asin: 'B09CARD002',
          title: 'Ergonomische Maus',
          priceHtml: `<span class="a-price priceToPay"><span class="a-offscreen">44,90 €</span></span>`
        })
      );
      return;
    }

    // French e-commerce retailer routes
    if (reqPath.startsWith('/retailer/fnac_fr/')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        renderJsonLdRetailerHtml([
          { name: 'Coussinets de rechange pour Casque Audio Sans Fil Pro', price: 12.99, url: '/p/coussinets' },
          { name: 'Casque Audio Sans Fil Pro Studio', price: 104.99, url: '/p/casque-pro' }
        ])
      );
      return;
    }

    if (reqPath.startsWith('/retailer/boulanger_fr/')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        `<!doctype html><html><body><article class="product-card" data-price="124,99 €"><h2><a href="/p/boulanger-casque">Casque Audio Sans Fil Pro</a></h2></article></body></html>`
      );
      return;
    }

    if (reqPath.startsWith('/retailer/cdiscount_fr/')) {
      res.writeHead(403, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<html><body>Attention Required! | Cloudflare</body></html>');
      return;
    }

    if (reqPath.startsWith('/retailer/ldlc_fr/')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        renderJsonLdRetailerHtml([
          { name: 'Casque Audio Sans Fil Pro', price: 139.95, url: '/fiche/ldlc-casque' }
        ])
      );
      return;
    }

    // German e-commerce retailer routes
    if (reqPath.startsWith('/retailer/mediamarkt_de/')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        renderJsonLdRetailerHtml([
          { name: 'Casque Audio Sans Fil Pro Studio', price: 99.0, url: '/de/product/casque' }
        ])
      );
      return;
    }

    if (reqPath.startsWith('/retailer/otto_de/')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        renderJsonLdRetailerHtml([
          { name: 'Casque Audio Sans Fil Pro', price: 119.0, url: '/p/otto-casque' }
        ])
      );
      return;
    }

    if (reqPath.startsWith('/retailer/')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<!doctype html><html><body><p>Aucun résultat pertinent</p></body></html>');
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<html><body><div id="availability"><span>Unavailable</span></div></body></html>');
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function createTempExtensionWithLocalhost(baseUrl, language = 'fr') {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'apc-ext-test-'));
  await fs.cp(EXTENSION_DIR, tmpDir, { recursive: true });

  const overrides = {
    fr: `${baseUrl}/fr`,
    de: `${baseUrl}/de`,
    it: `${baseUrl}/it`,
    es: `${baseUrl}/es`,
    be: `${baseUrl}/be`,
    nl: `${baseUrl}/nl`,
    uk: `${baseUrl}/uk`,
    fnac_fr: `${baseUrl}/retailer/fnac_fr`,
    cdiscount_fr: `${baseUrl}/retailer/cdiscount_fr`,
    boulanger_fr: `${baseUrl}/retailer/boulanger_fr`,
    darty_fr: `${baseUrl}/retailer/darty_fr`,
    ldlc_fr: `${baseUrl}/retailer/ldlc_fr`,
    rakuten_fr: `${baseUrl}/retailer/rakuten_fr`,
    idealo_fr: `${baseUrl}/retailer/idealo_fr`,
    mediamarkt_de: `${baseUrl}/retailer/mediamarkt_de`,
    saturn_de: `${baseUrl}/retailer/saturn_de`,
    otto_de: `${baseUrl}/retailer/otto_de`,
    cyberport_de: `${baseUrl}/retailer/cyberport_de`,
    idealo_de: `${baseUrl}/retailer/idealo_de`
  };

  const seedCode = `
    (async () => {
      const ext = globalThis.browser || globalThis.chrome;
      await ext.storage.local.set({
        apcSettings: { language: ${JSON.stringify(language)} },
        apcTestOverrides: ${JSON.stringify(overrides)},
        apcFxCache: {
          rates: { EUR: 1, GBP: 0.85, USD: 1.08, PLN: 4.3, SEK: 11.4, CAD: 1.48 },
          fetchedAt: Date.now()
        }
      });
    })();
  `;
  await fs.writeFile(path.join(tmpDir, 'test-seed.js'), seedCode);

  const manifestPath = path.join(tmpDir, 'manifest.json');
  const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
  manifest.host_permissions.push('http://127.0.0.1/*');
  manifest.content_scripts[0].matches.push('http://127.0.0.1/*');
  manifest.background.scripts.unshift('test-seed.js');
  await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2));
  return tmpDir;
}

async function createFirefoxDriver() {
  const options = new firefox.Options()
    .setBinary(FIREFOX_BIN)
    .addArguments('--headless', '--width=1280', '--height=800');
  const service = new firefox.ServiceBuilder(GECKODRIVER_PATH);
  const driver = await new Builder()
    .forBrowser('firefox')
    .setFirefoxOptions(options)
    .setFirefoxService(service)
    .build();
  await driver.manage().window().setRect({ width: 1280, height: 800 });
  return driver;
}

async function readPopoverState(driver, minRows = 1) {
  return driver.executeScript(
    `
    const minRows = arguments[0];
    const host = document.getElementById('apc-hover-host');
    if (!host || !host.shadowRoot) return null;
    const pop = host.shadowRoot.getElementById('apc-popover');
    if (!pop || !pop.classList.contains('apc-open')) return null;
    const caption = host.shadowRoot.getElementById('apc-caption')?.textContent || '';
    if (!caption || caption.includes('…')) return null;
    const rows = Array.from(host.shadowRoot.querySelectorAll('tbody tr'));
    if (rows.length < minRows) return null;
    const select = host.shadowRoot.getElementById('apc-location-select');
    return {
      caption,
      selectedLocation: select ? select.value : null,
      rect: pop.getBoundingClientRect(),
      rows: rows.map((tr) => ({
        site: tr.querySelector('th a')?.textContent?.trim() || tr.querySelector('th')?.textContent?.trim(),
        href: tr.querySelector('th a')?.getAttribute('href'),
        price: tr.querySelectorAll('td')[0]?.textContent?.trim(),
        diff: tr.querySelectorAll('td')[1]?.textContent?.trim(),
        status: tr.querySelectorAll('td')[2]?.textContent?.trim(),
        classes: tr.className
      }))
    };
    `,
    minRows
  );
}

async function runMockE2E() {
  console.log('=== Suite A: Multi-Country Amazon + Regional E-Commerce E2E ===');
  await fs.mkdir(ARTIFACTS_DIR, { recursive: true });
  const { server, baseUrl } = await startMockServer();
  const tempExtDir = await createTempExtensionWithLocalhost(baseUrl);
  const driver = await createFirefoxDriver();

  try {
    await driver.installAddon(tempExtDir, true);
    await new Promise((r) => setTimeout(r, 500));

    // 1. Product page hover test (location = auto -> FR)
    await driver.get(`${baseUrl}/fr/dp/B09TEST123`);
    const priceEl = await driver.wait(until.elementLocated(By.id('fr-main-price')), 5000);
    await driver.actions({ async: true }).move({ origin: priceEl }).perform();

    const frState = await driver.wait(() => readPopoverState(driver, 14), 10000);
    console.log('FR Caption:', frState.caption);
    console.table(frState.rows);

    assert.equal(frState.rows.length, 14, 'Expected 7 Amazon + 7 French retailers');
    assert.match(frState.rows[0].site, /Fnac/, 'Fnac (104,99 €) should rank #1');
    assert.match(frState.rows[0].status, /Meilleur prix/);
    assert.match(frState.rows[0].diff, /^-25,00/);

    const deAmazonRow = frState.rows.find((r) => r.site.includes('Amazon.de'));
    assert.ok(deAmazonRow);
    assert.match(deAmazonRow.price, /109,90/);

    const cdiscountRow = frState.rows.find((r) => r.site.includes('Cdiscount'));
    assert.ok(cdiscountRow);
    assert.match(cdiscountRow.status, /Voir sur le site/);

    const frShot = await driver.takeScreenshot();
    const frShotPath = path.join(ARTIFACTS_DIR, 'e2e-hover-ecommerce-fr.png');
    await fs.writeFile(frShotPath, frShot, 'base64');
    console.log('Saved FR screenshot:', frShotPath);

    // 2. Test source filter pills ('amazon', 'ecommerce', 'all')
    await driver.executeScript(`
      const sr = document.getElementById('apc-hover-host').shadowRoot;
      sr.querySelector('button[data-filter="ecommerce"]').click();
    `);
    const ecomOnly = await readPopoverState(driver, 7);
    assert.equal(ecomOnly.rows.length, 7, 'Ecommerce filter should display 7 FR retailers');

    await driver.executeScript(`
      const sr = document.getElementById('apc-hover-host').shadowRoot;
      sr.querySelector('button[data-filter="all"]').click();
    `);

    // 3. Test Location Dropdown inside the open hovercard: switch to 'de' (Allemagne)
    await driver.executeScript(`
      const sr = document.getElementById('apc-hover-host').shadowRoot;
      const sel = sr.getElementById('apc-location-select');
      sel.value = 'de';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    `);

    const deState = await driver.wait(async () => {
      const st = await readPopoverState(driver, 12);
      if (!st) return null;
      const hasMediaMarkt = st.rows.some((r) => r.site && r.site.includes('MediaMarkt DE'));
      return hasMediaMarkt ? st : null;
    }, 10000, 'Location dropdown switch to Germany did not update table');

    console.log('DE Caption:', deState.caption);
    console.table(deState.rows);

    assert.equal(deState.selectedLocation, 'de');
    assert.equal(deState.rows.length, 12, 'Expected 7 Amazon + 5 German retailers');
    assert.match(deState.rows[0].site, /MediaMarkt DE/, 'MediaMarkt DE (99,00 €) should rank #1');
    assert.match(deState.rows[0].status, /Meilleur prix/);
    assert.ok(deState.rows.some((r) => r.site.includes('Otto') && r.price.includes('119,00')));

    const deShot = await driver.takeScreenshot();
    const deShotPath = path.join(ARTIFACTS_DIR, 'e2e-hover-ecommerce-de.png');
    await fs.writeFile(deShotPath, deShot, 'base64');
    console.log('Saved DE screenshot:', deShotPath);

    // 4. Press Escape to dismiss
    await driver.actions({ async: true }).sendKeys(Key.ESCAPE).perform();
    await new Promise((r) => setTimeout(r, 200));
    const afterEsc = await driver.executeScript(`
      const pop = document.getElementById('apc-hover-host')?.shadowRoot?.getElementById('apc-popover');
      return Boolean(pop && pop.classList.contains('apc-open'));
    `);
    assert.equal(afterEsc, false, 'Escape should close popover');

    // 5. Search results card hover test (second product card ASIN B09CARD002)
    await driver.get(`${baseUrl}/fr/s`);
    const secondCardPrice = await driver.wait(
      until.elementLocated(By.css('[data-asin="B09CARD002"] .priceToPay')),
      5000
    );
    await driver.actions({ async: true }).move({ origin: secondCardPrice }).perform();

    const searchCardState = await driver.wait(async () => {
      const host = await driver.executeScript(`
        const h = document.getElementById('apc-hover-host');
        if (!h || !h.shadowRoot) return null;
        const pop = h.shadowRoot.getElementById('apc-popover');
        if (!pop || !pop.classList.contains('apc-open')) return null;
        const pill = h.shadowRoot.getElementById('apc-asin-pill')?.textContent;
        const caption = h.shadowRoot.getElementById('apc-caption')?.textContent || '';
        if (!caption || caption.includes('…')) return null;
        return { pill, caption };
      `);
      return host;
    }, 10000);

    assert.equal(searchCardState.pill, 'B09CARD002');
    console.log('Suite A1 (FR) passed!');
  } finally {
    await driver.quit();
    await fs.rm(tempExtDir, { recursive: true, force: true });
  }

  console.log('=== Suite A2: English (i18n) UI E2E ===');
  const tempEnDir = await createTempExtensionWithLocalhost(baseUrl, 'en');
  const enDriver = await createFirefoxDriver();
  try {
    await enDriver.installAddon(tempEnDir, true);
    await new Promise((r) => setTimeout(r, 500));

    await enDriver.get(`${baseUrl}/fr/dp/B09TEST123`);
    const enPriceEl = await enDriver.wait(until.elementLocated(By.id('fr-main-price')), 5000);
    await enDriver.actions({ async: true }).move({ origin: enPriceEl }).perform();

    const enState = await enDriver.wait(() => readPopoverState(enDriver, 14), 10000);
    const uiLabels = await enDriver.executeScript(`
      const sr = document.getElementById('apc-hover-host').shadowRoot;
      return {
        headerTitle: sr.querySelector('.apc-title')?.textContent,
        locLabel: sr.querySelector('.apc-loc-label')?.textContent,
        otherFilter: sr.querySelector('button[data-filter="ecommerce"]')?.textContent
      };
    `);

    assert.equal(uiLabels.headerTitle, 'Price Comparator');
    assert.equal(uiLabels.locLabel, 'Location:');
    assert.equal(uiLabels.otherFilter, 'Other sites');
    assert.match(enState.caption, /^Comparison across 14 sites/);
    assert.match(enState.rows[0].status, /Best price/);
    assert.ok(enState.rows.some((r) => r.status.includes('Current site')));
    assert.ok(enState.rows.some((r) => r.status.includes('See on site')));

    const enShot = await enDriver.takeScreenshot();
    const enShotPath = path.join(ARTIFACTS_DIR, 'e2e-hover-i18n-en.png');
    await fs.writeFile(enShotPath, enShot, 'base64');
    console.log('Saved EN i18n screenshot:', enShotPath);
    console.log('Suite A2 (EN i18n) passed!');
  } finally {
    await enDriver.quit();
    server.close();
    await fs.rm(tempEnDir, { recursive: true, force: true });
  }
}

await runMockE2E();

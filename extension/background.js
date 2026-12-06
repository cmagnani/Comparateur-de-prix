(function () {
  'use strict';

  const ext = globalThis.browser || globalThis.chrome;
  const {
    AMAZON_SITES,
    DEFAULT_SETTINGS,
    getSiteById,
    getProductUrl,
    FALLBACK_RATES_EUR,
    convertCurrency,
    parseAmazonProductHtml,
    resolveLocation,
    getRetailersByLocation,
    getRetailerById,
    buildRetailerSearchUrl,
    buildProductSearchQuery,
    parseRetailerSearchHtml
  } = globalThis.AmazonPriceCompare;

  const FX_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
  const FETCH_TIMEOUT_MS = 10000;
  const MAX_CACHE_ENTRIES = 400;
  const ERROR_CACHE_TTL_MS = 60 * 1000;

  const memoryPriceCache = new Map();
  const inFlightRequests = new Map();
  let fxCache = null;

  async function getSettings() {
    const stored = await ext.storage.local.get('apcSettings');
    const raw = (stored && stored.apcSettings) || {};
    return {
      enabled: typeof raw.enabled === 'boolean' ? raw.enabled : DEFAULT_SETTINGS.enabled,
      enabledSites: Array.isArray(raw.enabledSites)
        ? raw.enabledSites
        : DEFAULT_SETTINGS.enabledSites.slice(),
      convertCurrency:
        typeof raw.convertCurrency === 'boolean'
          ? raw.convertCurrency
          : DEFAULT_SETTINGS.convertCurrency,
      cacheTtlMinutes:
        typeof raw.cacheTtlMinutes === 'number' && raw.cacheTtlMinutes > 0
          ? raw.cacheTtlMinutes
          : DEFAULT_SETTINGS.cacheTtlMinutes,
      location: typeof raw.location === 'string' ? raw.location : DEFAULT_SETTINGS.location,
      language: typeof raw.language === 'string' ? raw.language : DEFAULT_SETTINGS.language,
      enableEcommerce:
        typeof raw.enableEcommerce === 'boolean'
          ? raw.enableEcommerce
          : DEFAULT_SETTINGS.enableEcommerce,
      disabledRetailers: Array.isArray(raw.disabledRetailers)
        ? raw.disabledRetailers
        : DEFAULT_SETTINGS.disabledRetailers.slice()
    };
  }

  async function getTestOverrides() {
    const stored = await ext.storage.local.get('apcTestOverrides');
    return (stored && stored.apcTestOverrides) || null;
  }

  async function getFxRates() {
    const now = Date.now();
    if (fxCache && now - fxCache.fetchedAt < FX_CACHE_TTL_MS) {
      return fxCache.rates;
    }

    const stored = await ext.storage.local.get('apcFxCache');
    if (stored && stored.apcFxCache && now - stored.apcFxCache.fetchedAt < FX_CACHE_TTL_MS) {
      fxCache = stored.apcFxCache;
      return fxCache.rates;
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch('https://api.frankfurter.app/latest?from=EUR', {
        credentials: 'omit',
        signal: controller.signal
      });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        if (data && data.rates) {
          const rates = Object.assign({}, FALLBACK_RATES_EUR, data.rates, { EUR: 1 });
          fxCache = { rates, fetchedAt: now };
          await ext.storage.local.set({ apcFxCache: fxCache });
          return rates;
        }
      }
    } catch (_err) {
      // Fall back to static rates if offline or request fails
    }

    return Object.assign({}, FALLBACK_RATES_EUR);
  }

  async function loadPersistedPriceCache() {
    if (memoryPriceCache.size > 0) return;
    const stored = await ext.storage.local.get('apcPriceCache');
    const persisted = (stored && stored.apcPriceCache) || {};
    const now = Date.now();
    for (const [key, entry] of Object.entries(persisted)) {
      if (entry && entry.expiresAt > now) {
        memoryPriceCache.set(key, entry);
      }
    }
  }

  async function persistPriceCache() {
    const now = Date.now();
    const entries = [];
    for (const [key, entry] of memoryPriceCache.entries()) {
      if (entry && entry.expiresAt > now) {
        entries.push([key, entry]);
      } else {
        memoryPriceCache.delete(key);
      }
    }
    if (entries.length > MAX_CACHE_ENTRIES) {
      entries.sort((a, b) => b[1].fetchedAt - a[1].fetchedAt);
      const trimmed = entries.slice(0, MAX_CACHE_ENTRIES);
      memoryPriceCache.clear();
      for (const [k, v] of trimmed) {
        memoryPriceCache.set(k, v);
      }
    }
    const obj = {};
    for (const [k, v] of memoryPriceCache.entries()) {
      obj[k] = v;
    }
    await ext.storage.local.set({ apcPriceCache: obj });
  }

  async function runCachedFetch(cacheKey, ttlOkMs, forceRefresh, fetcher) {
    await loadPersistedPriceCache();

    const now = Date.now();
    if (!forceRefresh) {
      const cached = memoryPriceCache.get(cacheKey);
      if (cached && cached.expiresAt > now) {
        return { result: cached.result, cached: true };
      }
    }

    if (!forceRefresh && inFlightRequests.has(cacheKey)) {
      const result = await inFlightRequests.get(cacheKey);
      return { result, cached: false };
    }

    const reqPromise = (async () => {
      try {
        const parsed = await fetcher();
        const isTransientFailure =
          parsed.status === 'captcha' || parsed.status === 'blocked' || parsed.status === 'error';
        const ttlMs = isTransientFailure ? ERROR_CACHE_TTL_MS : ttlOkMs;

        memoryPriceCache.set(cacheKey, {
          result: parsed,
          fetchedAt: Date.now(),
          expiresAt: Date.now() + ttlMs
        });
        persistPriceCache().catch(() => {});
        return parsed;
      } finally {
        inFlightRequests.delete(cacheKey);
      }
    })();

    inFlightRequests.set(cacheKey, reqPromise);
    const result = await reqPromise;
    return { result, cached: false };
  }

  async function fetchAmazonSitePrice(site, asin, cacheTtlMinutes, forceRefresh, testOverrides) {
    const cacheKey = `amazon:${asin}:${site.id}`;
    const customBase = testOverrides && testOverrides[site.id];
    const url = getProductUrl(site, asin, customBase);

    return runCachedFetch(cacheKey, cacheTtlMinutes * 60 * 1000, forceRefresh, async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
      try {
        const res = await fetch(url, {
          method: 'GET',
          credentials: 'omit',
          redirect: 'follow',
          signal: controller.signal,
          headers: { Accept: 'text/html,application/xhtml+xml' }
        });
        const html = await res.text();
        const parsed = parseAmazonProductHtml(html, site, res.status);
        parsed.url = url;
        parsed.fetchedAt = Date.now();
        return parsed;
      } catch (err) {
        const isTimeout = err && err.name === 'AbortError';
        return {
          status: 'error',
          price: null,
          currency: site.currency,
          shipping: null,
          prime: false,
          url,
          errorCode: isTimeout ? 'timeout' : 'network',
          fetchedAt: Date.now()
        };
      } finally {
        clearTimeout(timer);
      }
    });
  }

  async function fetchRetailerPrice(
    retailer,
    asin,
    searchQuery,
    targetTitle,
    referencePriceInRetailerCurrency,
    cacheTtlMinutes,
    forceRefresh,
    testOverrides
  ) {
    const cacheKey = `retailer:${retailer.id}:${asin}:${searchQuery}`;
    const customBase = testOverrides && testOverrides[retailer.id];
    const searchUrl = buildRetailerSearchUrl(retailer, searchQuery, customBase);

    return runCachedFetch(cacheKey, cacheTtlMinutes * 60 * 1000, forceRefresh, async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
      try {
        const res = await fetch(searchUrl, {
          method: 'GET',
          credentials: 'omit',
          redirect: 'follow',
          signal: controller.signal,
          headers: { Accept: 'text/html,application/xhtml+xml' }
        });
        const html = await res.text();
        const parsed = parseRetailerSearchHtml(html, retailer, {
          query: searchQuery,
          targetTitle,
          referencePriceInRetailerCurrency,
          httpStatus: res.status,
          searchUrl
        });
        parsed.searchUrl = searchUrl;
        parsed.fetchedAt = Date.now();
        return parsed;
      } catch (err) {
        const isTimeout = err && err.name === 'AbortError';
        return {
          status: 'error',
          price: null,
          currency: retailer.currency,
          url: searchUrl,
          searchUrl,
          matchedTitle: null,
          shipping: null,
          errorCode: isTimeout ? 'timeout' : 'network',
          fetchedAt: Date.now()
        };
      } finally {
        clearTimeout(timer);
      }
    });
  }

  ext.runtime.onConnect.addListener((port) => {
    if (port.name !== 'apc-compare') return;

    let disconnected = false;
    port.onDisconnect.addListener(() => {
      disconnected = true;
    });

    const safePost = (msg) => {
      if (disconnected) return;
      try {
        port.postMessage(msg);
      } catch (_err) {
        disconnected = true;
      }
    };

    port.onMessage.addListener(async (msg) => {
      if (!msg || msg.type !== 'COMPARE_ASIN') return;

      const asin = String(msg.asin || '').trim().toUpperCase();
      const currentSiteId = msg.currentSiteId;
      const currentPrice = typeof msg.currentPrice === 'number' ? msg.currentPrice : null;
      const productInfo = msg.productInfo || {};
      const forceRefresh = Boolean(msg.forceRefresh);
      const locationOverride = msg.locationOverride;

      const [settings, rates, testOverrides] = await Promise.all([
        getSettings(),
        getFxRates(),
        getTestOverrides()
      ]);

      const currentSite = getSiteById(currentSiteId);
      const effectiveLocation = resolveLocation(
        locationOverride || settings.location,
        currentSiteId
      );

      const enabledAmazonSet = new Set(settings.enabledSites);
      const amazonTargets = AMAZON_SITES.filter(
        (site) => site.id !== currentSiteId && enabledAmazonSet.has(site.id)
      ).map((site) => ({
        id: site.id,
        sourceType: 'amazon',
        host: site.host,
        flag: site.flag,
        label: site.label,
        country: site.country,
        currency: site.currency,
        locale: site.locale,
        url: getProductUrl(site, asin, testOverrides && testOverrides[site.id])
      }));

      const searchQuery = buildProductSearchQuery(productInfo, false);
      const disabledRetailersSet = new Set(settings.disabledRetailers || []);
      const retailerTargets =
        settings.enableEcommerce && searchQuery
          ? getRetailersByLocation(effectiveLocation)
              .filter((r) => !disabledRetailersSet.has(r.id))
              .map((r) => ({
                id: r.id,
                sourceType: 'ecommerce',
                host: r.host,
                flag: r.flag,
                label: r.name,
                region: r.region,
                currency: r.currency,
                locale: r.locale,
                url: buildRetailerSearchUrl(r, searchQuery, testOverrides && testOverrides[r.id])
              }))
          : [];

      safePost({
        type: 'INIT',
        asin,
        currentSiteId,
        effectiveLocation,
        selectedLocation: locationOverride || settings.location,
        query: searchQuery,
        sites: amazonTargets,
        retailers: retailerTargets,
        rates,
        settings
      });

      const amazonJobs = amazonTargets.map(async (siteMeta) => {
        const site = getSiteById(siteMeta.id);
        const { result, cached } = await fetchAmazonSitePrice(
          site,
          asin,
          settings.cacheTtlMinutes,
          forceRefresh,
          testOverrides
        );
        safePost({
          type: 'SITE_RESULT',
          asin,
          sourceType: 'amazon',
          siteId: site.id,
          result,
          cached
        });
      });

      const retailerJobs = retailerTargets.map(async (retailerMeta) => {
        const retailer = getRetailerById(retailerMeta.id);
        const refPriceInRetailerCurrency =
          currentPrice !== null && currentSite
            ? convertCurrency(currentPrice, currentSite.currency, retailer.currency, rates)
            : null;
        const { result, cached } = await fetchRetailerPrice(
          retailer,
          asin,
          searchQuery,
          productInfo.title || searchQuery,
          refPriceInRetailerCurrency,
          settings.cacheTtlMinutes,
          forceRefresh,
          testOverrides
        );
        safePost({
          type: 'SITE_RESULT',
          asin,
          sourceType: 'ecommerce',
          siteId: retailer.id,
          result,
          cached
        });
      });

      await Promise.allSettled([...amazonJobs, ...retailerJobs]);

      safePost({
        type: 'DONE',
        asin
      });
    });
  });

  ext.runtime.onMessage.addListener((msg) => {
    if (!msg || !msg.type) return undefined;

    if (msg.type === 'GET_SETTINGS') {
      return getSettings();
    }

    if (msg.type === 'SAVE_SETTINGS') {
      return ext.storage.local.set({ apcSettings: msg.settings }).then(() => ({ ok: true }));
    }

    if (msg.type === 'CLEAR_CACHE') {
      memoryPriceCache.clear();
      return ext.storage.local.remove(['apcPriceCache', 'apcFxCache']).then(() => ({ ok: true }));
    }

    if (msg.type === 'GET_CACHE_STATS') {
      return loadPersistedPriceCache().then(() => ({
        count: memoryPriceCache.size
      }));
    }

    return undefined;
  });
})();

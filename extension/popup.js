(function () {
  'use strict';

  const ext = globalThis.browser || globalThis.chrome;
  const {
    AMAZON_SITES,
    DEFAULT_SETTINGS,
    LOCATIONS,
    getLocationById,
    getRetailersByLocation,
    SUPPORTED_LANGUAGES,
    getBrowserUiLanguage,
    resolveLanguage,
    t
  } = globalThis.AmazonPriceCompare;

  const toggleEnabledEl = document.getElementById('toggle-enabled');
  const selectLanguageEl = document.getElementById('select-language');
  const selectLocationEl = document.getElementById('select-location');
  const locationHintEl = document.getElementById('location-hint');
  const toggleEcommerceEl = document.getElementById('toggle-ecommerce');
  const toggleCurrencyEl = document.getElementById('toggle-currency');
  const sitesGridEl = document.getElementById('sites-grid');
  const retailersGridEl = document.getElementById('retailers-grid');
  const resetSitesBtn = document.getElementById('btn-reset-sites');
  const clearCacheBtn = document.getElementById('btn-clear-cache');
  const cacheStatusEl = document.getElementById('cache-status');

  let currentSettings = Object.assign({}, DEFAULT_SETTINGS);
  let lastCacheCount = null;

  function activeLang() {
    return resolveLanguage(currentSettings.language, getBrowserUiLanguage());
  }

  async function saveSettings() {
    await ext.runtime.sendMessage({
      type: 'SAVE_SETTINGS',
      settings: currentSettings
    });
  }

  function renderLanguageOptions() {
    const lang = activeLang();
    const frag = document.createDocumentFragment();
    for (const item of SUPPORTED_LANGUAGES) {
      const opt = document.createElement('option');
      opt.value = item.id;
      opt.textContent = item.labelKey ? t(item.labelKey, lang) : item.nativeName;
      frag.appendChild(opt);
    }
    selectLanguageEl.replaceChildren(frag);
    selectLanguageEl.value = currentSettings.language || 'auto';
  }

  function renderLocationOptions() {
    const lang = activeLang();
    const frag = document.createDocumentFragment();
    for (const loc of LOCATIONS) {
      const opt = document.createElement('option');
      opt.value = loc.id;
      opt.textContent = `${loc.flag} ${t(`loc_${loc.id}`, lang)}`;
      frag.appendChild(opt);
    }
    selectLocationEl.replaceChildren(frag);
    selectLocationEl.value = currentSettings.location || 'auto';
    updateLocationHint();
  }

  function updateLocationHint() {
    const lang = activeLang();
    const loc = currentSettings.location || 'auto';
    if (loc === 'auto') {
      locationHintEl.textContent = t('locationHintAuto', lang);
    } else {
      const info = getLocationById(loc);
      const locName = info ? `${info.flag} ${t(`loc_${info.id}`, lang)}` : loc;
      locationHintEl.textContent = t('locationHintSelected', lang, { location: locName });
    }
  }

  function renderCacheText() {
    const lang = activeLang();
    if (lastCacheCount === null) {
      cacheStatusEl.textContent = t('cacheUnavailable', lang);
      return;
    }
    const key = lastCacheCount === 1 ? 'cacheCountSingular' : 'cacheCountPlural';
    cacheStatusEl.textContent = t(key, lang, { count: lastCacheCount });
  }

  function applyPopupI18n() {
    const lang = activeLang();
    document.documentElement.lang = lang;

    for (const el of document.querySelectorAll('[data-i18n]')) {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = t(key, lang);
    }
    for (const el of document.querySelectorAll('[data-i18n-aria]')) {
      const key = el.getAttribute('data-i18n-aria');
      if (key) el.setAttribute('aria-label', t(key, lang));
    }
    for (const el of document.querySelectorAll('[data-i18n-title]')) {
      const key = el.getAttribute('data-i18n-title');
      if (key) el.setAttribute('title', t(key, lang));
    }

    renderLanguageOptions();
    renderLocationOptions();
    if (lastCacheCount !== null) renderCacheText();
  }

  function renderSites() {
    const enabledSet = new Set(currentSettings.enabledSites);
    const frag = document.createDocumentFragment();

    for (const site of AMAZON_SITES) {
      const label = document.createElement('label');
      label.className = 'site-item';

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.value = site.id;
      cb.checked = enabledSet.has(site.id);
      cb.addEventListener('change', async () => {
        const nextSet = new Set(currentSettings.enabledSites);
        if (cb.checked) {
          nextSet.add(site.id);
        } else {
          nextSet.delete(site.id);
        }
        currentSettings.enabledSites = AMAZON_SITES.filter((s) => nextSet.has(s.id)).map(
          (s) => s.id
        );
        await saveSettings();
      });

      const flag = document.createElement('span');
      flag.textContent = site.flag;

      const name = document.createElement('span');
      name.textContent = site.label.replace('Amazon.', '.');

      const curr = document.createElement('span');
      curr.className = 'site-curr';
      curr.textContent = site.currency;

      label.append(cb, flag, name, curr);
      frag.appendChild(label);
    }

    sitesGridEl.replaceChildren(frag);
  }

  function renderRetailers() {
    const previewLoc =
      currentSettings.location && currentSettings.location !== 'auto'
        ? currentSettings.location
        : 'fr';
    const retailers = getRetailersByLocation(previewLoc);
    const disabledSet = new Set(currentSettings.disabledRetailers || []);

    retailersGridEl.classList.toggle('is-disabled', !currentSettings.enableEcommerce);

    const frag = document.createDocumentFragment();
    for (const ret of retailers) {
      const label = document.createElement('label');
      label.className = 'site-item';

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.value = ret.id;
      cb.checked = !disabledSet.has(ret.id);
      cb.addEventListener('change', async () => {
        const nextDisabled = new Set(currentSettings.disabledRetailers || []);
        if (cb.checked) {
          nextDisabled.delete(ret.id);
        } else {
          nextDisabled.add(ret.id);
        }
        currentSettings.disabledRetailers = Array.from(nextDisabled);
        await saveSettings();
      });

      const flag = document.createElement('span');
      flag.textContent = ret.flag;

      const name = document.createElement('span');
      name.textContent = ret.name;

      const curr = document.createElement('span');
      curr.className = 'site-curr';
      curr.textContent = ret.currency;

      label.append(cb, flag, name, curr);
      frag.appendChild(label);
    }

    retailersGridEl.replaceChildren(frag);
  }

  async function refreshCacheStats() {
    try {
      const stats = await ext.runtime.sendMessage({ type: 'GET_CACHE_STATS' });
      lastCacheCount = stats && typeof stats.count === 'number' ? stats.count : 0;
    } catch (_err) {
      lastCacheCount = null;
    }
    renderCacheText();
  }

  async function init() {
    try {
      const loaded = await ext.runtime.sendMessage({ type: 'GET_SETTINGS' });
      if (loaded) {
        currentSettings = Object.assign({}, DEFAULT_SETTINGS, loaded);
      }
    } catch (_err) {
      // Keep defaults
    }

    toggleEnabledEl.checked = Boolean(currentSettings.enabled);
    toggleEcommerceEl.checked = Boolean(currentSettings.enableEcommerce);
    toggleCurrencyEl.checked = Boolean(currentSettings.convertCurrency);

    applyPopupI18n();
    renderSites();
    renderRetailers();
    await refreshCacheStats();

    toggleEnabledEl.addEventListener('change', async () => {
      currentSettings.enabled = toggleEnabledEl.checked;
      await saveSettings();
    });

    selectLanguageEl.addEventListener('change', async () => {
      currentSettings.language = selectLanguageEl.value || 'auto';
      applyPopupI18n();
      await saveSettings();
    });

    selectLocationEl.addEventListener('change', async () => {
      currentSettings.location = selectLocationEl.value || 'auto';
      updateLocationHint();
      renderRetailers();
      await saveSettings();
    });

    toggleEcommerceEl.addEventListener('change', async () => {
      currentSettings.enableEcommerce = toggleEcommerceEl.checked;
      renderRetailers();
      await saveSettings();
    });

    toggleCurrencyEl.addEventListener('change', async () => {
      currentSettings.convertCurrency = toggleCurrencyEl.checked;
      await saveSettings();
    });

    resetSitesBtn.addEventListener('click', async () => {
      currentSettings.enabledSites = DEFAULT_SETTINGS.enabledSites.slice();
      renderSites();
      await saveSettings();
    });

    clearCacheBtn.addEventListener('click', async () => {
      await ext.runtime.sendMessage({ type: 'CLEAR_CACHE' });
      await refreshCacheStats();
      clearCacheBtn.textContent = t('cacheCleared', activeLang());
      setTimeout(() => {
        clearCacheBtn.textContent = t('clearCacheBtn', activeLang());
      }, 1200);
    });
  }

  init();
})();

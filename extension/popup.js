(function () {
  'use strict';

  const ext = globalThis.browser || globalThis.chrome;
  const {
    AMAZON_SITES,
    DEFAULT_SETTINGS,
    LOCATIONS,
    getLocationById,
    getRetailersByLocation
  } = globalThis.AmazonPriceCompare;

  const toggleEnabledEl = document.getElementById('toggle-enabled');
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

  async function saveSettings() {
    await ext.runtime.sendMessage({
      type: 'SAVE_SETTINGS',
      settings: currentSettings
    });
  }

  function renderLocationOptions() {
    const frag = document.createDocumentFragment();
    for (const loc of LOCATIONS) {
      const opt = document.createElement('option');
      opt.value = loc.id;
      opt.textContent = `${loc.flag} ${loc.label}`;
      frag.appendChild(opt);
    }
    selectLocationEl.replaceChildren(frag);
    selectLocationEl.value = currentSettings.location || 'auto';
    updateLocationHint();
  }

  function updateLocationHint() {
    const loc = currentSettings.location || 'auto';
    if (loc === 'auto') {
      locationHintEl.textContent =
        "Aperçu France ci-dessous — s'adapte automatiquement au site Amazon visité.";
    } else {
      const info = getLocationById(loc);
      locationHintEl.textContent = info
        ? `Sites e-commerce affichés pour : ${info.flag} ${info.label}.`
        : '';
    }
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
      const count = stats && typeof stats.count === 'number' ? stats.count : 0;
      cacheStatusEl.textContent = `Cache : ${count} prix mémorisé${count > 1 ? 's' : ''}`;
    } catch (_err) {
      cacheStatusEl.textContent = 'Cache : indisponible';
    }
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
    renderLocationOptions();
    renderSites();
    renderRetailers();
    await refreshCacheStats();

    toggleEnabledEl.addEventListener('change', async () => {
      currentSettings.enabled = toggleEnabledEl.checked;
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
      clearCacheBtn.textContent = 'Vidé ✓';
      setTimeout(() => {
        clearCacheBtn.textContent = 'Vider le cache';
      }, 1200);
    });
  }

  init();
})();

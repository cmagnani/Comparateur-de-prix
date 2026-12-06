(function () {
  'use strict';

  const ext = globalThis.browser || globalThis.chrome;
  const {
    DEFAULT_SETTINGS,
    getSiteByHost,
    getSiteById,
    getProductUrl,
    FALLBACK_RATES_EUR,
    convertCurrency,
    formatPrice,
    formatDiff,
    isValidAsin,
    extractAsinFromUrl,
    parsePriceString,
    LOCATIONS,
    getLocationById,
    resolveLocation,
    getBrowserUiLanguage,
    resolveLanguage,
    getLocaleForLanguage,
    t
  } = globalThis.AmazonPriceCompare;

  function resolveCurrentSite() {
    const hostname = window.location.hostname;
    const byHost = getSiteByHost(hostname);
    if (byHost) return byHost;

    if (hostname === '127.0.0.1' || hostname === 'localhost') {
      const mockId = document.documentElement && document.documentElement.dataset.apcMockSite;
      if (mockId) return getSiteById(mockId);
    }
    return null;
  }

  const currentSite = resolveCurrentSite();
  if (!currentSite) return;

  const OPEN_DELAY_MS = 180;
  const CLOSE_DELAY_MS = 280;
  const TRIGGER_SELECTOR = [
    '.priceToPay',
    '.apexPriceToPay',
    '.a-price',
    '#priceblock_ourprice',
    '#priceblock_dealprice',
    '#priceblock_saleprice',
    '#price_inside_buybox',
    '#newBuyBoxPrice'
  ].join(', ');

  let settings = Object.assign({}, DEFAULT_SETTINGS);
  let fxRates = Object.assign({}, FALLBACK_RATES_EUR);
  let testOverrides = null;

  let activeAnchorEl = null;
  let activeAsin = null;
  let activeCurrentPrice = null;
  let activeProductInfo = null;
  let activeQuery = '';
  let activeEffectiveLocation = resolveLocation(DEFAULT_SETTINGS.location, currentSite.id);
  let activeSourceFilter = 'all';
  let activeLang = resolveLanguage(DEFAULT_SETTINGS.language, getBrowserUiLanguage());

  let amazonResults = new Map();
  let retailerResults = new Map();
  let targetAmazonSites = [];
  let targetRetailers = [];
  let isLoading = false;
  let activePort = null;

  let openTimer = null;
  let closeTimer = null;
  let isHoveringAnchor = false;
  let isHoveringPopover = false;
  let isSelectInteracting = false;
  let isPopoverOpen = false;

  let shadowHost = null;
  let shadowRoot = null;
  let popoverEl = null;
  let headerTitleEl = null;
  let captionEl = null;
  let tbodyEl = null;
  let footnoteEl = null;
  let refreshBtn = null;
  let closeBtnEl = null;
  let locLabelEl = null;
  let locationSelectEl = null;
  let filterGroupEl = null;
  let colHeaderEls = [];
  let filterButtons = new Map();

  function refreshActiveLanguage() {
    activeLang = resolveLanguage(settings.language, getBrowserUiLanguage());
  }

  function applyOverlayLanguage() {
    if (!shadowRoot) return;
    if (headerTitleEl) headerTitleEl.textContent = t('appTitle', activeLang);
    if (refreshBtn) {
      refreshBtn.textContent = t('refreshBtn', activeLang);
      refreshBtn.title = t('refreshTitle', activeLang);
    }
    if (closeBtnEl) closeBtnEl.setAttribute('aria-label', t('closeAria', activeLang));
    if (locLabelEl) locLabelEl.textContent = t('locationLabel', activeLang);
    if (locationSelectEl) {
      for (const opt of locationSelectEl.options) {
        const loc = getLocationById(opt.value);
        if (loc) {
          opt.textContent = `${loc.flag} ${t(`loc_${loc.id}`, activeLang)}`;
        }
      }
    }
    if (filterGroupEl) filterGroupEl.setAttribute('aria-label', t('filterAria', activeLang));
    const filterKeyMap = { all: 'filterAll', amazon: 'filterAmazon', ecommerce: 'filterOther' };
    for (const [id, btn] of filterButtons.entries()) {
      btn.textContent = t(filterKeyMap[id], activeLang);
    }
    const colKeys = ['colSite', 'colPrice', 'colDiff', 'colStatus'];
    for (let i = 0; i < colHeaderEls.length; i += 1) {
      if (colHeaderEls[i]) colHeaderEls[i].textContent = t(colKeys[i], activeLang);
    }
  }

  function loadInitialSettings() {
    ext.storage.local
      .get(['apcSettings', 'apcTestOverrides'])
      .then((stored) => {
        if (stored && stored.apcSettings) {
          settings = Object.assign({}, DEFAULT_SETTINGS, stored.apcSettings);
        }
        if (stored && stored.apcTestOverrides) {
          testOverrides = stored.apcTestOverrides;
        }
        refreshActiveLanguage();
        injectHintStyle();
        syncLocationSelect();
        applyOverlayLanguage();
      })
      .catch(() => {});
  }

  ext.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    if (changes.apcSettings) {
      settings = Object.assign({}, DEFAULT_SETTINGS, changes.apcSettings.newValue || {});
      refreshActiveLanguage();
      injectHintStyle();
      syncLocationSelect();
      applyOverlayLanguage();
      if (!settings.enabled && isPopoverOpen) {
        closePopover();
      } else if (isPopoverOpen && activeAsin) {
        renderTable();
      }
    }
    if (changes.apcTestOverrides) {
      testOverrides = changes.apcTestOverrides.newValue || null;
    }
  });

  function syncLocationSelect() {
    if (!locationSelectEl) return;
    const val = settings.location || 'auto';
    if (locationSelectEl.value !== val) {
      locationSelectEl.value = val;
    }
  }

  function injectHintStyle() {
    const existing = document.getElementById('apc-page-hint-style');
    if (!settings.enabled) {
      if (existing) existing.remove();
      return;
    }
    if (existing) return;

    const style = document.createElement('style');
    style.id = 'apc-page-hint-style';
    style.textContent = `
      .priceToPay:not([data-a-strike="true"]),
      .apexPriceToPay:not([data-a-strike="true"]),
      .a-price:not([data-a-strike="true"]):not(.a-text-price):not(.a-price-unit),
      #priceblock_ourprice,
      #priceblock_dealprice,
      #priceblock_saleprice,
      #price_inside_buybox,
      #newBuyBoxPrice {
        cursor: help;
        text-decoration-line: underline;
        text-decoration-style: dotted;
        text-decoration-color: rgba(255, 153, 0, 0.55);
        text-underline-offset: 3px;
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function ensureShadowOverlay() {
    if (shadowHost && document.documentElement.contains(shadowHost)) return;

    shadowHost = document.createElement('div');
    shadowHost.id = 'apc-hover-host';
    shadowRoot = shadowHost.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = `
      :host {
        all: initial;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen, Ubuntu, sans-serif;
        color-scheme: light;
      }

      *, *::before, *::after {
        box-sizing: border-box;
      }

      #apc-popover {
        position: fixed;
        inset: auto;
        margin: 0;
        padding: 0;
        border: 1px solid #d5d9d9;
        border-radius: 10px;
        background: #ffffff;
        color: #0f1111;
        box-shadow: 0 14px 36px rgba(15, 17, 17, 0.24), 0 2px 6px rgba(15, 17, 17, 0.12);
        width: min(620px, calc(100vw - 16px));
        max-height: min(580px, calc(100vh - 16px));
        overflow: hidden;
        font-size: 13px;
        line-height: 1.4;
        z-index: 2147483647;
        opacity: 0;
        transform: translateY(-4px) scale(0.98);
      }

      #apc-popover:is(:popover-open, .apc-open) {
        display: flex;
        flex-direction: column;
        opacity: 1;
        transform: translateY(0) scale(1);
      }

      @starting-style {
        #apc-popover:is(:popover-open, .apc-open) {
          opacity: 0;
          transform: translateY(-6px) scale(0.97);
        }
      }

      @media (prefers-reduced-motion: no-preference) {
        #apc-popover {
          transition: opacity, transform, display, overlay;
          transition-duration: 0.16s;
          transition-behavior: allow-discrete;
        }
      }

      .apc-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 10px 12px;
        background: #131921;
        color: #ffffff;
      }

      .apc-title-group {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
      }

      .apc-brand-dot {
        width: 10px;
        height: 10px;
        border-radius: 50%;
        background: #ff9900;
        flex-shrink: 0;
      }

      .apc-title {
        font-weight: 700;
        font-size: 13px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .apc-asin-pill {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 11px;
        background: #232f3e;
        color: #ff9900;
        padding: 2px 6px;
        border-radius: 4px;
        flex-shrink: 0;
      }

      .apc-actions {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }

      .apc-btn {
        appearance: none;
        border: 1px solid rgba(255, 255, 255, 0.22);
        background: rgba(255, 255, 255, 0.08);
        color: #ffffff;
        border-radius: 6px;
        padding: 3px 8px;
        font-size: 12px;
        cursor: pointer;
        line-height: 1.3;
      }

      .apc-btn:hover {
        background: rgba(255, 255, 255, 0.18);
      }

      .apc-btn:focus-visible {
        outline: 2px solid #ff9900;
        outline-offset: 1px;
      }

      .apc-controls-bar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 8px 12px;
        background: #232f3e;
        color: #ffffff;
        border-top: 1px solid rgba(255, 255, 255, 0.08);
      }

      .apc-loc-wrap {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 12px;
      }

      .apc-loc-label {
        color: #d5d9d9;
        font-weight: 500;
        white-space: nowrap;
      }

      .apc-select {
        font-family: inherit;
        font-size: 12px;
        color: #0f1111;
        background: #ffffff;
        border: 1px solid #d5d9d9;
        border-radius: 6px;
        padding: 3px 8px;
        cursor: pointer;
        max-width: 195px;
      }

      .apc-select:focus-visible {
        outline: 2px solid #ff9900;
        outline-offset: 1px;
      }

      .apc-filter-group {
        display: inline-flex;
        align-items: center;
        background: rgba(255, 255, 255, 0.08);
        padding: 2px;
        border-radius: 7px;
        gap: 2px;
      }

      .apc-filter-btn {
        appearance: none;
        border: none;
        background: transparent;
        color: #d5d9d9;
        font-family: inherit;
        font-size: 11.5px;
        font-weight: 600;
        padding: 3px 8px;
        border-radius: 5px;
        cursor: pointer;
        white-space: nowrap;
      }

      .apc-filter-btn:hover {
        color: #ffffff;
      }

      .apc-filter-btn[aria-selected="true"] {
        background: #ff9900;
        color: #131921;
      }

      .apc-filter-btn:focus-visible {
        outline: 2px solid #ff9900;
        outline-offset: 1px;
      }

      .table-wrapper {
        overflow: auto;
        max-inline-size: 100%;
        max-block-size: 420px;
        container-type: inline-size;
      }

      table {
        width: 100%;
        border-collapse: separate;
        border-spacing: 0;
        font-size: 13px;
      }

      caption {
        text-align: left;
        padding: 7px 12px;
        font-size: 12px;
        color: #565959;
        background: #f7f8f8;
        border-bottom: 1px solid #e7e7e7;
      }

      thead {
        position: sticky;
        inset-block-start: 0;
        z-index: 2;
        background: #f0f2f2;
      }

      th[scope="col"] {
        text-align: left;
        font-weight: 600;
        font-size: 11px;
        text-transform: uppercase;
        letter-spacing: 0.03em;
        color: #565959;
        padding: 7px 10px;
        border-bottom: 1px solid #d5d9d9;
        white-space: nowrap;
      }

      tbody tr {
        background: #ffffff;
      }

      tbody tr:hover {
        background: #f7fafa;
      }

      tbody tr.is-best {
        background: #f2fbf4;
      }

      tbody tr.is-current {
        background: #fff9ed;
      }

      tbody th[scope="row"],
      tbody td {
        padding: 8px 10px;
        border-bottom: 1px solid #eaeded;
        vertical-align: middle;
        text-align: left;
      }

      tbody th[scope="row"] {
        font-weight: 600;
      }

      .site-cell {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }

      .site-link {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        color: #007185;
        text-decoration: none;
        font-weight: 600;
        white-space: nowrap;
      }

      .site-link:hover {
        color: #c7511f;
        text-decoration: underline;
      }

      .site-flag {
        font-size: 15px;
      }

      .site-sub {
        font-size: 10.5px;
        color: #565959;
        font-weight: 400;
        max-width: 170px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .price-cell {
        white-space: nowrap;
      }

      .price-main {
        font-weight: 700;
        color: #0f1111;
      }

      .price-converted {
        display: block;
        font-size: 11px;
        color: #565959;
        font-weight: 400;
      }

      .diff-cheaper {
        color: #067d62;
        font-weight: 700;
        white-space: nowrap;
      }

      .diff-expensive {
        color: #b12704;
        font-weight: 600;
        white-space: nowrap;
      }

      .diff-same {
        color: #565959;
        white-space: nowrap;
      }

      .badge {
        display: inline-block;
        padding: 2px 7px;
        border-radius: 999px;
        font-size: 11px;
        font-weight: 600;
        white-space: nowrap;
        text-decoration: none;
      }

      .badge-best {
        background: #e6f4ea;
        color: #067d62;
        border: 1px solid #a8dab5;
      }

      .badge-current {
        background: #fff3cd;
        color: #856404;
        border: 1px solid #ffe69c;
      }

      .badge-ok {
        background: #f0f2f2;
        color: #37475a;
      }

      .badge-unavailable {
        background: #f7f8f8;
        color: #565959;
      }

      .badge-warn {
        background: #fef2f2;
        color: #b12704;
        border: 1px solid #f5c2c7;
      }

      .badge-link {
        background: #eef6f8;
        color: #007185;
        border: 1px solid #b8dce4;
      }

      .badge-link:hover {
        background: #dff0f4;
        color: #c7511f;
      }

      .shipping-sub {
        display: block;
        font-size: 11px;
        color: #565959;
        margin-top: 2px;
      }

      .skeleton {
        display: inline-block;
        width: 68px;
        height: 12px;
        border-radius: 4px;
        background: linear-gradient(90deg, #eaeded 25%, #f7f8f8 50%, #eaeded 75%);
        background-size: 200% 100%;
        animation: apc-shimmer 1.2s infinite linear;
      }

      @keyframes apc-shimmer {
        0% { background-position: 200% 0; }
        100% { background-position: -200% 0; }
      }

      @media (prefers-reduced-motion: reduce) {
        .skeleton {
          animation: none;
        }
      }

      .apc-footer {
        padding: 6px 12px;
        background: #f7f8f8;
        border-top: 1px solid #e7e7e7;
        font-size: 11px;
        color: #565959;
        display: flex;
        justify-content: space-between;
        gap: 8px;
      }

      @container (width < 420px) {
        th[scope="col"]:nth-child(4),
        tbody td:nth-child(4) {
          display: none;
        }
      }
    `;

    popoverEl = document.createElement('div');
    popoverEl.id = 'apc-popover';
    popoverEl.setAttribute('role', 'dialog');
    popoverEl.setAttribute('aria-labelledby', 'apc-caption');
    popoverEl.setAttribute('popover', 'manual');

    const header = document.createElement('div');
    header.className = 'apc-header';

    const titleGroup = document.createElement('div');
    titleGroup.className = 'apc-title-group';

    const dot = document.createElement('span');
    dot.className = 'apc-brand-dot';
    dot.setAttribute('aria-hidden', 'true');

    headerTitleEl = document.createElement('span');
    headerTitleEl.className = 'apc-title';
    headerTitleEl.textContent = t('appTitle', activeLang);

    const asinPill = document.createElement('span');
    asinPill.className = 'apc-asin-pill';
    asinPill.id = 'apc-asin-pill';

    titleGroup.append(dot, headerTitleEl, asinPill);

    const actions = document.createElement('div');
    actions.className = 'apc-actions';

    refreshBtn = document.createElement('button');
    refreshBtn.type = 'button';
    refreshBtn.className = 'apc-btn';
    refreshBtn.textContent = t('refreshBtn', activeLang);
    refreshBtn.title = t('refreshTitle', activeLang);
    refreshBtn.addEventListener('click', () => {
      if (activeAsin) startCompare(activeAsin, activeCurrentPrice, activeProductInfo, true);
    });

    closeBtnEl = document.createElement('button');
    closeBtnEl.type = 'button';
    closeBtnEl.className = 'apc-btn';
    closeBtnEl.textContent = '✕';
    closeBtnEl.setAttribute('aria-label', t('closeAria', activeLang));
    closeBtnEl.addEventListener('click', () => closePopover());

    actions.append(refreshBtn, closeBtnEl);
    header.append(titleGroup, actions);

    // Controls bar: location dropdown + source filter pills
    const controlsBar = document.createElement('div');
    controlsBar.className = 'apc-controls-bar';

    const locWrap = document.createElement('div');
    locWrap.className = 'apc-loc-wrap';

    locLabelEl = document.createElement('label');
    locLabelEl.className = 'apc-loc-label';
    locLabelEl.setAttribute('for', 'apc-location-select');
    locLabelEl.textContent = t('locationLabel', activeLang);

    locationSelectEl = document.createElement('select');
    locationSelectEl.id = 'apc-location-select';
    locationSelectEl.className = 'apc-select';
    for (const loc of LOCATIONS) {
      const opt = document.createElement('option');
      opt.value = loc.id;
      opt.textContent = `${loc.flag} ${t(`loc_${loc.id}`, activeLang)}`;
      locationSelectEl.appendChild(opt);
    }
    syncLocationSelect();

    locationSelectEl.addEventListener('mousedown', () => {
      isSelectInteracting = true;
      clearTimeout(closeTimer);
    });
    locationSelectEl.addEventListener('focus', () => {
      isSelectInteracting = true;
      clearTimeout(closeTimer);
    });
    locationSelectEl.addEventListener('blur', () => {
      setTimeout(() => {
        isSelectInteracting = false;
      }, 150);
    });
    locationSelectEl.addEventListener('change', () => {
      const nextLoc = locationSelectEl.value || 'auto';
      settings.location = nextLoc;
      isSelectInteracting = false;
      clearTimeout(closeTimer);
      ext.runtime
        .sendMessage({ type: 'SAVE_SETTINGS', settings })
        .catch(() => {});
      if (activeAsin) {
        startCompare(activeAsin, activeCurrentPrice, activeProductInfo, false, nextLoc);
      }
    });

    locWrap.append(locLabelEl, locationSelectEl);

    filterGroupEl = document.createElement('div');
    filterGroupEl.className = 'apc-filter-group';
    filterGroupEl.setAttribute('role', 'tablist');
    filterGroupEl.setAttribute('aria-label', t('filterAria', activeLang));

    filterButtons.clear();
    for (const [filterId, filterKey] of [
      ['all', 'filterAll'],
      ['amazon', 'filterAmazon'],
      ['ecommerce', 'filterOther']
    ]) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'apc-filter-btn';
      btn.dataset.filter = filterId;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', filterId === activeSourceFilter ? 'true' : 'false');
      btn.textContent = t(filterKey, activeLang);
      btn.addEventListener('click', () => {
        activeSourceFilter = filterId;
        for (const [id, b] of filterButtons.entries()) {
          b.setAttribute('aria-selected', id === activeSourceFilter ? 'true' : 'false');
        }
        renderTable();
      });
      filterButtons.set(filterId, btn);
      filterGroupEl.appendChild(btn);
    }

    controlsBar.append(locWrap, filterGroupEl);

    const wrapper = document.createElement('div');
    wrapper.className = 'table-wrapper';
    wrapper.setAttribute('tabindex', '0');
    wrapper.setAttribute('role', 'region');
    wrapper.setAttribute('aria-labelledby', 'apc-caption');

    const table = document.createElement('table');

    captionEl = document.createElement('caption');
    captionEl.id = 'apc-caption';

    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');
    colHeaderEls = [];
    for (const colKey of ['colSite', 'colPrice', 'colDiff', 'colStatus']) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = t(colKey, activeLang);
      colHeaderEls.push(th);
      headRow.appendChild(th);
    }
    thead.appendChild(headRow);

    tbodyEl = document.createElement('tbody');
    table.append(captionEl, thead, tbodyEl);
    wrapper.appendChild(table);

    footnoteEl = document.createElement('div');
    footnoteEl.className = 'apc-footer';

    popoverEl.append(header, controlsBar, wrapper, footnoteEl);
    shadowRoot.append(style, popoverEl);

    popoverEl.addEventListener('mouseenter', () => {
      isHoveringPopover = true;
      clearTimeout(closeTimer);
    });

    popoverEl.addEventListener('mouseleave', () => {
      isHoveringPopover = false;
      scheduleClose();
    });

    document.documentElement.appendChild(shadowHost);
  }

  function findPriceTrigger(target) {
    if (!target || typeof target.closest !== 'function') return null;
    if (target.closest('#apc-hover-host')) return null;

    const candidate = target.closest(TRIGGER_SELECTOR);
    if (!candidate) return null;

    if (
      candidate.getAttribute('data-a-strike') === 'true' ||
      candidate.classList.contains('a-text-price') ||
      candidate.classList.contains('a-price-unit') ||
      candidate.closest('[data-a-strike="true"], .a-text-price, .a-price-unit') ||
      candidate.closest('#mir-layout-DELIVERY_BLOCK, #deliveryBlockMessage')
    ) {
      return null;
    }

    const outerPay = candidate.closest('.priceToPay, .apexPriceToPay');
    return outerPay || candidate;
  }

  function resolveAsin(triggerEl) {
    const asinNode = triggerEl.closest('[data-asin]');
    if (asinNode) {
      const candidate = asinNode.getAttribute('data-asin');
      if (isValidAsin(candidate)) return candidate.trim().toUpperCase();
    }

    const csaNode = triggerEl.closest('[data-csa-c-item-id]');
    if (csaNode) {
      const csaVal = csaNode.getAttribute('data-csa-c-item-id') || '';
      const m = csaVal.match(/amzn1\.asin\.([A-Z0-9]{10})/i);
      if (m && isValidAsin(m[1])) return m[1].toUpperCase();
    }

    const fromUrl = extractAsinFromUrl(window.location.href);
    if (fromUrl) return fromUrl;

    const inputEl = document.querySelector('input[name="ASIN"], input#ASIN');
    if (inputEl && isValidAsin(inputEl.value)) {
      return inputEl.value.trim().toUpperCase();
    }

    return null;
  }

  function extractProductInfo(triggerEl, asin) {
    let title = '';
    let brand = '';
    let ean = '';
    let modelNumber = '';

    const productTitleEl = document.getElementById('productTitle');
    const cardNode = triggerEl ? triggerEl.closest('[data-asin]') : null;

    // On search/grid pages (no #productTitle or card has its own heading), read card title
    if (cardNode && (!productTitleEl || !cardNode.contains(productTitleEl))) {
      const cardHeading = cardNode.querySelector(
        'h2, .a-size-base-plus, .a-size-medium, [data-cy="title-recipe"]'
      );
      if (cardHeading && cardHeading.textContent) {
        title = cardHeading.textContent.replace(/\s+/g, ' ').trim();
      }
    }

    if (!title && productTitleEl && productTitleEl.textContent) {
      title = productTitleEl.textContent.replace(/\s+/g, ' ').trim();
    }

    if (!title && cardNode) {
      const fallbackH1 = cardNode.querySelector('h1');
      if (fallbackH1 && fallbackH1.textContent) {
        title = fallbackH1.textContent.replace(/\s+/g, ' ').trim();
      }
    }

    if (!title) {
      title = (document.title || '')
        .replace(/\s*[:|-]\s*Amazon\.[a-z.]+.*$/i, '')
        .replace(/\s*-\s*Amazon\.[a-z.]+.*$/i, '')
        .trim();
    }

    const bylineEl = document.getElementById('bylineInfo');
    if (bylineEl && bylineEl.textContent) {
      brand = bylineEl.textContent
        .replace(
          /^(?:Visiter la boutique|Visit the|Besuchen Sie den|Marque\s*:|Brand\s*:|Marke\s*:)\s*/i,
          ''
        )
        .replace(/\s*(?:Store|-Store)$/i, '')
        .replace(/\s+/g, ' ')
        .trim();
    }

    const detailRows = document.querySelectorAll(
      '#productDetails_techSpec_section_1 tr, #productDetails_detailBullets_sections1 tr, #detailBullets_feature_div li'
    );
    for (const row of detailRows) {
      const txt = (row.textContent || '').replace(/\s+/g, ' ').trim();
      if (!ean && /\b(?:EAN|GTIN|ISBN-13)\b/i.test(txt)) {
        const m = txt.match(/\b(\d{13})\b/);
        if (m) ean = m[1];
      }
      if (!modelNumber && /(?:Numéro de modèle|Model number|Modellnummer)/i.test(txt)) {
        const parts = txt.split(/:/);
        if (parts.length > 1) {
          modelNumber = parts[parts.length - 1].trim().slice(0, 32);
        }
      }
    }

    return { asin, title, brand, ean, modelNumber };
  }

  function extractDisplayedPrice(triggerEl) {
    if (!triggerEl) return null;
    const offscreen = triggerEl.querySelector('.a-offscreen');
    if (offscreen && offscreen.textContent) {
      const p = parsePriceString(offscreen.textContent);
      if (p !== null) return p;
    }
    const whole = triggerEl.querySelector('.a-price-whole');
    if (whole && whole.textContent) {
      const frac = triggerEl.querySelector('.a-price-fraction');
      const w = whole.textContent.replace(/[^\d]/g, '');
      const f = frac ? frac.textContent.replace(/[^\d]/g, '') : '';
      if (w) {
        const p = parsePriceString(f ? `${w}.${f}` : w);
        if (p !== null) return p;
      }
    }
    return parsePriceString(triggerEl.textContent || '');
  }

  function positionPopover(anchorEl) {
    if (!popoverEl || !anchorEl || !document.documentElement.contains(anchorEl)) return;
    const rect = anchorEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;
    const gap = 8;

    const popRect = popoverEl.getBoundingClientRect();
    const popW = popRect.width || Math.min(620, vw - margin * 2);
    const popH = popRect.height || 340;

    let left = rect.left;
    if (left + popW > vw - margin) {
      left = vw - margin - popW;
    }
    if (left < margin) left = margin;

    let top = rect.bottom + gap;
    if (top + popH > vh - margin && rect.top - gap - popH >= margin) {
      top = rect.top - gap - popH;
    } else if (top + popH > vh - margin) {
      top = Math.max(margin, vh - margin - popH);
    }

    popoverEl.style.left = `${Math.round(left)}px`;
    popoverEl.style.top = `${Math.round(top)}px`;
  }

  function openPopover(anchorEl) {
    ensureShadowOverlay();
    if (!isPopoverOpen) {
      try {
        if (typeof popoverEl.showPopover === 'function') {
          popoverEl.showPopover();
        }
      } catch (_err) {
        // Fallback handled via .apc-open class
      }
      popoverEl.classList.add('apc-open');
      isPopoverOpen = true;
    }
    positionPopover(anchorEl);
  }

  function closePopover() {
    clearTimeout(openTimer);
    clearTimeout(closeTimer);
    if (!popoverEl || !isPopoverOpen) return;

    try {
      if (typeof popoverEl.hidePopover === 'function') {
        popoverEl.hidePopover();
      }
    } catch (_err) {
      // Ignore if already hidden
    }
    popoverEl.classList.remove('apc-open');
    isPopoverOpen = false;
    isSelectInteracting = false;
    activeAnchorEl = null;

    if (activePort) {
      try {
        activePort.disconnect();
      } catch (_err) {
        // Ignore
      }
      activePort = null;
    }
  }

  function scheduleClose() {
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => {
      if (!isHoveringAnchor && !isHoveringPopover && !isSelectInteracting) {
        closePopover();
      }
    }, CLOSE_DELAY_MS);
  }

  function getConvertedAmount(price, fromCurrency) {
    if (typeof price !== 'number' || !Number.isFinite(price)) return null;
    if (fromCurrency === currentSite.currency) return price;
    return convertCurrency(price, fromCurrency, currentSite.currency, fxRates);
  }

  function renderTable() {
    if (!shadowRoot || !tbodyEl) return;

    const pill = shadowRoot.getElementById('apc-asin-pill');
    if (pill) pill.textContent = activeAsin || '';

    const locObj = getLocationById(activeEffectiveLocation);
    const locText = locObj
      ? `${locObj.flag} ${t(`loc_${locObj.id}`, activeLang)}`
      : activeEffectiveLocation;

    const totalTargets = targetAmazonSites.length + targetRetailers.length;
    const loadedCount = amazonResults.size + retailerResults.size;
    captionEl.textContent = isLoading
      ? t('captionLoading', activeLang, {
          asin: activeAsin,
          loaded: loadedCount,
          total: totalTargets,
          location: locText
        })
      : t('captionLoaded', activeLang, {
          count: totalTargets + 1,
          asin: activeAsin,
          location: locText
        });

    const rows = [];

    // Current Amazon site row
    if (activeSourceFilter === 'all' || activeSourceFilter === 'amazon') {
      const currentUrl = getProductUrl(
        currentSite,
        activeAsin,
        testOverrides && testOverrides[currentSite.id]
      );
      rows.push({
        sourceType: 'amazon',
        site: currentSite,
        isCurrent: true,
        url: currentUrl,
        status: activeCurrentPrice !== null ? 'ok' : 'unavailable',
        price: activeCurrentPrice,
        convertedPrice: activeCurrentPrice,
        shipping: null,
        subtitle: null,
        loading: false
      });
    }

    if (activeSourceFilter === 'all' || activeSourceFilter === 'amazon') {
      for (const siteMeta of targetAmazonSites) {
        const res = amazonResults.get(siteMeta.id);
        if (!res) {
          rows.push({
            sourceType: 'amazon',
            site: siteMeta,
            isCurrent: false,
            url: siteMeta.url,
            status: 'loading',
            price: null,
            convertedPrice: null,
            shipping: null,
            subtitle: null,
            loading: true
          });
        } else {
          const convertedPrice =
            res.status === 'ok' ? getConvertedAmount(res.price, siteMeta.currency) : null;
          rows.push({
            sourceType: 'amazon',
            site: siteMeta,
            isCurrent: false,
            url: res.url || siteMeta.url,
            status: res.status,
            price: res.price,
            convertedPrice,
            shipping: res.shipping,
            subtitle: null,
            errorCode: res.errorCode,
            errorMessage: res.errorMessage,
            loading: false
          });
        }
      }
    }

    if (activeSourceFilter === 'all' || activeSourceFilter === 'ecommerce') {
      for (const retMeta of targetRetailers) {
        const res = retailerResults.get(retMeta.id);
        if (!res) {
          rows.push({
            sourceType: 'ecommerce',
            site: retMeta,
            isCurrent: false,
            url: retMeta.url,
            status: 'loading',
            price: null,
            convertedPrice: null,
            shipping: null,
            subtitle: retMeta.host,
            loading: true
          });
        } else {
          const convertedPrice =
            res.status === 'ok' ? getConvertedAmount(res.price, retMeta.currency) : null;
          rows.push({
            sourceType: 'ecommerce',
            site: retMeta,
            isCurrent: false,
            url: res.url || retMeta.url,
            status: res.status,
            price: res.price,
            convertedPrice,
            shipping: res.shipping,
            subtitle: res.matchedTitle || retMeta.host,
            errorCode: res.errorCode,
            errorMessage: res.errorMessage,
            loading: false
          });
        }
      }
    }

    let minConverted = Infinity;
    for (const row of rows) {
      if (row.status === 'ok' && typeof row.convertedPrice === 'number') {
        if (row.convertedPrice < minConverted) {
          minConverted = row.convertedPrice;
        }
      }
    }

    const statusWeight = (row) => {
      if (row.status === 'ok') return 0;
      if (row.loading) return 1;
      if (row.status === 'unavailable' || row.status === 'no_match') return 2;
      return 3;
    };

    rows.sort((a, b) => {
      const wa = statusWeight(a);
      const wb = statusWeight(b);
      if (wa !== wb) return wa - wb;
      if (wa === 0) {
        const pa = a.convertedPrice ?? Infinity;
        const pb = b.convertedPrice ?? Infinity;
        if (pa !== pb) return pa - pb;
      }
      if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
      return a.site.label.localeCompare(b.site.label);
    });

    const frag = document.createDocumentFragment();
    let hasForeignConversion = false;

    if (rows.length === 0) {
      const emptyTr = document.createElement('tr');
      const emptyTd = document.createElement('td');
      emptyTd.colSpan = 4;
      emptyTd.textContent =
        activeSourceFilter === 'ecommerce'
          ? t('emptyEcommerce', activeLang)
          : t('emptyDefault', activeLang);
      emptyTr.appendChild(emptyTd);
      frag.appendChild(emptyTr);
    }

    for (const row of rows) {
      const tr = document.createElement('tr');
      const isBest =
        row.status === 'ok' &&
        Number.isFinite(minConverted) &&
        row.convertedPrice !== null &&
        Math.abs(row.convertedPrice - minConverted) < 0.01;

      if (isBest && !row.isCurrent) tr.classList.add('is-best');
      if (row.isCurrent) tr.classList.add('is-current');

      // Column 1: Site link + optional subtitle
      const thSite = document.createElement('th');
      thSite.scope = 'row';
      const cellWrap = document.createElement('div');
      cellWrap.className = 'site-cell';

      const link = document.createElement('a');
      link.className = 'site-link';
      link.href = row.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';

      const flagSpan = document.createElement('span');
      flagSpan.className = 'site-flag';
      flagSpan.setAttribute('aria-hidden', 'true');
      flagSpan.textContent = row.site.flag;

      const labelSpan = document.createElement('span');
      labelSpan.textContent = row.site.label;

      link.append(flagSpan, labelSpan);
      cellWrap.appendChild(link);

      if (row.subtitle) {
        const sub = document.createElement('span');
        sub.className = 'site-sub';
        sub.title = row.subtitle;
        sub.textContent = row.subtitle;
        cellWrap.appendChild(sub);
      }

      thSite.appendChild(cellWrap);

      // Column 2: Price
      const tdPrice = document.createElement('td');
      tdPrice.className = 'price-cell';
      const uiLocale = getLocaleForLanguage(activeLang);
      if (row.loading) {
        const sk = document.createElement('span');
        sk.className = 'skeleton';
        sk.setAttribute('aria-label', t('loading', activeLang));
        tdPrice.appendChild(sk);
      } else if (row.status === 'ok' && row.price !== null) {
        const mainSpan = document.createElement('span');
        mainSpan.className = 'price-main';
        mainSpan.textContent = formatPrice(
          row.price,
          row.site.currency,
          row.site.locale || uiLocale
        );
        tdPrice.appendChild(mainSpan);

        if (
          settings.convertCurrency &&
          row.site.currency !== currentSite.currency &&
          row.convertedPrice !== null
        ) {
          hasForeignConversion = true;
          const convSpan = document.createElement('span');
          convSpan.className = 'price-converted';
          convSpan.textContent = `≈ ${formatPrice(
            row.convertedPrice,
            currentSite.currency,
            currentSite.locale || uiLocale
          )}`;
          tdPrice.appendChild(convSpan);
        }
      } else {
        tdPrice.textContent = '—';
      }

      // Column 3: Diff
      const tdDiff = document.createElement('td');
      if (row.loading) {
        tdDiff.textContent = '…';
      } else if (row.isCurrent) {
        tdDiff.className = 'diff-same';
        tdDiff.textContent = t('reference', activeLang);
      } else if (
        row.status === 'ok' &&
        row.convertedPrice !== null &&
        activeCurrentPrice !== null
      ) {
        const diff = formatDiff(
          row.convertedPrice,
          activeCurrentPrice,
          currentSite.currency,
          currentSite.locale || uiLocale,
          t('samePrice', activeLang)
        );
        tdDiff.textContent = diff.text;
        tdDiff.className =
          diff.direction === 'cheaper'
            ? 'diff-cheaper'
            : diff.direction === 'expensive'
              ? 'diff-expensive'
              : 'diff-same';
      } else {
        tdDiff.textContent = '—';
      }

      // Column 4: Status
      const tdStatus = document.createElement('td');
      if (row.status === 'blocked' || row.status === 'no_match') {
        const actionLink = document.createElement('a');
        actionLink.className = 'badge badge-link';
        actionLink.href = row.url;
        actionLink.target = '_blank';
        actionLink.rel = 'noopener noreferrer';
        actionLink.textContent =
          row.status === 'blocked' ? t('seeOnSite', activeLang) : t('searchOnSite', activeLang);
        tdStatus.appendChild(actionLink);
      } else {
        const badge = document.createElement('span');
        badge.className = 'badge';

        if (row.loading) {
          badge.classList.add('badge-unavailable');
          badge.textContent = t('searching', activeLang);
        } else if (row.isCurrent && isBest) {
          badge.classList.add('badge-best');
          badge.textContent = t('currentBest', activeLang);
        } else if (row.isCurrent) {
          badge.classList.add('badge-current');
          badge.textContent = t('currentSite', activeLang);
        } else if (isBest) {
          badge.classList.add('badge-best');
          badge.textContent = t('bestPrice', activeLang);
        } else if (row.status === 'ok') {
          badge.classList.add('badge-ok');
          badge.textContent = t('available', activeLang);
        } else if (row.status === 'unavailable') {
          badge.classList.add('badge-unavailable');
          badge.textContent = t('unavailable', activeLang);
        } else if (row.status === 'not_found') {
          badge.classList.add('badge-unavailable');
          badge.textContent = t('notSold', activeLang);
        } else if (row.status === 'captcha') {
          badge.classList.add('badge-warn');
          badge.textContent = t('verifyOnSite', activeLang);
        } else {
          badge.classList.add('badge-warn');
          badge.textContent =
            row.errorCode === 'timeout'
              ? t('errorTimeout', activeLang)
              : row.errorCode === 'network'
                ? t('errorNetwork', activeLang)
                : row.errorMessage || t('errorGeneric', activeLang);
        }
        tdStatus.appendChild(badge);
      }

      if (row.shipping) {
        const shipSpan = document.createElement('span');
        shipSpan.className = 'shipping-sub';
        shipSpan.textContent =
          row.shipping === 'free' ? t('freeShipping', activeLang) : row.shipping;
        tdStatus.appendChild(shipSpan);
      }

      tr.append(thSite, tdPrice, tdDiff, tdStatus);
      frag.appendChild(tr);
    }

    tbodyEl.replaceChildren(frag);

    const queryNote = activeQuery
      ? t('footerSearch', activeLang, { query: activeQuery })
      : t('footerShippingDisclaimer', activeLang);
    const fxNote = hasForeignConversion
      ? t('footerFxConversion', activeLang, { currency: currentSite.currency })
      : '';
    footnoteEl.textContent = `${queryNote}${fxNote}`;

    if (activeAnchorEl && isPopoverOpen) {
      positionPopover(activeAnchorEl);
    }
  }

  function startCompare(
    asin,
    currentPrice,
    productInfo,
    forceRefresh = false,
    locationOverride = undefined
  ) {
    if (activePort) {
      try {
        activePort.disconnect();
      } catch (_err) {
        // Ignore
      }
      activePort = null;
    }

    activeAsin = asin;
    activeCurrentPrice = currentPrice;
    activeProductInfo = productInfo || { asin };
    activeQuery = '';
    amazonResults = new Map();
    retailerResults = new Map();
    targetAmazonSites = [];
    targetRetailers = [];
    isLoading = true;

    if (refreshBtn) refreshBtn.disabled = true;

    activePort = ext.runtime.connect({ name: 'apc-compare' });
    activePort.onMessage.addListener((msg) => {
      if (!msg || msg.asin !== activeAsin) return;

      if (msg.type === 'INIT') {
        targetAmazonSites = msg.sites || [];
        targetRetailers = msg.retailers || [];
        activeEffectiveLocation =
          msg.effectiveLocation || resolveLocation(settings.location, currentSite.id);
        activeQuery = msg.query || '';
        if (msg.rates) fxRates = msg.rates;
        if (msg.settings) {
          settings = Object.assign({}, DEFAULT_SETTINGS, msg.settings);
          refreshActiveLanguage();
          syncLocationSelect();
          applyOverlayLanguage();
        }
        renderTable();
      } else if (msg.type === 'SITE_RESULT') {
        if (msg.sourceType === 'ecommerce') {
          retailerResults.set(msg.siteId, msg.result);
        } else {
          amazonResults.set(msg.siteId, msg.result);
        }
        renderTable();
      } else if (msg.type === 'DONE') {
        isLoading = false;
        if (refreshBtn) refreshBtn.disabled = false;
        renderTable();
      }
    });

    activePort.postMessage({
      type: 'COMPARE_ASIN',
      asin,
      currentSiteId: currentSite.id,
      currentPrice,
      productInfo: activeProductInfo,
      forceRefresh,
      locationOverride: locationOverride !== undefined ? locationOverride : settings.location
    });
  }

  function handleTriggerEnter(triggerEl) {
    if (!settings.enabled) return;
    const asin = resolveAsin(triggerEl);
    if (!asin) return;

    const displayedPrice = extractDisplayedPrice(triggerEl);
    const productInfo = extractProductInfo(triggerEl, asin);

    isHoveringAnchor = true;
    clearTimeout(closeTimer);
    clearTimeout(openTimer);

    openTimer = setTimeout(() => {
      if (!isHoveringAnchor && document.activeElement !== triggerEl) return;
      const sameItemOpen =
        isPopoverOpen && activeAnchorEl === triggerEl && activeAsin === asin;
      activeAnchorEl = triggerEl;
      openPopover(triggerEl);

      if (!sameItemOpen) {
        startCompare(asin, displayedPrice, productInfo, false);
      }
    }, OPEN_DELAY_MS);
  }

  document.addEventListener(
    'mouseover',
    (event) => {
      const triggerEl = findPriceTrigger(event.target);
      if (!triggerEl) return;
      if (event.relatedTarget && triggerEl.contains(event.relatedTarget)) return;
      handleTriggerEnter(triggerEl);
    },
    true
  );

  document.addEventListener(
    'mouseout',
    (event) => {
      const triggerEl = findPriceTrigger(event.target);
      if (!triggerEl) return;
      if (event.relatedTarget && triggerEl.contains(event.relatedTarget)) return;
      isHoveringAnchor = false;
      clearTimeout(openTimer);
      scheduleClose();
    },
    true
  );

  document.addEventListener(
    'focusin',
    (event) => {
      const triggerEl = findPriceTrigger(event.target);
      if (!triggerEl) return;
      handleTriggerEnter(triggerEl);
    },
    true
  );

  document.addEventListener(
    'focusout',
    (event) => {
      const triggerEl = findPriceTrigger(event.target);
      if (!triggerEl) return;
      isHoveringAnchor = false;
      scheduleClose();
    },
    true
  );

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isPopoverOpen) {
      closePopover();
    }
  });

  document.addEventListener('click', (event) => {
    if (!isPopoverOpen) return;
    const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
    if (shadowHost && (path.includes(shadowHost) || event.target === shadowHost || shadowHost.contains(event.target))) {
      return;
    }
    if (activeAnchorEl && activeAnchorEl.contains(event.target)) {
      return;
    }
    closePopover();
  });

  window.addEventListener(
    'scroll',
    () => {
      if (isPopoverOpen && activeAnchorEl) {
        positionPopover(activeAnchorEl);
      }
    },
    { passive: true, capture: true }
  );

  window.addEventListener(
    'resize',
    () => {
      if (isPopoverOpen && activeAnchorEl) {
        positionPopover(activeAnchorEl);
      }
    },
    { passive: true }
  );

  loadInitialSettings();
})();

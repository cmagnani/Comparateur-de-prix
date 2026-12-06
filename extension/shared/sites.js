(function (root) {
  'use strict';

  const AMAZON_SITES = [
    {
      id: 'fr',
      host: 'www.amazon.fr',
      flag: '🇫🇷',
      label: 'Amazon.fr',
      country: 'France',
      currency: 'EUR',
      locale: 'fr-FR',
      defaultEnabled: true
    },
    {
      id: 'de',
      host: 'www.amazon.de',
      flag: '🇩🇪',
      label: 'Amazon.de',
      country: 'Allemagne',
      currency: 'EUR',
      locale: 'de-DE',
      defaultEnabled: true
    },
    {
      id: 'it',
      host: 'www.amazon.it',
      flag: '🇮🇹',
      label: 'Amazon.it',
      country: 'Italie',
      currency: 'EUR',
      locale: 'it-IT',
      defaultEnabled: true
    },
    {
      id: 'es',
      host: 'www.amazon.es',
      flag: '🇪🇸',
      label: 'Amazon.es',
      country: 'Espagne',
      currency: 'EUR',
      locale: 'es-ES',
      defaultEnabled: true
    },
    {
      id: 'be',
      host: 'www.amazon.com.be',
      flag: '🇧🇪',
      label: 'Amazon.com.be',
      country: 'Belgique',
      currency: 'EUR',
      locale: 'fr-BE',
      defaultEnabled: true
    },
    {
      id: 'nl',
      host: 'www.amazon.nl',
      flag: '🇳🇱',
      label: 'Amazon.nl',
      country: 'Pays-Bas',
      currency: 'EUR',
      locale: 'nl-NL',
      defaultEnabled: true
    },
    {
      id: 'uk',
      host: 'www.amazon.co.uk',
      flag: '🇬🇧',
      label: 'Amazon.co.uk',
      country: 'Royaume-Uni',
      currency: 'GBP',
      locale: 'en-GB',
      defaultEnabled: true
    },
    {
      id: 'pl',
      host: 'www.amazon.pl',
      flag: '🇵🇱',
      label: 'Amazon.pl',
      country: 'Pologne',
      currency: 'PLN',
      locale: 'pl-PL',
      defaultEnabled: false
    },
    {
      id: 'se',
      host: 'www.amazon.se',
      flag: '🇸🇪',
      label: 'Amazon.se',
      country: 'Suède',
      currency: 'SEK',
      locale: 'sv-SE',
      defaultEnabled: false
    },
    {
      id: 'com',
      host: 'www.amazon.com',
      flag: '🇺🇸',
      label: 'Amazon.com',
      country: 'États-Unis',
      currency: 'USD',
      locale: 'en-US',
      defaultEnabled: false
    },
    {
      id: 'ca',
      host: 'www.amazon.ca',
      flag: '🇨🇦',
      label: 'Amazon.ca',
      country: 'Canada',
      currency: 'CAD',
      locale: 'en-CA',
      defaultEnabled: false
    }
  ];

  const DEFAULT_SETTINGS = {
    enabled: true,
    enabledSites: AMAZON_SITES.filter((s) => s.defaultEnabled).map((s) => s.id),
    convertCurrency: true,
    cacheTtlMinutes: 15,
    location: 'auto',
    language: 'auto',
    enableEcommerce: true,
    disabledRetailers: []
  };

  function getSiteByHost(hostname) {
    if (!hostname) return null;
    const normalized = String(hostname).toLowerCase().trim();
    return (
      AMAZON_SITES.find(
        (site) => site.host === normalized || site.host.replace(/^www\./, '') === normalized
      ) || null
    );
  }

  function getSiteById(id) {
    if (!id) return null;
    return AMAZON_SITES.find((site) => site.id === id) || null;
  }

  function getProductUrl(site, asin, customBaseUrl) {
    const cleanAsin = String(asin || '').trim().toUpperCase();
    if (customBaseUrl) {
      const base = String(customBaseUrl).replace(/\/+$/, '');
      return `${base}/dp/${cleanAsin}`;
    }
    return `https://${site.host}/dp/${cleanAsin}`;
  }

  const api = {
    AMAZON_SITES,
    DEFAULT_SETTINGS,
    getSiteByHost,
    getSiteById,
    getProductUrl
  };

  root.AmazonPriceCompare = Object.assign(root.AmazonPriceCompare || {}, api);

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : self);

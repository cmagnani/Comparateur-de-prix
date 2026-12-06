(function (root) {
  'use strict';

  const LOCATIONS = [
    { id: 'auto', flag: '🌐', label: 'Auto (pays Amazon)' },
    { id: 'fr', flag: '🇫🇷', label: 'France', currency: 'EUR', locale: 'fr-FR' },
    { id: 'de', flag: '🇩🇪', label: 'Allemagne', currency: 'EUR', locale: 'de-DE' },
    { id: 'be', flag: '🇧🇪', label: 'Belgique', currency: 'EUR', locale: 'fr-BE' },
    { id: 'es', flag: '🇪🇸', label: 'Espagne', currency: 'EUR', locale: 'es-ES' },
    { id: 'it', flag: '🇮🇹', label: 'Italie', currency: 'EUR', locale: 'it-IT' },
    { id: 'nl', flag: '🇳🇱', label: 'Pays-Bas', currency: 'EUR', locale: 'nl-NL' },
    { id: 'uk', flag: '🇬🇧', label: 'Royaume-Uni', currency: 'GBP', locale: 'en-GB' },
    { id: 'us', flag: '🇺🇸', label: 'États-Unis', currency: 'USD', locale: 'en-US' },
    { id: 'ca', flag: '🇨🇦', label: 'Canada', currency: 'CAD', locale: 'en-CA' }
  ];

  const ECOMMERCE_RETAILERS = [
    // France
    {
      id: 'fnac_fr',
      name: 'Fnac',
      region: 'fr',
      host: 'www.fnac.com',
      flag: '🇫🇷',
      currency: 'EUR',
      locale: 'fr-FR',
      searchPathTemplate: '/SearchResult/ResultList.aspx?Search={q}',
      supportsEan: true,
      defaultEnabled: true
    },
    {
      id: 'cdiscount_fr',
      name: 'Cdiscount',
      region: 'fr',
      host: 'www.cdiscount.com',
      flag: '🇫🇷',
      currency: 'EUR',
      locale: 'fr-FR',
      searchPathTemplate: '/search/10/{q}.html',
      supportsEan: true,
      defaultEnabled: true
    },
    {
      id: 'boulanger_fr',
      name: 'Boulanger',
      region: 'fr',
      host: 'www.boulanger.com',
      flag: '🇫🇷',
      currency: 'EUR',
      locale: 'fr-FR',
      searchPathTemplate: '/resultats?tr={q}',
      supportsEan: true,
      defaultEnabled: true
    },
    {
      id: 'darty_fr',
      name: 'Darty',
      region: 'fr',
      host: 'www.darty.com',
      flag: '🇫🇷',
      currency: 'EUR',
      locale: 'fr-FR',
      searchPathTemplate: '/nav/recherche?text={q}',
      supportsEan: true,
      defaultEnabled: true
    },
    {
      id: 'ldlc_fr',
      name: 'LDLC',
      region: 'fr',
      host: 'www.ldlc.com',
      flag: '🇫🇷',
      currency: 'EUR',
      locale: 'fr-FR',
      searchPathTemplate: '/recherche/{q}/',
      supportsEan: false,
      defaultEnabled: true
    },
    {
      id: 'rakuten_fr',
      name: 'Rakuten',
      region: 'fr',
      host: 'fr.shopping.rakuten.com',
      flag: '🇫🇷',
      currency: 'EUR',
      locale: 'fr-FR',
      searchPathTemplate: '/s/{q}',
      supportsEan: true,
      defaultEnabled: true
    },
    {
      id: 'idealo_fr',
      name: 'Idealo FR',
      region: 'fr',
      host: 'www.idealo.fr',
      flag: '🇫🇷',
      currency: 'EUR',
      locale: 'fr-FR',
      searchPathTemplate: '/prechcat.html?q={q}',
      supportsEan: true,
      defaultEnabled: true
    },

    // Allemagne
    {
      id: 'mediamarkt_de',
      name: 'MediaMarkt DE',
      region: 'de',
      host: 'www.mediamarkt.de',
      flag: '🇩🇪',
      currency: 'EUR',
      locale: 'de-DE',
      searchPathTemplate: '/de/search.html?query={q}',
      supportsEan: true,
      defaultEnabled: true
    },
    {
      id: 'saturn_de',
      name: 'Saturn',
      region: 'de',
      host: 'www.saturn.de',
      flag: '🇩🇪',
      currency: 'EUR',
      locale: 'de-DE',
      searchPathTemplate: '/de/search.html?query={q}',
      supportsEan: true,
      defaultEnabled: true
    },
    {
      id: 'otto_de',
      name: 'Otto',
      region: 'de',
      host: 'www.otto.de',
      flag: '🇩🇪',
      currency: 'EUR',
      locale: 'de-DE',
      searchPathTemplate: '/suche/{q}/',
      supportsEan: true,
      defaultEnabled: true
    },
    {
      id: 'cyberport_de',
      name: 'Cyberport',
      region: 'de',
      host: 'www.cyberport.de',
      flag: '🇩🇪',
      currency: 'EUR',
      locale: 'de-DE',
      searchPathTemplate: '/tools/search?query={q}',
      supportsEan: false,
      defaultEnabled: true
    },
    {
      id: 'idealo_de',
      name: 'Idealo DE',
      region: 'de',
      host: 'www.idealo.de',
      flag: '🇩🇪',
      currency: 'EUR',
      locale: 'de-DE',
      searchPathTemplate: '/preisvergleich/MainSearchProductCategory.html?q={q}',
      supportsEan: true,
      defaultEnabled: true
    },

    // Belgique
    {
      id: 'coolblue_be',
      name: 'Coolblue BE',
      region: 'be',
      host: 'www.coolblue.be',
      flag: '🇧🇪',
      currency: 'EUR',
      locale: 'fr-BE',
      searchPathTemplate: '/fr/recherche?query={q}',
      supportsEan: true,
      defaultEnabled: true
    },
    {
      id: 'bol_be',
      name: 'Bol.com',
      region: 'be',
      host: 'www.bol.com',
      flag: '🇧🇪',
      currency: 'EUR',
      locale: 'fr-BE',
      searchPathTemplate: '/be/fr/s/?searchtext={q}',
      supportsEan: true,
      defaultEnabled: true
    },
    {
      id: 'fnac_be',
      name: 'Fnac BE',
      region: 'be',
      host: 'www.fr.fnac.be',
      flag: '🇧🇪',
      currency: 'EUR',
      locale: 'fr-BE',
      searchPathTemplate: '/SearchResult/ResultList.aspx?Search={q}',
      supportsEan: true,
      defaultEnabled: true
    },
    {
      id: 'mediamarkt_be',
      name: 'MediaMarkt BE',
      region: 'be',
      host: 'www.mediamarkt.be',
      flag: '🇧🇪',
      currency: 'EUR',
      locale: 'fr-BE',
      searchPathTemplate: '/fr/search.html?query={q}',
      supportsEan: true,
      defaultEnabled: true
    },

    // Espagne
    {
      id: 'pccomponentes_es',
      name: 'PcComponentes',
      region: 'es',
      host: 'www.pccomponentes.com',
      flag: '🇪🇸',
      currency: 'EUR',
      locale: 'es-ES',
      searchPathTemplate: '/buscar/?query={q}',
      supportsEan: true,
      defaultEnabled: true
    },
    {
      id: 'mediamarkt_es',
      name: 'MediaMarkt ES',
      region: 'es',
      host: 'www.mediamarkt.es',
      flag: '🇪🇸',
      currency: 'EUR',
      locale: 'es-ES',
      searchPathTemplate: '/es/search.html?query={q}',
      supportsEan: true,
      defaultEnabled: true
    },
    {
      id: 'elcorteingles_es',
      name: 'El Corte Inglés',
      region: 'es',
      host: 'www.elcorteingles.es',
      flag: '🇪🇸',
      currency: 'EUR',
      locale: 'es-ES',
      searchPathTemplate: '/search-nwx/1/?s={q}',
      supportsEan: true,
      defaultEnabled: true
    },
    {
      id: 'fnac_es',
      name: 'Fnac ES',
      region: 'es',
      host: 'www.fnac.es',
      flag: '🇪🇸',
      currency: 'EUR',
      locale: 'es-ES',
      searchPathTemplate: '/SearchResult/ResultList.aspx?Search={q}',
      supportsEan: true,
      defaultEnabled: true
    },

    // Italie
    {
      id: 'unieuro_it',
      name: 'Unieuro',
      region: 'it',
      host: 'www.unieuro.it',
      flag: '🇮🇹',
      currency: 'EUR',
      locale: 'it-IT',
      searchPathTemplate: '/online/cerca?q={q}',
      supportsEan: true,
      defaultEnabled: true
    },
    {
      id: 'mediaworld_it',
      name: 'MediaWorld',
      region: 'it',
      host: 'www.mediaworld.it',
      flag: '🇮🇹',
      currency: 'EUR',
      locale: 'it-IT',
      searchPathTemplate: '/it/search.html?query={q}',
      supportsEan: true,
      defaultEnabled: true
    },
    {
      id: 'eprice_it',
      name: 'ePRICE',
      region: 'it',
      host: 'www.eprice.it',
      flag: '🇮🇹',
      currency: 'EUR',
      locale: 'it-IT',
      searchPathTemplate: '/s/?qs={q}',
      supportsEan: true,
      defaultEnabled: true
    },
    {
      id: 'idealo_it',
      name: 'Idealo IT',
      region: 'it',
      host: 'www.idealo.it',
      flag: '🇮🇹',
      currency: 'EUR',
      locale: 'it-IT',
      searchPathTemplate: '/risultati.html?q={q}',
      supportsEan: true,
      defaultEnabled: true
    },

    // Pays-Bas
    {
      id: 'bol_nl',
      name: 'Bol.com',
      region: 'nl',
      host: 'www.bol.com',
      flag: '🇳🇱',
      currency: 'EUR',
      locale: 'nl-NL',
      searchPathTemplate: '/nl/nl/s/?searchtext={q}',
      supportsEan: true,
      defaultEnabled: true
    },
    {
      id: 'coolblue_nl',
      name: 'Coolblue NL',
      region: 'nl',
      host: 'www.coolblue.nl',
      flag: '🇳🇱',
      currency: 'EUR',
      locale: 'nl-NL',
      searchPathTemplate: '/zoeken?query={q}',
      supportsEan: true,
      defaultEnabled: true
    },
    {
      id: 'mediamarkt_nl',
      name: 'MediaMarkt NL',
      region: 'nl',
      host: 'www.mediamarkt.nl',
      flag: '🇳🇱',
      currency: 'EUR',
      locale: 'nl-NL',
      searchPathTemplate: '/nl/search.html?query={q}',
      supportsEan: true,
      defaultEnabled: true
    },

    // Royaume-Uni
    {
      id: 'argos_uk',
      name: 'Argos',
      region: 'uk',
      host: 'www.argos.co.uk',
      flag: '🇬🇧',
      currency: 'GBP',
      locale: 'en-GB',
      searchPathTemplate: '/search/{q}/',
      supportsEan: true,
      defaultEnabled: true
    },
    {
      id: 'currys_uk',
      name: 'Currys',
      region: 'uk',
      host: 'www.currys.co.uk',
      flag: '🇬🇧',
      currency: 'GBP',
      locale: 'en-GB',
      searchPathTemplate: '/search?q={q}',
      supportsEan: true,
      defaultEnabled: true
    },
    {
      id: 'johnlewis_uk',
      name: 'John Lewis',
      region: 'uk',
      host: 'www.johnlewis.com',
      flag: '🇬🇧',
      currency: 'GBP',
      locale: 'en-GB',
      searchPathTemplate: '/search?search-term={q}',
      supportsEan: true,
      defaultEnabled: true
    },
    {
      id: 'very_uk',
      name: 'Very',
      region: 'uk',
      host: 'www.very.co.uk',
      flag: '🇬🇧',
      currency: 'GBP',
      locale: 'en-GB',
      searchPathTemplate: '/e/q/{q}.end',
      supportsEan: false,
      defaultEnabled: true
    },

    // États-Unis
    {
      id: 'walmart_us',
      name: 'Walmart',
      region: 'us',
      host: 'www.walmart.com',
      flag: '🇺🇸',
      currency: 'USD',
      locale: 'en-US',
      searchPathTemplate: '/search?q={q}',
      supportsEan: true,
      defaultEnabled: true
    },
    {
      id: 'bestbuy_us',
      name: 'Best Buy',
      region: 'us',
      host: 'www.bestbuy.com',
      flag: '🇺🇸',
      currency: 'USD',
      locale: 'en-US',
      searchPathTemplate: '/site/searchpage.jsp?st={q}',
      supportsEan: true,
      defaultEnabled: true
    },
    {
      id: 'target_us',
      name: 'Target',
      region: 'us',
      host: 'www.target.com',
      flag: '🇺🇸',
      currency: 'USD',
      locale: 'en-US',
      searchPathTemplate: '/s?searchTerm={q}',
      supportsEan: true,
      defaultEnabled: true
    },
    {
      id: 'newegg_us',
      name: 'Newegg',
      region: 'us',
      host: 'www.newegg.com',
      flag: '🇺🇸',
      currency: 'USD',
      locale: 'en-US',
      searchPathTemplate: '/p/pl?d={q}',
      supportsEan: true,
      defaultEnabled: true
    },

    // Canada
    {
      id: 'bestbuy_ca',
      name: 'Best Buy CA',
      region: 'ca',
      host: 'www.bestbuy.ca',
      flag: '🇨🇦',
      currency: 'CAD',
      locale: 'en-CA',
      searchPathTemplate: '/en-ca/search?search={q}',
      supportsEan: true,
      defaultEnabled: true
    },
    {
      id: 'walmart_ca',
      name: 'Walmart CA',
      region: 'ca',
      host: 'www.walmart.ca',
      flag: '🇨🇦',
      currency: 'CAD',
      locale: 'en-CA',
      searchPathTemplate: '/en/search?q={q}',
      supportsEan: true,
      defaultEnabled: true
    },
    {
      id: 'newegg_ca',
      name: 'Newegg CA',
      region: 'ca',
      host: 'www.newegg.ca',
      flag: '🇨🇦',
      currency: 'CAD',
      locale: 'en-CA',
      searchPathTemplate: '/p/pl?d={q}',
      supportsEan: true,
      defaultEnabled: true
    }
  ];

  const VALID_REGION_IDS = new Set(LOCATIONS.filter((l) => l.id !== 'auto').map((l) => l.id));

  function resolveLocation(selectedLocation, currentAmazonSiteId) {
    if (selectedLocation && selectedLocation !== 'auto' && VALID_REGION_IDS.has(selectedLocation)) {
      return selectedLocation;
    }
    if (currentAmazonSiteId === 'com') return 'us';
    if (currentAmazonSiteId === 'pl' || currentAmazonSiteId === 'se') return 'fr';
    if (currentAmazonSiteId && VALID_REGION_IDS.has(currentAmazonSiteId)) {
      return currentAmazonSiteId;
    }
    return 'fr';
  }

  function getLocationById(id) {
    return LOCATIONS.find((l) => l.id === id) || null;
  }

  function getRetailersByLocation(locationId) {
    const resolved = VALID_REGION_IDS.has(locationId) ? locationId : 'fr';
    return ECOMMERCE_RETAILERS.filter((r) => r.region === resolved);
  }

  function getRetailerById(id) {
    return ECOMMERCE_RETAILERS.find((r) => r.id === id) || null;
  }

  function buildRetailerSearchUrl(retailer, query, customBaseUrl) {
    const encoded = encodeURIComponent(String(query || '').trim());
    const relPath = retailer.searchPathTemplate.replace('{q}', encoded);
    if (customBaseUrl) {
      const base = String(customBaseUrl).replace(/\/+$/, '');
      return `${base}${relPath}`;
    }
    return `https://${retailer.host}${relPath}`;
  }

  const api = {
    LOCATIONS,
    ECOMMERCE_RETAILERS,
    resolveLocation,
    getLocationById,
    getRetailersByLocation,
    getRetailerById,
    buildRetailerSearchUrl
  };

  root.AmazonPriceCompare = Object.assign(root.AmazonPriceCompare || {}, api);

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : self);

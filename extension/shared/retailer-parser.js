(function (root) {
  'use strict';

  const parserApi =
    (root.AmazonPriceCompare && root.AmazonPriceCompare.parsePriceString
      ? root.AmazonPriceCompare
      : null) ||
    (typeof require === 'function' ? require('./parser.js') : null);

  const parsePriceString = parserApi ? parserApi.parsePriceString : () => null;

  const STOPWORDS = new Set([
    'le', 'la', 'les', 'un', 'une', 'des', 'du', 'de', 'et', 'ou', 'en', 'pour', 'avec', 'sans', 'sur',
    'the', 'and', 'or', 'for', 'with', 'without', 'from', 'to', 'in', 'on', 'of',
    'der', 'die', 'das', 'und', 'mit', 'ohne', 'für', 'von', 'zu',
    'el', 'los', 'las', 'con', 'sin', 'para', 'por',
    'il', 'lo', 'gli', 'con', 'senza', 'per',
    'édition', 'edition', 'version', 'nouveau', 'nouvelle', 'new', 'pro'
  ]);

  const ACCESSORY_KEYWORDS = [
    'coque', 'étui', 'etui', 'housse', 'coussinet', 'coussinets', 'câble', 'cable',
    'chargeur', 'protection', 'verre trempé', 'verre trempe', 'film protecteur',
    'adaptateur', 'support', 'pochette', 'remplacement', 'rechange', 'replacement',
    'earpads', 'earpad', 'cushion', 'case', 'cover', 'screen protector', 'strap',
    'bracelet', 'dongle', 'sleeve', 'hülle', 'schutzhülle', 'ersatz', 'funda', 'custodia'
  ];

  function isValidEan(ean) {
    return typeof ean === 'string' && /^\d{12,14}$/.test(ean.trim());
  }

  function cleanTitleForSearch(rawTitle) {
    if (typeof rawTitle !== 'string') return '';
    let text = rawTitle
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/\([^)]*\)/g, ' ')
      .replace(/[™®©]/g, ' ');

    // Split on major marketing dividers if the leading chunk already has substance
    const dividerMatch = text.match(/^(.{15,}?)\s+(?:\||—|–|\/|-)\s+/);
    if (dividerMatch) {
      text = dividerMatch[1];
    } else if (text.includes(',') && text.indexOf(',') >= 18) {
      text = text.slice(0, text.indexOf(','));
    }

    return text.replace(/[^\p{L}\p{N}\s.+-]/gu, ' ').replace(/\s+/g, ' ').trim();
  }

  function buildProductSearchQuery(productInfo, preferEan = false) {
    const info = productInfo || {};
    if (preferEan && isValidEan(info.ean)) {
      return info.ean.trim();
    }

    const brand = typeof info.brand === 'string' ? info.brand.trim() : '';
    const cleanedTitle = cleanTitleForSearch(info.title || '');
    const model = typeof info.modelNumber === 'string' ? info.modelNumber.trim() : '';

    if (!cleanedTitle && !brand && !model) return '';

    const parts = [];
    const lowerTitle = cleanedTitle.toLowerCase();
    if (brand && !lowerTitle.includes(brand.toLowerCase())) {
      parts.push(brand);
    }
    if (cleanedTitle) {
      parts.push(cleanedTitle);
    }
    if (model && model.length >= 3 && !lowerTitle.includes(model.toLowerCase())) {
      parts.push(model);
    }

    const tokens = parts
      .join(' ')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 8);

    let query = tokens.join(' ').trim();
    if (query.length > 68) {
      query = query.slice(0, 68).replace(/\s+\S*$/, '').trim();
    }
    return query;
  }

  function detectRetailerBlock(html, status) {
    if (status === 403 || status === 429 || status === 503) return true;
    if (typeof html !== 'string' || !html) return false;
    return (
      /cf-browser-verification/i.test(html) ||
      /Attention Required!\s*\|\s*Cloudflare/i.test(html) ||
      /Just a moment\.\.\./i.test(html) ||
      /geo\.captcha-delivery\.com/i.test(html) ||
      /datadome/i.test(html) ||
      /px-captcha/i.test(html) ||
      /Access Denied/i.test(html)
    );
  }

  function tokenize(text) {
    if (typeof text !== 'string' || !text) return [];
    const normalized = text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    return normalized
      .split(/[^\p{L}\p{N}]+/u)
      .filter((tok) => tok.length >= 2 && !STOPWORDS.has(tok));
  }

  function isAccessoryMismatch(candidateTitle, targetTitle) {
    if (typeof candidateTitle !== 'string' || !candidateTitle) return false;
    const candLower = candidateTitle.toLowerCase();
    const targetLower = String(targetTitle || '').toLowerCase();
    for (const kw of ACCESSORY_KEYWORDS) {
      const re = new RegExp(`(^|[^\\p{L}])${kw}([^\\p{L}]|$)`, 'iu');
      if (re.test(candLower) && !re.test(targetLower)) {
        return true;
      }
    }
    return false;
  }

  function computeTitleRelevance(candidateTitle, targetQuery) {
    const queryTokens = Array.from(new Set(tokenize(targetQuery)));
    const candTokens = new Set(tokenize(candidateTitle));
    if (queryTokens.length === 0 || candTokens.size === 0) return 0;

    let matched = 0;
    for (const tok of queryTokens) {
      if (candTokens.has(tok)) matched += 1;
    }
    return matched / queryTokens.length;
  }

  function resolveUrl(href, baseUrl) {
    if (!href) return baseUrl || null;
    try {
      return new URL(href, baseUrl || 'https://example.com').href;
    } catch (_err) {
      return baseUrl || null;
    }
  }

  function extractJsonLdPrice(offers) {
    if (!offers) return null;
    const list = Array.isArray(offers) ? offers : [offers];
    for (const offer of list) {
      if (!offer || typeof offer !== 'object') continue;
      const raw = offer.price ?? offer.lowPrice ?? offer.highPrice;
      if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw;
      if (typeof raw === 'string') {
        const p = parsePriceString(raw);
        if (p !== null) return p;
      }
      if (offer.priceSpecification) {
        const nested = extractJsonLdPrice(offer.priceSpecification);
        if (nested !== null) return nested;
      }
    }
    return null;
  }

  function collectJsonLdProducts(node, out) {
    if (!node) return;
    if (Array.isArray(node)) {
      for (const item of node) collectJsonLdProducts(item, out);
      return;
    }
    if (typeof node !== 'object') return;

    const nodeType = node['@type'];
    const types = Array.isArray(nodeType) ? nodeType : [nodeType];

    if (types.includes('Product') && node.name) {
      const price = extractJsonLdPrice(node.offers);
      if (price !== null) {
        out.push({
          title: String(node.name).trim(),
          price,
          url: node.url || (node.offers && node.offers.url) || null,
          ean: node.gtin13 || node.gtin || null,
          source: 'jsonld'
        });
      }
    }

    if (Array.isArray(node.itemListElement)) {
      for (const el of node.itemListElement) {
        if (el && el.item) {
          collectJsonLdProducts(el.item, out);
        } else {
          collectJsonLdProducts(el, out);
        }
      }
    }

    if (Array.isArray(node['@graph'])) {
      collectJsonLdProducts(node['@graph'], out);
    }
  }

  function extractJsonLdCandidatesFromHtml(html) {
    const candidates = [];
    const scriptRe = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
    let match;
    while ((match = scriptRe.exec(html)) !== null) {
      try {
        const data = JSON.parse(match[1].trim());
        collectJsonLdProducts(data, candidates);
      } catch (_err) {
        // Ignore malformed JSON-LD block
      }
    }
    return candidates;
  }

  function extractDomCardCandidates(html) {
    const candidates = [];
    if (typeof DOMParser === 'undefined') return candidates;

    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');

    const cardSelectors = [
      '[itemtype*="schema.org/Product"]',
      '[data-price]',
      'article.product-card',
      'article.ProductCard',
      '.product-card',
      '.ProductCard',
      '.Article-item',
      '.prdtBloc',
      '.offerList-item',
      'article'
    ].join(', ');

    const cards = doc.querySelectorAll(cardSelectors);
    for (const card of cards) {
      const titleEl = card.querySelector(
        '[itemprop="name"], h2, h3, .product-title, .ProductCard-title, .prdtBTit, a[title]'
      );
      const title =
        (titleEl && (titleEl.getAttribute('title') || titleEl.textContent)) ||
        card.getAttribute('data-name') ||
        '';

      let price = null;
      const dataPrice = card.getAttribute('data-price');
      if (dataPrice) price = parsePriceString(dataPrice);

      if (price === null) {
        const priceEl = card.querySelector(
          '[itemprop="price"], [data-price], .f-priceBox-price, .current-price, .price, .Price'
        );
        if (priceEl) {
          price = parsePriceString(
            priceEl.getAttribute('content') ||
              priceEl.getAttribute('data-price') ||
              priceEl.textContent ||
              ''
          );
        }
      }

      if (!title.trim() || price === null) continue;

      const linkEl = card.querySelector('a[href]');
      candidates.push({
        title: title.replace(/\s+/g, ' ').trim(),
        price,
        url: linkEl ? linkEl.getAttribute('href') : null,
        source: 'dom'
      });
    }

    return candidates;
  }

  function extractRegexCardCandidates(html) {
    const candidates = [];
    const blockRe =
      /<(?:article|div|li)[^>]*(?:itemtype="[^"]*schema\.org\/Product"|class="[^"]*(?:product-card|ProductCard|Article-item|prdtBloc|offerList-item)[^"]*"|data-price="[^"]+")[^>]*>([\s\S]{0,4000}?)<\/(?:article|div|li)>/gi;
    let m;
    while ((m = blockRe.exec(html)) !== null) {
      const fullBlock = m[0];
      const inner = m[1];

      let price = null;
      const attrPrice = fullBlock.match(/(?:data-price|content)="([^"]*\d[^"]*)"/i);
      if (attrPrice) price = parsePriceString(attrPrice[1]);
      if (price === null) {
        const priceNode = inner.match(
          /class="[^"]*(?:f-priceBox-price|current-price|price|Price)[^"]*"[^>]*>([^<]+)</i
        );
        if (priceNode) price = parsePriceString(priceNode[1]);
      }
      if (price === null) continue;

      let title = '';
      const titleAttr = inner.match(/itemprop="name"[^>]*>([^<]+)</i) ||
        inner.match(/<(?:h2|h3)[^>]*>(?:<a[^>]*>)?([^<]+)/i) ||
        inner.match(/title="([^"]+)"/i);
      if (titleAttr) title = titleAttr[1].replace(/\s+/g, ' ').trim();
      if (!title) continue;

      const hrefMatch = inner.match(/href="([^"]+)"/i);
      candidates.push({
        title,
        price,
        url: hrefMatch ? hrefMatch[1] : null,
        source: 'regex'
      });
    }
    return candidates;
  }

  function parseRetailerSearchHtml(html, retailer, context = {}) {
    const targetRetailer = retailer || { currency: 'EUR' };
    const searchUrl = context.searchUrl || null;
    const httpStatus = typeof context.httpStatus === 'number' ? context.httpStatus : 200;

    if (detectRetailerBlock(html, httpStatus)) {
      return {
        status: 'blocked',
        price: null,
        currency: targetRetailer.currency,
        url: searchUrl,
        matchedTitle: null,
        shipping: null
      };
    }

    if (typeof html !== 'string' || !html.trim()) {
      return {
        status: 'error',
        price: null,
        currency: targetRetailer.currency,
        url: searchUrl,
        matchedTitle: null,
        shipping: null
      };
    }

    const candidates = [
      ...extractJsonLdCandidatesFromHtml(html),
      ...(typeof DOMParser !== 'undefined'
        ? extractDomCardCandidates(html)
        : extractRegexCardCandidates(html))
    ];

    const query = context.query || '';
    const targetTitle = context.targetTitle || query;
    const refPrice = context.referencePriceInRetailerCurrency;
    const eanQuery = isValidEan(query) ? query.trim() : null;

    const scored = [];
    for (const cand of candidates) {
      if (typeof cand.price !== 'number' || !Number.isFinite(cand.price) || cand.price <= 0) {
        continue;
      }
      if (isAccessoryMismatch(cand.title, targetTitle)) {
        continue;
      }
      if (typeof refPrice === 'number' && Number.isFinite(refPrice) && refPrice > 0) {
        if (cand.price < refPrice * 0.35 || cand.price > refPrice * 3.0) {
          continue;
        }
      }

      const exactEan = Boolean(eanQuery && cand.ean && String(cand.ean).trim() === eanQuery);
      const score = exactEan ? 1.0 : computeTitleRelevance(cand.title, targetTitle || query);
      if (score < 0.35) continue;

      scored.push({
        cand,
        score,
        priceDiff:
          typeof refPrice === 'number' && refPrice > 0
            ? Math.abs(cand.price - refPrice)
            : cand.price
      });
    }

    if (scored.length === 0) {
      return {
        status: 'no_match',
        price: null,
        currency: targetRetailer.currency,
        url: searchUrl,
        matchedTitle: null,
        shipping: null
      };
    }

    scored.sort((a, b) => {
      if (Math.abs(b.score - a.score) > 0.08) return b.score - a.score;
      return a.cand.price - b.cand.price;
    });

    const winner = scored[0].cand;
    return {
      status: 'ok',
      price: winner.price,
      currency: targetRetailer.currency,
      url: resolveUrl(winner.url, searchUrl),
      matchedTitle: winner.title,
      shipping: null
    };
  }

  const api = {
    isValidEan,
    buildProductSearchQuery,
    detectRetailerBlock,
    isAccessoryMismatch,
    computeTitleRelevance,
    parseRetailerSearchHtml
  };

  root.AmazonPriceCompare = Object.assign(root.AmazonPriceCompare || {}, api);

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : self);

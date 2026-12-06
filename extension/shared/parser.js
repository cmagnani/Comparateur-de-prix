(function (root) {
  'use strict';

  const ASIN_URL_RE =
    /(?:\/dp\/|\/gp\/product\/|\/gp\/aw\/d\/|\/exec\/obidos\/ASIN\/)([A-Z0-9]{10})(?:[/?#]|$)/i;
  const ASIN_VALID_RE = /^[A-Z0-9]{10}$/i;

  const UNAVAILABLE_PATTERNS = [
    /actuellement indisponible/i,
    /temporairement en rupture/i,
    /currently unavailable/i,
    /temporarily out of stock/i,
    /derzeit nicht verfügbar/i,
    /momentan nicht verfügbar/i,
    /attualmente non disponibile/i,
    /no disponible/i,
    /temporalmente agotado/i,
    /tijdelijk niet op voorraad/i,
    /momenteel niet verkrijgbaar/i,
    /obecnie niedostępny/i,
    /för närvarande inte tillgänglig/i
  ];

  const FREE_SHIPPING_PATTERNS = [
    /livraison gratuite/i,
    /free delivery/i,
    /free shipping/i,
    /kostenlose lieferung/i,
    /gratisversand/i,
    /consegna gratuita/i,
    /spedizione gratuita/i,
    /envío gratis/i,
    /entrega gratis/i,
    /gratis bezorging/i,
    /darmowa dostawa/i,
    /fri frakt/i
  ];

  function isValidAsin(value) {
    return typeof value === 'string' && ASIN_VALID_RE.test(value.trim());
  }

  function extractAsinFromUrl(url) {
    if (typeof url !== 'string' || !url) return null;
    const match = url.match(ASIN_URL_RE);
    return match ? match[1].toUpperCase() : null;
  }

  function parsePriceString(rawText) {
    if (typeof rawText !== 'string' || !rawText.trim()) return null;

    // Normalize non-breaking spaces and strip currency tokens
    let cleaned = rawText
      .replace(/[\u00a0\u202f\u2009]/g, ' ')
      .replace(/CDN\$|US\$|CA\$|EUR|GBP|USD|CAD|PLN|SEK|zł|kr|[€£$]/gi, ' ')
      .trim();

    // Extract first numeric sequence with optional thousand/decimal separators
    const match = cleaned.match(/\d[\d\s.,]*\d|\d/);
    if (!match) return null;

    let numStr = match[0].replace(/\s+/g, '');

    const hasComma = numStr.includes(',');
    const hasDot = numStr.includes('.');

    if (hasComma && hasDot) {
      const lastComma = numStr.lastIndexOf(',');
      const lastDot = numStr.lastIndexOf('.');
      if (lastComma > lastDot) {
        // European: 1.299,99 -> 1299.99
        numStr = numStr.replace(/\./g, '').replace(',', '.');
      } else {
        // US/UK: 1,299.99 -> 1299.99
        numStr = numStr.replace(/,/g, '');
      }
    } else if (hasComma) {
      const parts = numStr.split(',');
      if (parts.length === 2 && parts[1].length <= 2) {
        numStr = `${parts[0]}.${parts[1]}`;
      } else if (parts.length > 2) {
        // Multiple commas => thousand separators: 1,299,000
        numStr = numStr.replace(/,/g, '');
      } else if (parts.length === 2 && parts[1].length === 3) {
        // Ambiguous e.g. 1,299 -> treat as thousands if 3 digits after separator
        numStr = numStr.replace(/,/g, '');
      } else {
        numStr = numStr.replace(',', '.');
      }
    } else if (hasDot) {
      const parts = numStr.split('.');
      if (parts.length > 2) {
        numStr = numStr.replace(/\./g, '');
      } else if (parts.length === 2 && parts[1].length === 3 && parts[0].length <= 3) {
        // e.g. 1.299 -> 1299 (German/Italian thousands format without decimals)
        numStr = numStr.replace(/\./g, '');
      }
    }

    const parsed = Number.parseFloat(numStr);
    if (!Number.isFinite(parsed) || parsed <= 0) return null;
    return parsed;
  }

  function detectCaptchaOrBlock(html, status) {
    if (status === 503 || status === 429) return true;
    if (typeof html !== 'string' || !html) return false;
    return (
      /\/errors\/validateCaptcha/i.test(html) ||
      /opfcaptcha/i.test(html) ||
      /Type the characters you see/i.test(html) ||
      /Saisissez les caractères que vous voyez/i.test(html) ||
      /Geben Sie die Zeichen ein/i.test(html) ||
      /api-services-support@amazon\.com/i.test(html) ||
      /Robot Check/i.test(html)
    );
  }

  function isUnavailableText(text) {
    if (typeof text !== 'string' || !text) return false;
    return UNAVAILABLE_PATTERNS.some((re) => re.test(text));
  }

  function extractPriceFromDomNode(node) {
    if (!node) return null;
    const offscreen = node.querySelector && node.querySelector('.a-offscreen');
    if (offscreen && offscreen.textContent) {
      const p = parsePriceString(offscreen.textContent);
      if (p !== null) return p;
    }

    const whole = node.querySelector && node.querySelector('.a-price-whole');
    if (whole && whole.textContent) {
      const fraction = node.querySelector('.a-price-fraction');
      const wholeClean = whole.textContent.replace(/[^\d]/g, '');
      const fracClean = fraction ? fraction.textContent.replace(/[^\d]/g, '') : '';
      if (wholeClean) {
        const combined = fracClean ? `${wholeClean}.${fracClean}` : wholeClean;
        const p = parsePriceString(combined);
        if (p !== null) return p;
      }
    }

    return parsePriceString(node.textContent || '');
  }

  function extractShippingFromText(text) {
    if (!text) return null;
    const normalized = text.replace(/\s+/g, ' ').trim();
    if (FREE_SHIPPING_PATTERNS.some((re) => re.test(normalized))) {
      return 'Livraison gratuite';
    }
    const priceMatch = normalized.match(/(?:€|£|\$|EUR|GBP|USD|zł|kr)\s*\d+[\d.,]*|\d+[\d.,]*\s*(?:€|£|\$|EUR|GBP|USD|zł|kr)/i);
    if (priceMatch) {
      const p = parsePriceString(priceMatch[0]);
      if (p !== null) return `+${priceMatch[0].trim()}`;
    }
    return null;
  }

  function parseWithDomParser(html, site) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');

    const scopedSelectors = [
      '#corePrice_feature_div',
      '#corePriceDisplay_desktop_feature_div',
      '#apex_desktop',
      '#apex_offerDisplay_desktop',
      '#desktop_buybox',
      '#buybox'
    ];

    let price = null;

    for (const scopeSel of scopedSelectors) {
      const scope = doc.querySelector(scopeSel);
      if (!scope) continue;

      const candidates = scope.querySelectorAll(
        '.priceToPay, .apexPriceToPay, .a-price:not([data-a-strike="true"]):not(.a-text-price)'
      );
      for (const cand of candidates) {
        if (cand.closest('[data-a-strike="true"], .a-text-price')) continue;
        const p = extractPriceFromDomNode(cand);
        if (p !== null) {
          price = p;
          break;
        }
      }
      if (price !== null) break;
    }

    if (price === null) {
      const hiddenInput = doc.querySelector(
        'input#twister-plus-price-data-price, input#attach-base-product-price'
      );
      if (hiddenInput) {
        const p = parsePriceString(hiddenInput.getAttribute('value') || '');
        if (p !== null) price = p;
      }
    }

    if (price === null) {
      const asinPriceEl = doc.querySelector('[data-asin-price]');
      if (asinPriceEl) {
        const p = parsePriceString(asinPriceEl.getAttribute('data-asin-price') || '');
        if (p !== null) price = p;
      }
    }

    if (price === null) {
      const legacySelectors = [
        '#priceblock_ourprice',
        '#priceblock_dealprice',
        '#priceblock_saleprice',
        '#price_inside_buybox',
        '#newBuyBoxPrice'
      ];
      for (const sel of legacySelectors) {
        const el = doc.querySelector(sel);
        if (el) {
          const p = parsePriceString(el.textContent || '');
          if (p !== null) {
            price = p;
            break;
          }
        }
      }
    }

    // Check embedded JSON / JSON-LD fallback inside script tags
    if (price === null) {
      price = extractEmbeddedJsonPrice(html);
    }

    const outOfStockEl = doc.querySelector('#outOfStock, #availability');
    const availabilityText = outOfStockEl ? outOfStockEl.textContent || '' : '';

    const deliveryEl = doc.querySelector(
      '#mir-layout-DELIVERY_BLOCK, #deliveryBlockMessage, [data-csa-c-delivery-price]'
    );
    let shipping = null;
    if (deliveryEl) {
      const csaPrice = deliveryEl.getAttribute('data-csa-c-delivery-price');
      shipping = extractShippingFromText(csaPrice || deliveryEl.textContent || '');
    }

    const prime = Boolean(
      doc.querySelector('#prime-header-badge, .a-icon-prime, [aria-label*="Prime"]')
    );

    if (price !== null) {
      return {
        status: 'ok',
        price,
        currency: site.currency,
        shipping,
        prime
      };
    }

    if (doc.querySelector('#outOfStock') || isUnavailableText(availabilityText)) {
      return {
        status: 'unavailable',
        price: null,
        currency: site.currency,
        shipping: null,
        prime: false
      };
    }

    return {
      status: 'unavailable',
      price: null,
      currency: site.currency,
      shipping: null,
      prime: false
    };
  }

  function extractEmbeddedJsonPrice(html) {
    const jsonPatterns = [
      /"priceAmount"\s*:\s*"?(\d+(?:[.,]\d+)?)"?/i,
      /"buyingPrice"\s*:\s*"?(\d+(?:[.,]\d+)?)"?/i,
      /"price"\s*:\s*"?(\d+(?:[.,]\d+)?)"?\s*,\s*"priceCurrency"/i
    ];
    for (const re of jsonPatterns) {
      const m = html.match(re);
      if (m) {
        const p = parsePriceString(m[1]);
        if (p !== null) return p;
      }
    }
    return null;
  }

  function stripTags(str) {
    return str.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function parseWithHtmlStrings(html, site) {
    // 1. Extract scoped corePrice / apex / buybox region if present
    const regionPatterns = [
      /<div[^>]+id="(?:corePrice_feature_div|corePriceDisplay_desktop_feature_div|apex_desktop|apex_offerDisplay_desktop|desktop_buybox|buybox)"[^>]*>([\s\S]{0,15000})/i
    ];

    let price = null;
    for (const regionRe of regionPatterns) {
      const regionMatch = html.match(regionRe);
      if (!regionMatch) continue;
      const snippet = regionMatch[1];

      // Remove strike-through spans before extracting price
      const cleanedSnippet = snippet
        .replace(/<span[^>]+data-a-strike="true"[^>]*>[\s\S]*?<\/span>\s*<\/span>/gi, '')
        .replace(/<span[^>]+class="[^"]*a-text-price[^"]*"[^>]*>[\s\S]*?<\/span>/gi, '');

      const priceToPayMatch = cleanedSnippet.match(
        /class="[^"]*(?:priceToPay|apexPriceToPay|a-price)[^"]*"[^>]*>([\s\S]{0,1200})/i
      );
      if (priceToPayMatch) {
        const offscreenMatch = priceToPayMatch[1].match(
          /class="[^"]*a-offscreen[^"]*"[^>]*>([^<]+)</i
        );
        if (offscreenMatch) {
          price = parsePriceString(offscreenMatch[1]);
        }
        if (price === null) {
          const wholeM = priceToPayMatch[1].match(/class="[^"]*a-price-whole[^"]*"[^>]*>([^<]+)/i);
          const fracM = priceToPayMatch[1].match(/class="[^"]*a-price-fraction[^"]*"[^>]*>([^<]+)/i);
          if (wholeM) {
            const w = wholeM[1].replace(/[^\d]/g, '');
            const f = fracM ? fracM[1].replace(/[^\d]/g, '') : '';
            if (w) price = parsePriceString(f ? `${w}.${f}` : w);
          }
        }
      }
      if (price !== null) break;
    }

    // 2. Hidden price inputs
    if (price === null) {
      const inputMatch = html.match(
        /<input[^>]+id="(?:twister-plus-price-data-price|attach-base-product-price)"[^>]+value="([^"]+)"/i
      );
      if (inputMatch) price = parsePriceString(inputMatch[1]);
    }

    if (price === null) {
      const dataAttrMatch = html.match(/data-asin-price="([^"]+)"/i);
      if (dataAttrMatch) price = parsePriceString(dataAttrMatch[1]);
    }

    // 3. Legacy price blocks
    if (price === null) {
      const legacyMatch = html.match(
        /id="(?:priceblock_ourprice|priceblock_dealprice|priceblock_saleprice|price_inside_buybox|newBuyBoxPrice)"[^>]*>([^<]+)</i
      );
      if (legacyMatch) price = parsePriceString(legacyMatch[1]);
    }

    // 4. Embedded JSON fallback
    if (price === null) {
      price = extractEmbeddedJsonPrice(html);
    }

    // Shipping
    let shipping = null;
    const deliveryMatch = html.match(
      /id="(?:mir-layout-DELIVERY_BLOCK|deliveryBlockMessage)"[^>]*>([\s\S]{0,2000})/i
    );
    if (deliveryMatch) {
      shipping = extractShippingFromText(stripTags(deliveryMatch[1]));
    }

    const prime = /a-icon-prime|prime-header-badge/i.test(html);

    if (price !== null) {
      return {
        status: 'ok',
        price,
        currency: site.currency,
        shipping,
        prime
      };
    }

    const availMatch = html.match(/id="(?:outOfStock|availability)"[^>]*>([\s\S]{0,1500})/i);
    if (availMatch || isUnavailableText(html)) {
      return {
        status: 'unavailable',
        price: null,
        currency: site.currency,
        shipping: null,
        prime: false
      };
    }

    return {
      status: 'unavailable',
      price: null,
      currency: site.currency,
      shipping: null,
      prime: false
    };
  }

  function parseAmazonProductHtml(html, site, httpStatus = 200) {
    const targetSite = site || { currency: 'EUR' };

    if (httpStatus === 404 || httpStatus === 410) {
      return {
        status: 'not_found',
        price: null,
        currency: targetSite.currency,
        shipping: null,
        prime: false
      };
    }

    if (detectCaptchaOrBlock(html, httpStatus)) {
      return {
        status: 'captcha',
        price: null,
        currency: targetSite.currency,
        shipping: null,
        prime: false
      };
    }

    if (typeof html !== 'string' || !html.trim()) {
      return {
        status: 'error',
        price: null,
        currency: targetSite.currency,
        shipping: null,
        prime: false
      };
    }

    if (typeof DOMParser !== 'undefined') {
      return parseWithDomParser(html, targetSite);
    }
    return parseWithHtmlStrings(html, targetSite);
  }

  const api = {
    isValidAsin,
    extractAsinFromUrl,
    parsePriceString,
    detectCaptchaOrBlock,
    isUnavailableText,
    parseAmazonProductHtml
  };

  root.AmazonPriceCompare = Object.assign(root.AmazonPriceCompare || {}, api);

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : self);

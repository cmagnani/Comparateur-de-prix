(function (root) {
  'use strict';

  const FALLBACK_RATES_EUR = {
    EUR: 1,
    GBP: 0.85,
    USD: 1.08,
    PLN: 4.30,
    SEK: 11.40,
    CAD: 1.48
  };

  function convertCurrency(amount, fromCurrency, toCurrency, ratesEur) {
    if (typeof amount !== 'number' || !Number.isFinite(amount)) return null;
    const from = String(fromCurrency || 'EUR').toUpperCase();
    const to = String(toCurrency || 'EUR').toUpperCase();
    if (from === to) return amount;

    const rates = Object.assign({}, FALLBACK_RATES_EUR, ratesEur || {});
    const fromRate = rates[from];
    const toRate = rates[to];
    if (!fromRate || !toRate || fromRate <= 0 || toRate <= 0) {
      return null;
    }

    const amountInEur = amount / fromRate;
    return amountInEur * toRate;
  }

  function formatPrice(amount, currency, locale = 'fr-FR') {
    if (typeof amount !== 'number' || !Number.isFinite(amount)) return '—';
    const curr = String(currency || 'EUR').toUpperCase();
    try {
      return new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: curr,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      }).format(amount);
    } catch (_err) {
      return `${amount.toFixed(2)} ${curr}`;
    }
  }

  function formatDiff(
    targetAmount,
    baseAmount,
    currency,
    locale = 'fr-FR',
    sameLabel = 'Identique'
  ) {
    if (
      typeof targetAmount !== 'number' ||
      !Number.isFinite(targetAmount) ||
      typeof baseAmount !== 'number' ||
      !Number.isFinite(baseAmount) ||
      baseAmount <= 0
    ) {
      return { text: '—', percent: null, direction: 'same', diffAmount: 0 };
    }

    const diff = targetAmount - baseAmount;
    const pct = (diff / baseAmount) * 100;
    const absDiff = Math.abs(diff);

    if (absDiff < 0.01) {
      return { text: sameLabel, percent: 0, direction: 'same', diffAmount: 0 };
    }

    const sign = diff < 0 ? '-' : '+';
    const pctSign = diff < 0 ? '-' : '+';
    const formattedAbs = formatPrice(absDiff, currency, locale);
    const formattedPct = `${pctSign}${Math.abs(pct).toFixed(1)}%`;

    return {
      text: `${sign}${formattedAbs} (${formattedPct})`,
      percent: pct,
      direction: diff < 0 ? 'cheaper' : 'expensive',
      diffAmount: diff
    };
  }

  const api = {
    FALLBACK_RATES_EUR,
    convertCurrency,
    formatPrice,
    formatDiff
  };

  root.AmazonPriceCompare = Object.assign(root.AmazonPriceCompare || {}, api);

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : self);

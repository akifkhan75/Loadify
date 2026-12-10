/** Formats integer minor units in an ISO currency using the currency's own decimal exponent. */
export function formatMoney(amountMinor: number, currency: string, locale = 'en-PK'): string {
  try {
    const digits = new Intl.NumberFormat(locale, { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: digits,
    }).format(amountMinor / 10 ** digits);
  } catch {
    // Unknown currency code or no Intl support: stay truthful rather than guess a symbol.
    return `${currency} ${(amountMinor / 100).toFixed(2)}`;
  }
}

/** Converts a user-entered major amount (e.g. 1500.50) to integer minor units using the currency's exponent. */
export function toMinorUnits(major: number, currency: string, locale = 'en-PK'): number {
  let digits = 2;
  try {
    digits = new Intl.NumberFormat(locale, { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    /* unknown currency: assume 2 decimals */
  }
  return Math.round(major * 10 ** digits);
}

/** Parses text typed into a money field ("1,500", " 1500.5 ") into a positive number, or null. */
export function parseMoneyInput(text: string): number | null {
  const cleaned = text.replace(/[,\s]/g, '');
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? n : null;
}

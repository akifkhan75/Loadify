/** Formats integer minor units in the given ISO currency, using that currency's own decimal exponent. */
export function formatMoney(amountMinor: number, currency: string, locale = 'en-PK'): string {
  const probe = new Intl.NumberFormat(locale, { style: 'currency', currency });
  const digits = probe.resolvedOptions().maximumFractionDigits ?? 2;
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  }).format(amountMinor / 10 ** digits);
}

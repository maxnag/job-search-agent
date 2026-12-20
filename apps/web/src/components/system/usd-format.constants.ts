/**
 * How a price is shown: cents are too coarse — a call costs a fraction of one
 *
 * @type {Intl.NumberFormatOptions}
 */
export const USD_FORMAT = {
  style: 'currency',
  currency: 'USD',
  currencyDisplay: 'narrowSymbol',
  minimumFractionDigits: 2,
  maximumFractionDigits: 4
} as const satisfies Intl.NumberFormatOptions;

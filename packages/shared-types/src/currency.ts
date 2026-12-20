/** Currencies supported as the trading journal account currency. */
export const ACCOUNT_CURRENCIES = ['USD', 'EUR', 'GBP', 'IDR', 'USC'] as const;
export type AccountCurrency = (typeof ACCOUNT_CURRENCIES)[number];

export const ACCOUNT_CURRENCY_LABELS: Record<AccountCurrency, string> = {
  USD: 'US Dollar (USD)',
  EUR: 'Euro (EUR)',
  GBP: 'British Pound (GBP)',
  IDR: 'Rupiah Indonesia (IDR)',
  USC: 'US Cent — akun cent (USC)',
};

/**
 * A cent account quotes prices in USD but balances/reporting are in cents.
 * 1 USD = 100 USC. Used by the trading engine for quote->account conversion.
 */
export const CENTS_PER_USD = 100;

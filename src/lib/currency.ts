export type CurrencyCode = 'USD' | 'ZAR' | 'GBP' | 'EUR'

export type PriceBook = {
  locale: string
  premiumMonthly: number
  premiumAnnual: number // keep this at 10 x premiumMonthly so "2 months free" stays true
  churchMin: number
  tier1: number // members 1-50, per member per month
  tier2: number // members 51-200
  tier3: number // members 201-500
}

// USD is your current pricing. ZAR, GBP and EUR are the same prices converted at roughly
// R16.4 / £0.76 / €0.87 per US$1 and rounded to clean numbers. Adjust them whenever you like.
// A currency whose premiumMonthly is 0 is treated as "not set up yet":
// it is hidden from the selector and visitors fall back to USD.
export const PRICES: Record<CurrencyCode, PriceBook> = {
  USD: {
    locale: 'en-US',
    premiumMonthly: 4,
    premiumAnnual: 40,
    churchMin: 20,
    tier1: 1,
    tier2: 0.6,
    tier3: 0.4,
  },
  ZAR: {
    locale: 'en-ZA',
    premiumMonthly: 65,
    premiumAnnual: 650,
    churchMin: 330,
    tier1: 16.5,
    tier2: 10,
    tier3: 6.5,
  },
  GBP: {
    locale: 'en-GB',
    premiumMonthly: 3,
    premiumAnnual: 30,
    churchMin: 15,
    tier1: 0.75,
    tier2: 0.45,
    tier3: 0.3,
  },
  EUR: {
    locale: 'en-IE',
    premiumMonthly: 3.5,
    premiumAnnual: 35,
    churchMin: 17.5,
    tier1: 0.85,
    tier2: 0.5,
    tier3: 0.35,
  },
}

export const isConfigured = (code: CurrencyCode) => PRICES[code].premiumMonthly > 0

export const availableCurrencies = () =>
  (Object.keys(PRICES) as CurrencyCode[]).filter(isConfigured)

const EUROZONE = ['DE', 'FR', 'ES', 'IT', 'NL', 'BE', 'IE', 'AT', 'PT', 'FI', 'GR']

export function currencyForCountry(country?: string | null): CurrencyCode {
  const c = (country || '').toUpperCase()
  let code: CurrencyCode = 'USD'
  if (c === 'ZA') code = 'ZAR'
  else if (c === 'GB') code = 'GBP'
  else if (EUROZONE.includes(c)) code = 'EUR'
  return isConfigured(code) ? code : 'USD'
}

export function formatMoney(amount: number, code: CurrencyCode) {
  return new Intl.NumberFormat(PRICES[code].locale, {
    style: 'currency',
    currency: code,
  }).format(amount)
}

export function monthsFree(p: PriceBook) {
  return Math.max(0, Math.round(12 - p.premiumAnnual / p.premiumMonthly))
}

// Monthly church price using graduated brackets. Returns null above 500 (custom quote).
export function churchMonthly(count: number, p: PriceBook) {
  if (count > 500) return null
  const total =
    Math.min(count, 50) * p.tier1 +
    Math.max(0, Math.min(count - 50, 150)) * p.tier2 +
    Math.max(0, count - 200) * p.tier3
  return Math.max(p.churchMin, total)
}

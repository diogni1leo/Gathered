import type { Metadata } from 'next'
import { detectCurrency } from '@/lib/app-props'
import { PRICES } from '@/lib/currency'
import { absoluteUrl, pageMetadata } from '@/lib/seo'
import GatheredApp from '../components/GatheredApp'
import JsonLd from '../components/JsonLd'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = pageMetadata(
  'Plans and pricing',
  'Gathered is free to join. Premium costs R65 a month or R650 a year, and churches pay per joined member with a 30-day free trial.',
  '/pricing',
)

export default async function PricingPage() {
  const initialCurrency = await detectCurrency()
  const offer = (name: string, price: number, currency: 'ZAR' | 'USD') => ({
    '@type': 'Offer',
    name,
    price: String(price),
    priceCurrency: currency,
    url: absoluteUrl('/pricing'),
  })
  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'WebApplication',
          name: 'Gathered',
          applicationCategory: 'LifestyleApplication',
          operatingSystem: 'Web',
          url: absoluteUrl('/'),
          offers: [
            offer('Free', 0, 'ZAR'),
            offer('Premium, monthly', PRICES.ZAR.premiumMonthly, 'ZAR'),
            offer('Premium, yearly', PRICES.ZAR.premiumAnnual, 'ZAR'),
            offer('Premium, monthly', PRICES.USD.premiumMonthly, 'USD'),
            offer('Premium, yearly', PRICES.USD.premiumAnnual, 'USD'),
          ],
        }}
      />
      <GatheredApp directoryChurches={[]} initialCurrency={initialCurrency} initialPage="pricing" />
    </>
  )
}

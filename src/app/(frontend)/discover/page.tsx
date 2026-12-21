import type { Metadata } from 'next'
import { detectCurrency, loadDirectoryChurches } from '@/lib/app-props'
import { pageMetadata } from '@/lib/seo'
import GatheredApp from '../components/GatheredApp'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = pageMetadata(
  'Find a church near you',
  'Search the Gathered church directory by your location, suburb or postcode, and see distance, denomination and service times.',
  '/discover',
)

export default async function DiscoverPage() {
  const [directoryChurches, initialCurrency] = await Promise.all([
    loadDirectoryChurches(),
    detectCurrency(),
  ])
  return (
    <GatheredApp
      directoryChurches={directoryChurches}
      initialCurrency={initialCurrency}
      initialPage="discover"
    />
  )
}

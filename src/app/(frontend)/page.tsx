import type { Metadata } from 'next'
import { detectCurrency, loadDirectoryChurches } from '@/lib/app-props'
import GatheredApp from './components/GatheredApp'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { alternates: { canonical: '/' } }

export default async function HomePage() {
  const [directoryChurches, initialCurrency] = await Promise.all([
    loadDirectoryChurches(),
    detectCurrency(),
  ])
  return <GatheredApp directoryChurches={directoryChurches} initialCurrency={initialCurrency} />
}

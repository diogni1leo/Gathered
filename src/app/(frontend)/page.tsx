import { headers } from 'next/headers'
import { getSupabaseChurches, type SupabaseChurch } from '@/lib/supabase-directory'
import { currencyForCountry } from '@/lib/currency'
import GatheredApp, { type DirectoryChurch } from './components/GatheredApp'

export const dynamic = 'force-dynamic'

export default async function HomePage() {
  // If the directory request fails, the site still loads (with an empty church list).
  let churches: SupabaseChurch[] = []
  try {
    churches = await getSupabaseChurches()
  } catch (error) {
    console.error('Church directory failed to load', error)
  }

  const directoryChurches: DirectoryChurch[] = churches.map((church) => {
    const [lon, lat] = church.location
    const address = church.address
    const serviceTimes = church.serviceTimes
      .map((service) => `${service.label} ${service.time}`)
      .join(' · ')

    return {
      id: church.id,
      name: church.name,
      address: [
        address.line1,
        address.line2,
        address.locality,
        address.region,
        address.postalCode,
        address.country,
      ]
        .filter(Boolean)
        .join(', '),
      distance: 0,
      denomination: church.denomination.name,
      services: serviceTimes || 'Contact the church for service times',
      website: church.website.replace(/^https?:\/\//, ''),
      hasGroup: church.publicPageEnabled,
      lat,
      lon,
    }
  })

  // Country comes from CloudFront's viewer-country header (enable it in the origin request policy).
  // Without it everyone starts in USD and can use the currency selector.
  const requestHeaders = await headers()
  const country =
    requestHeaders.get('cloudfront-viewer-country') ?? requestHeaders.get('x-vercel-ip-country')
  const initialCurrency = currencyForCountry(country)

  return <GatheredApp directoryChurches={directoryChurches} initialCurrency={initialCurrency} />
}

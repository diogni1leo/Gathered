import 'server-only'
import { headers } from 'next/headers'
import { currencyForCountry, type CurrencyCode } from '@/lib/currency'
import { getSupabaseChurches } from '@/lib/supabase-directory'

export type DirectoryChurchData = {
  id: string
  name: string
  address: string
  distance: number
  denomination: string
  services: string
  website: string
  hasGroup: boolean
  lat: number
  lon: number
}

// If the directory request fails, the site still loads with an empty church list.
export async function loadDirectoryChurches(): Promise<DirectoryChurchData[]> {
  try {
    const churches = await getSupabaseChurches()
    return churches.map((church) => {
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
  } catch (error) {
    console.error('Church directory failed to load', error)
    return []
  }
}

// Vercel sends the visitor's country; without it everyone starts in USD and can switch.
export async function detectCurrency(): Promise<CurrencyCode> {
  const requestHeaders = await headers()
  const country =
    requestHeaders.get('x-vercel-ip-country') ?? requestHeaders.get('cloudfront-viewer-country')
  return currencyForCountry(country)
}

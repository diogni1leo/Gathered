import 'server-only'
import { projectId, publicAnonKey } from '../../utils/supabase/info'

export type SupabaseChurch = {
  id: string
  name: string
  slug: string
  status: 'approved'
  website: string
  location: [number, number]
  address: {
    line1: string
    line2: string | null
    locality: string
    region: string | null
    postalCode: string | null
    country: string
  }
  denomination: {
    id: string
    name: string
    slug: string
  }
  serviceTimes: Array<{
    id: string
    label: string
    dayOfWeek: string
    time: string
  }>
  publicPageEnabled: boolean
}

type DirectoryResponse = {
  id: string
  name: string
  slug: string
  status: 'approved'
  website: string | null
  longitude: number
  latitude: number
  address_line1: string
  address_line2: string | null
  locality: string
  region: string | null
  postal_code: string | null
  country: string
  public_page_enabled: boolean
  denominations: {
    id: string
    name: string
    slug: string
  } | null
  church_services: Array<{
    id: string
    label: string
    day_of_week: string
    time: string
  }>
}

const restBaseURL = `https://${projectId}.supabase.co/rest/v1`

export async function getSupabaseChurches(): Promise<SupabaseChurch[]> {
  const query = new URLSearchParams({
    select:
      'id,name,slug,status,website,longitude,latitude,address_line1,address_line2,locality,region,postal_code,country,public_page_enabled,denominations(id,name,slug),church_services(id,label,day_of_week,time)',
    status: 'eq.approved',
    order: 'public_page_enabled.desc,name.asc',
  })
  const response = await fetch(`${restBaseURL}/churches?${query}`, {
    cache: 'no-store',
    headers: {
      apikey: publicAnonKey,
      Authorization: `Bearer ${publicAnonKey}`,
    },
  })

  if (!response.ok) {
    throw new Error(`Supabase directory request failed with status ${response.status}`)
  }

  const rows = (await response.json()) as DirectoryResponse[]
  if (!Array.isArray(rows)) {
    throw new Error('Supabase directory returned an invalid response')
  }

  return rows.map((church) => ({
    id: church.id,
    name: church.name,
    slug: church.slug,
    status: church.status,
    website: church.website ?? '',
    location: [church.longitude, church.latitude],
    address: {
      line1: church.address_line1,
      line2: church.address_line2,
      locality: church.locality,
      region: church.region,
      postalCode: church.postal_code,
      country: church.country,
    },
    denomination: church.denominations ?? {
      id: '',
      name: 'Christian',
      slug: 'christian',
    },
    serviceTimes: church.church_services.map((service) => ({
      id: service.id,
      label: service.label,
      dayOfWeek: service.day_of_week,
      time: service.time,
    })),
    publicPageEnabled: church.public_page_enabled,
  }))
}

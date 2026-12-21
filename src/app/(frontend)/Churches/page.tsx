import type { Metadata } from 'next'
import Link from 'next/link'
import { getSupabaseChurches, type SupabaseChurch } from '@/lib/supabase-directory'
import { pageMetadata } from '@/lib/seo'
import { SiteFooter, SiteHeader } from '../components/SiteChrome'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = pageMetadata(
  'Church directory',
  'Browse churches on Gathered with their location, denomination and service times, or search by your own location to find a church near you.',
  '/churches',
)

export default async function ChurchesPage() {
  let churches: SupabaseChurch[] = []
  try {
    churches = await getSupabaseChurches()
  } catch (error) {
    console.error('Church directory failed to load', error)
  }
  return (
    <>
      <SiteHeader />
      <main className="page-width directory-page">
        <p className="eyebrow">Church directory</p>
        <h1>Churches on Gathered</h1>
        <p className="lede">
          Browse approved churches, or search by your own location to see the closest ones first.
        </p>
        <Link className="button" href="/discover">
          Find a church near me
        </Link>
        {churches.length === 0 ? (
          <p className="fine directory-empty">
            No churches have been added yet. Churches appear here once they are approved.
          </p>
        ) : (
          <ul className="directory-list">
            {churches.map((church) => (
              <li key={church.id}>
                <h2>
                  {church.publicPageEnabled ? (
                    <Link href={`/churches/${church.slug}`}>{church.name}</Link>
                  ) : (
                    church.name
                  )}
                </h2>
                <p>
                  {[church.address.locality, church.address.region, church.address.country]
                    .filter(Boolean)
                    .join(', ')}{' '}
                  · {church.denomination.name}
                </p>
              </li>
            ))}
          </ul>
        )}
      </main>
      <SiteFooter />
    </>
  )
}

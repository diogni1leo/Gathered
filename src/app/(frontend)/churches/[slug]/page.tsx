import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getSupabaseChurches, type SupabaseChurch } from '@/lib/supabase-directory'
import { absoluteUrl, pageMetadata } from '@/lib/seo'
import JsonLd from '../../components/JsonLd'
import { SiteFooter, SiteHeader } from '../../components/SiteChrome'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ slug: string }> }

async function findChurch(slug: string): Promise<SupabaseChurch | null> {
  try {
    const churches = await getSupabaseChurches()
    return churches.find((church) => church.slug === slug && church.publicPageEnabled) ?? null
  } catch (error) {
    console.error('Church page failed to load', error)
    return null
  }
}

const websiteUrl = (value: string) =>
  !value ? '' : /^https?:\/\//.test(value) ? value : `https://${value}`

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const church = await findChurch(slug)
  if (!church) return { title: 'Church not found', robots: { index: false, follow: false } }
  const times = church.serviceTimes.map((s) => `${s.label} ${s.time}`).join(', ')
  return pageMetadata(
    `${church.name}, ${church.address.locality}`,
    `${church.name} is a ${church.denomination.name} church in ${church.address.locality}.${times ? ` Services: ${times}.` : ''} See the address and website, and join the church group on Gathered.`,
    `/churches/${church.slug}`,
  )
}

export default async function ChurchDetailPage({ params }: Props) {
  const { slug } = await params
  const church = await findChurch(slug)
  if (!church) notFound()

  const { address } = church
  const street = [address.line1, address.line2].filter(Boolean).join(', ')
  const fullAddress = [street, address.locality, address.region, address.postalCode, address.country]
    .filter(Boolean)
    .join(', ')
  const site = websiteUrl(church.website)
  const [longitude, latitude] = church.location

  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'Church',
          name: church.name,
          url: absoluteUrl(`/churches/${church.slug}`),
          sameAs: site ? [site] : undefined,
          description: `${church.name} is a ${church.denomination.name} church in ${address.locality}.`,
          address: {
            '@type': 'PostalAddress',
            streetAddress: street,
            addressLocality: address.locality,
            addressRegion: address.region ?? undefined,
            postalCode: address.postalCode ?? undefined,
            addressCountry: address.country,
          },
          geo: { '@type': 'GeoCoordinates', latitude, longitude },
        }}
      />
      <SiteHeader />
      <main className="page-width church-detail">
        <p className="eyebrow">
          <Link href="/churches">Church directory</Link>
        </p>
        <h1>{church.name}</h1>
        <p className="lede">
          A {church.denomination.name} church in {address.locality}.
        </p>
        <div className="detail-grid">
          <div>
            <h2>Service times</h2>
            {church.serviceTimes.length > 0 ? (
              <ul className="service-list">
                {church.serviceTimes.map((service) => (
                  <li key={service.id}>
                    <strong>{service.label}</strong>
                    <span>
                      {service.dayOfWeek} · {service.time}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Contact the church for service times.</p>
            )}
            <h2>Join the community</h2>
            <p>
              Follow {church.name} and join its private group on Gathered to stay connected between
              Sundays.
            </p>
            <Link className="button" href="/">
              Join Gathered free
            </Link>
          </div>
          <aside className="detail-card">
            <p className="overline">Visit</p>
            <p>
              <strong>{church.name}</strong>
              <br />
              {fullAddress}
            </p>
            {site && (
              <p>
                <a href={site} target="_blank" rel="noreferrer">
                  {church.website.replace(/^https?:\/\//, '')}
                </a>
              </p>
            )}
          </aside>
        </div>
      </main>
      <SiteFooter />
    </>
  )
}
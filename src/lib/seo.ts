import type { Metadata } from 'next'
import { makeSiteSettings } from '@/lib/make-site-settings'

export const SITE_NAME = 'Gathered'
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(
  /\/$/,
  '',
)
export const SITE_DESCRIPTION =
  'Share testimonies, read Scripture, find a church near you and stay connected through church groups. A free Christian community app for South Africa.'
export const OG_IMAGE = '/community-table.png'

// Search engines are only invited in once site-settings.json says "index": true.
export const indexingEnabled = makeSiteSettings.robots?.index !== false

export const absoluteUrl = (path = '/') => `${SITE_URL}${path}`

// Safe to place inside a <script type="application/ld+json"> tag.
export const jsonLd = (data: object) => JSON.stringify(data).replace(/</g, '\\u003c')

export function pageMetadata(title: string, description: string, path: string): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: 'website',
      siteName: SITE_NAME,
      locale: 'en_ZA',
      title: `${title} | ${SITE_NAME}`,
      description,
      url: path,
      images: [OG_IMAGE],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} | ${SITE_NAME}`,
      description,
      images: [OG_IMAGE],
    },
  }
}

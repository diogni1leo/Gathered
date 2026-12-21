import type { Metadata } from 'next'
import { PRICES } from '@/lib/currency'
import { pageMetadata } from '@/lib/seo'
import JsonLd from '../components/JsonLd'
import { SiteFooter, SiteHeader } from '../components/SiteChrome'

export const metadata: Metadata = pageMetadata(
  'Frequently asked questions',
  'Answers about Gathered: what it is, what it costs, how to find a church near you, who can join and how your privacy is protected.',
  '/faq',
)

const zar = PRICES.ZAR
const usd = PRICES.USD

// Keep these answers true. Update them whenever a feature or price changes.
const faqs = [
  {
    q: 'What is Gathered?',
    a: 'Gathered is a Christian community app where you can share your testimony, read Scripture, find a church near you and join your church’s private group.',
  },
  {
    q: 'Is Gathered free?',
    a: `Yes. Joining, reading testimonies and public forums, and searching for a church are free. Premium adds unlimited testimonies, all Bible translations, notes and a private journal for R${zar.premiumMonthly} a month or R${zar.premiumAnnual} a year ($${usd.premiumMonthly} a month or $${usd.premiumAnnual} a year).`,
  },
  {
    q: 'How much does a church pay?',
    a: `Churches pay for each joined member, and every joined member gets full Premium access. Rates start at R${zar.tier1} per member for the first 50 members, with a minimum of R${zar.churchMin} a month and a 30-day free trial. Rates fall as the congregation grows, and groups above 500 members get a custom quote.`,
  },
  {
    q: 'How do I find a church near me?',
    a: 'Open the church finder, press “Use my current location” or type your suburb, town or postcode. Results show distance, denomination and service times, and churches with a Gathered group appear first.',
  },
  {
    q: 'Does Gathered store my location?',
    a: 'No. Your location is used only for the search, unless you choose to save the area to your profile.',
  },
  {
    q: 'Who can join Gathered?',
    a: 'Gathered is for people aged 16 and over. You sign up with your email address and confirm it with a link we send you.',
  },
  {
    q: 'Can my church leaders read my private notes?',
    a: 'No. Private notes, journals and prayer lists are visible only to you. Church admins can manage members and billing, but they cannot read your private content.',
  },
  {
    q: 'How do I add my church?',
    a: 'Create a church group and enter your church’s details. New registrations are reviewed before the church’s public page is switched on.',
  },
]

export default function FaqPage() {
  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: faqs.map((item) => ({
            '@type': 'Question',
            name: item.q,
            acceptedAnswer: { '@type': 'Answer', text: item.a },
          })),
        }}
      />
      <SiteHeader />
      <main className="page-width faq-page">
        <p className="eyebrow">Questions</p>
        <h1>Frequently asked questions</h1>
        <p className="lede">Short answers about Gathered, in plain language.</p>
        <div className="faq-list">
          {faqs.map((item) => (
            <details key={item.q}>
              <summary>{item.q}</summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
      </main>
      <SiteFooter />
    </>
  )
}

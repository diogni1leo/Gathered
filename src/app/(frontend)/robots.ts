import type { MetadataRoute } from 'next'
import { SITE_URL, indexingEnabled } from '@/lib/seo'

// Search and answer-engine crawlers. Training crawlers (GPTBot, ClaudeBot, Google-Extended)
// follow the "*" rule; add a disallow for them here if you want to opt out of AI training.
const answerBots = [
  'OAI-SearchBot',
  'ChatGPT-User',
  'PerplexityBot',
  'Perplexity-User',
  'Claude-SearchBot',
  'Claude-User',
]

export default function robots(): MetadataRoute.Robots {
  if (!indexingEnabled) {
    return { rules: [{ userAgent: '*', disallow: '/' }] }
  }
  return {
    rules: [
      { userAgent: '*', allow: '/' },
      { userAgent: answerBots, allow: '/' },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}

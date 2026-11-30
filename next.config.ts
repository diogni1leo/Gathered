import type { NextConfig } from 'next'
import path from 'path'

const makePublicPreviewURL = (() => {
  const publicURL = process.env.FIGMA_PUBLIC_URL
  if (!publicURL) return undefined

  try {
    return new URL(publicURL)
  } catch {
    return undefined
  }
})()

const nextConfig: NextConfig = {
  turbopack: {
    root: path.resolve(process.cwd()),
  },
  output: 'standalone',
  images: {
    loader: 'custom',
    loaderFile: './figma-image-loader.ts',
  },
  // Don't block publishing or preview deploys on errors if the emitted JS is valid
  typescript: {
    ignoreBuildErrors: true,
  },
  // `next dev` serves the Make preview at a per-sandbox cross-origin host.
  // Next.js compares the Origin hostname without its port for dev resources.
  allowedDevOrigins: makePublicPreviewURL ? [makePublicPreviewURL.hostname] : [],
  // Prerender source maps add ~100 MB per static build worker
  enablePrerenderSourceMaps: false,
  experimental: {
    // Caps static build workers (~250-380 MB each) to lower `next build` peak memory
    cpus: 2,
    // Allow only the platform-provisioned preview host for Server Actions.
    serverActions: {
      allowedOrigins: makePublicPreviewURL ? [makePublicPreviewURL.host] : [],
    },
  },
  env: {
    NEXT_PUBLIC_SITE_URL: process.env.FIGMA_PUBLIC_URL || 'http://localhost:3000',
  },
}

export default nextConfig

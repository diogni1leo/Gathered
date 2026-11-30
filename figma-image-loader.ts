'use client'

import type { ImageLoaderProps } from 'next/image'

export default function figmaImageLoader({ src, width, quality }: ImageLoaderProps) {
  const separator = src.includes('?') ? '&' : '?'
  return `${src}${separator}w=${width}&q=${quality ?? 75}`
}

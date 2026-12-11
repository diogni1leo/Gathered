import Link from 'next/link'

export function SiteHeader() {
  return (
    <header className="public-header">
      <Link href="/" className="brand" aria-label="Gathered home">
        <span className="brand-mark">G</span>
        <span>Gathered</span>
      </Link>
      <nav aria-label="Main">
        <Link href="/churches">Churches</Link>
        <Link href="/discover">Find a church</Link>
        <Link href="/pricing">Plans</Link>
        <Link href="/faq">FAQ</Link>
      </nav>
      <div className="header-actions">
        <Link className="button" href="/">
          Join free
        </Link>
      </div>
    </header>
  )
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="page-width site-footer-inner">
        <div>
          <strong>Gathered</strong>
          <p>A Christian community app for testimonies, Scripture and church groups.</p>
        </div>
        <nav aria-label="Footer">
          <Link href="/churches">Churches</Link>
          <Link href="/discover">Find a church</Link>
          <Link href="/pricing">Plans and pricing</Link>
          <Link href="/faq">FAQ</Link>
        </nav>
      </div>
    </footer>
  )
}

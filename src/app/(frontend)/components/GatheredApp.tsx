'use client'

import { createContext, useContext, useEffect, useState } from 'react'
import Image from 'next/image'
import {
  PRICES,
  availableCurrencies,
  churchMonthly,
  formatMoney,
  monthsFree,
  type CurrencyCode,
  type PriceBook,
} from '@/lib/currency'
import {
  AuthError,
  authConfigured,
  readSessionFromHash,
  resendConfirmation,
  restoreSession,
  sendPasswordReset,
  signIn,
  signOut,
  signUp,
  updatePassword,
} from '@/lib/supabase-auth'

const heroImage = '/community-table.png'

type Page = 'landing' | 'discover' | 'pricing' | 'checkout' | 'home' | 'bible' | 'church' | 'admin'
type Billing = 'monthly' | 'annual'
type Action =
  | 'testimony'
  | 'public-forum'
  | 'group-forum'
  | 'media'
  | 'group'
  | 'join'
  | 'account'
  | 'role'
  | 'notifications'
  | 'share'

type User = { name: string; email: string }

/* ---------- currency ---------- */

type CurrencyContextValue = {
  code: CurrencyCode
  setCode: (code: CurrencyCode) => void
  prices: PriceBook
  fmt: (amount: number) => string
}

const CurrencyContext = createContext<CurrencyContextValue | null>(null)

function useCurrency() {
  const value = useContext(CurrencyContext)
  if (!value) throw new Error('useCurrency must be used inside the currency provider')
  return value
}

function CurrencySelect() {
  const { code, setCode } = useCurrency()
  const options = availableCurrencies()
  if (options.length < 2) return null
  return (
    <select
      value={code}
      onChange={(event) => setCode(event.target.value as CurrencyCode)}
      aria-label="Currency"
      style={{
        border: '1px solid var(--line)',
        background: 'white',
        padding: '8px 10px',
        color: 'var(--ink)',
      }}
    >
      {options.map((option) => (
        <option key={option}>{option}</option>
      ))}
    </select>
  )
}

/* ---------- small helpers ---------- */

const longDate = (date: Date) =>
  date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })

const inOneYear = () => {
  const date = new Date()
  date.setFullYear(date.getFullYear() + 1)
  return date
}

const inMonths = (months: number) => {
  const date = new Date()
  date.setMonth(date.getMonth() + months)
  return date
}

const initialsOf = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || 'G'

const firstNameOf = (name: string) => name.split(' ')[0] || 'friend'

const testimonies = [
  {
    name: 'Mara Bennett',
    meta: '4 min read · Richmond, VA',
    title: 'A quiet answer in an ordinary week',
    excerpt:
      'I had been praying for work for six months. The answer did not arrive with fireworks—it came through a neighbor and a cup of coffee.',
    verse: '“The Lord is near to all who call on him.” · Psalm 145:18',
  },
  {
    name: 'Elias Johnson',
    meta: '6 min read · 2 days ago',
    title: 'Learning to receive help',
    excerpt:
      'Our church showed up with meals, rides, and patient friendship. Pride had told me I should manage alone; grace told me otherwise.',
    verse: '“Carry each other’s burdens.” · Galatians 6:2',
  },
]

const churchPosts = [
  {
    church: 'St. Luke Community Church',
    place: 'Richmond, Virginia',
    title: 'The practice of staying',
    topic: 'Sunday sermon · 28 min',
    body: 'Rev. Naomi Cole reflects on Ruth 1 and the faithful love formed through ordinary acts of presence.',
    public: true,
  },
  {
    church: 'New Mercy Fellowship',
    place: 'Durham, North Carolina',
    title: 'A table with room',
    topic: 'Community story · 5 min read',
    body: 'This month our neighborhood supper welcomed 46 guests, including nine people joining us for the first time.',
    public: true,
  },
]

export type DirectoryChurch = {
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

type PlaceSuggestion = {
  display_name: string
  lat: string
  lon: string
}

function distanceInKm(from: { lat: number; lon: number }, to: { lat: number; lon: number }) {
  const radius = 6371
  const latitude = ((to.lat - from.lat) * Math.PI) / 180
  const longitude = ((to.lon - from.lon) * Math.PI) / 180
  const a =
    Math.sin(latitude / 2) ** 2 +
    Math.cos((from.lat * Math.PI) / 180) *
      Math.cos((to.lat * Math.PI) / 180) *
      Math.sin(longitude / 2) ** 2
  return radius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

// Places a church on the map relative to the search point, scaled to the chosen radius.
function mapPosition(
  center: { lat: number; lon: number },
  point: { lat: number; lon: number },
  radiusKm: number,
): [number, number] {
  const kmPerDegreeLat = 110.57
  const kmPerDegreeLon = 111.32 * Math.cos((center.lat * Math.PI) / 180)
  const dx = (point.lon - center.lon) * kmPerDegreeLon
  const dy = (point.lat - center.lat) * kmPerDegreeLat
  const scale = 42 / radiusKm
  const clamp = (value: number) => Math.min(95, Math.max(5, value))
  return [clamp(50 + dx * scale), clamp(50 - dy * scale)]
}

function Brand({ onClick }: { onClick: () => void }) {
  return (
    <button className="brand" onClick={onClick} aria-label="Go to home">
      <span className="brand-mark">G</span>
      <span>Gathered</span>
    </button>
  )
}

function Button({
  children,
  variant = 'primary',
  onClick,
  type = 'button',
  disabled = false,
}: {
  children: React.ReactNode
  variant?: 'primary' | 'secondary' | 'quiet' | 'danger'
  onClick?: () => void
  type?: 'button' | 'submit'
  disabled?: boolean
}) {
  return (
    <button type={type} className={`button ${variant}`} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  )
}

function Pill({
  children,
  tone = 'neutral',
}: {
  children: React.ReactNode
  tone?: 'neutral' | 'green' | 'gold' | 'red'
}) {
  return <span className={`pill ${tone}`}>{children}</span>
}

function Meter({ value, warning = false }: { value: number; warning?: boolean }) {
  return (
    <div className="meter" aria-label={`${value}% used`}>
      <span className={warning ? 'warn' : ''} style={{ width: `${value}%` }} />
    </div>
  )
}

function MenuButton({ open }: { open: () => void }) {
  return (
    <button className="menu-trigger" onClick={open} aria-label="Open main menu">
      <span />
      <span />
      <span />
    </button>
  )
}

function UniversalMenu({
  close,
  go,
  loggedIn,
  openLogin,
  openAction,
  user,
  premium,
  logout,
}: {
  close: () => void
  go: (page: Page) => void
  loggedIn: boolean
  openLogin: () => void
  openAction: (action: Action) => void
  user: User | null
  premium: boolean
  logout: () => void
}) {
  const navigate = (page: Page, requiresAccount = false) => {
    close()
    if (requiresAccount && !loggedIn) {
      openLogin()
      return
    }
    go(page)
  }
  return (
    <div className="menu-wrap" role="dialog" aria-modal="true" aria-label="Main menu">
      <button className="menu-scrim" onClick={close} aria-label="Close menu" />
      <aside className="menu-drawer">
        <header>
          <Brand onClick={() => navigate('landing')} />
          <button className="close" onClick={close}>
            Close
          </button>
        </header>
        <p className="overline">Explore</p>
        <nav>
          <button onClick={() => navigate('landing')}>Home</button>
          <button onClick={() => navigate('discover')}>Discover</button>
          <button onClick={() => navigate('bible', true)}>Read the Bible</button>
          <button onClick={() => navigate('pricing')}>Plans and pricing</button>
        </nav>
        <p className="overline">Your community</p>
        <nav>
          <button onClick={() => navigate('home', true)}>Your home feed</button>
          <button onClick={() => navigate('church', true)}>Your church group</button>
          <button
            onClick={() => {
              close()
              openAction('public-forum')
            }}
          >
            Public forum
          </button>
          <button
            onClick={() => {
              close()
              openAction('testimony')
            }}
          >
            Share a testimony
          </button>
          <button onClick={() => navigate('admin', true)}>Church admin</button>
        </nav>
        <footer>
          {loggedIn && user ? (
            <div className="menu-account">
              <div className="menu-account-info">
                <div className="avatar">{initialsOf(user.name)}</div>
                <div>
                  <strong>{user.name || 'Your account'}</strong>
                  {user.email && <small>{user.email}</small>}
                  <span>{premium ? 'Premium membership' : 'Free account'}</span>
                </div>
              </div>
              <Button
                variant="secondary"
                onClick={() => {
                  close()
                  openAction('account')
                }}
              >
                Your membership
              </Button>
              <button
                className="underlink"
                onClick={() => {
                  close()
                  logout()
                }}
              >
                Log out
              </button>
            </div>
          ) : (
            <Button
              onClick={() => {
                close()
                openLogin()
              }}
            >
              Log in
            </Button>
          )}
        </footer>
      </aside>
    </div>
  )
}

function PublicHeader({
  page,
  go,
  openLogin,
  openSignup,
  openMenu,
}: {
  page: Page
  go: (p: Page) => void
  openLogin: () => void
  openSignup: () => void
  openMenu: () => void
}) {
  return (
    <header className="public-header">
      <MenuButton open={openMenu} />
      <Brand onClick={() => go('landing')} />
      <nav>
        <button className={page === 'discover' ? 'active' : ''} onClick={() => go('discover')}>
          Discover
        </button>
        <button onClick={() => go('bible')}>Read the Bible</button>
        <button className={page === 'pricing' ? 'active' : ''} onClick={() => go('pricing')}>
          Plans
        </button>
      </nav>
      <div className="header-actions">
        <CurrencySelect />
        <button className="text-button" onClick={openLogin}>
          Log in
        </button>
        <Button onClick={openSignup}>Create free account</Button>
      </div>
    </header>
  )
}

function Landing({ go, login }: { go: (p: Page) => void; login: () => void }) {
  return (
    <main>
      <section className="hero">
        <div className="hero-copy">
          <h1>
            Faith is best lived
            <br />
            in good company.
          </h1>
          <p className="lede">
            Share what God means to you, diligently read Scripture, and stay connected to the people
            and church you are a part of.
          </p>
          <div className="button-row">
            <Button onClick={login}>Join free</Button>
            <Button variant="secondary" onClick={() => go('discover')}>
              Explore public stories
            </Button>
          </div>
          <p className="fine">
            Free to join. Reading testimonies and public forums is always open.
          </p>
        </div>
        <div className="hero-visual">
          <Image
            src={heroImage}
            alt="Friends reading and talking around a church table"
            fill
            sizes="(max-width: 900px) 100vw, 53vw"
            priority
          />
          <div className="verse-note">
            <span>Verse for today</span>
            <blockquote>“Encourage one another and build each other up.”</blockquote>
            <cite>1 Thessalonians 5:11</cite>
          </div>
        </div>
      </section>

      <section className="editorial-strip">
        <p className="eyebrow">From the community</p>
        <div className="feature-grid">
          <article className="feature-story">
            <span className="section-no">01</span>
            <div>
              <p className="overline">Testimony · 5 min read</p>
              <h2>“I asked for a sign. What I received was a person who stayed.”</h2>
              <p>
                After two difficult years, Anna found steady hope in the Tuesday prayer circle at
                her neighborhood church.
              </p>
              <button onClick={() => go('discover')} className="underlink">
                Read Anna’s testimony
              </button>
            </div>
          </article>
          <article className="feature-list">
            <p className="overline">This week</p>
            <h3>A gentler rhythm for Scripture</h3>
            <p>
              Begin the seven-day “Psalms for anxious days” reading plan, with a short reflection
              each morning.
            </p>
            <button onClick={login} className="underlink">
              Start the free plan
            </button>
          </article>
        </div>
      </section>

      <section className="church-callout">
        <div>
          <p className="eyebrow">For churches</p>
          <h2>
            One place for Sabbath
            <br />
            and the days between.
          </h2>
        </div>
        <div>
          <p>
            Connect with your fellowship, welcome visitors through a public page, gather prayer
            requests, and give every joined member full Premium access.
          </p>
          <button onClick={() => go('pricing')} className="underlink light">
            See church plans and pricing
          </button>
        </div>
      </section>
    </main>
  )
}

function Discover({
  login,
  go,
  openAction,
  directoryChurches,
}: {
  login: () => void
  go: (p: Page) => void
  openAction: (a: Action) => void
  directoryChurches: DirectoryChurch[]
}) {
  const [tab, setTab] = useState('Popular')
  const [followed, setFollowed] = useState(false)
  const [query, setQuery] = useState('')
  const [topic, setTopic] = useState('All')
  const [discoverView, setDiscoverView] = useState<'posts' | 'churches'>('posts')
  const [place, setPlace] = useState('')
  const [resolvedPlace, setResolvedPlace] = useState('')
  const [searchCoords, setSearchCoords] = useState<{ lat: number; lon: number } | null>(null)
  const [distance, setDistance] = useState('10')
  const [denomination, setDenomination] = useState('All')
  const [groupOnly, setGroupOnly] = useState(false)
  const [saveArea, setSaveArea] = useState(false)
  const [churchSearch, setChurchSearch] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [locationMessage, setLocationMessage] = useState('')
  const visiblePosts = churchPosts.filter((post) =>
    `${post.church} ${post.title} ${post.body}`.toLowerCase().includes(query.toLowerCase()),
  )
  const churchesWithDistance = directoryChurches.map((church) => ({
    ...church,
    distance: searchCoords
      ? distanceInKm(searchCoords, { lat: church.lat, lon: church.lon })
      : church.distance,
  }))
  const churchResults = churchesWithDistance
    .filter(() => searchCoords !== null)
    .filter((church) => church.distance <= Number(distance))
    .filter((church) => denomination === 'All' || church.denomination === denomination)
    .filter((church) => !groupOnly || church.hasGroup)
    .sort((a, b) => Number(b.hasGroup) - Number(a.hasGroup) || a.distance - b.distance)

  const runPlaceSearch = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!place.trim()) {
      setChurchSearch('error')
      setLocationMessage('Enter an address, city, town or postcode to search.')
      return
    }
    setChurchSearch('loading')
    setLocationMessage('')
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=1&q=${encodeURIComponent(place.trim())}`,
      )
      if (!response.ok) throw new Error('Address search failed')
      const [result] = (await response.json()) as PlaceSuggestion[]
      if (!result) {
        setChurchSearch('error')
        setLocationMessage(
          'We couldn’t find that address. Try adding a country, region or postcode.',
        )
        return
      }
      setPlace(result.display_name)
      setResolvedPlace(result.display_name)
      setSearchCoords({ lat: Number(result.lat), lon: Number(result.lon) })
      setChurchSearch('ready')
    } catch {
      setChurchSearch('error')
      setLocationMessage(
        'The address search is temporarily unavailable. Check your connection and try again.',
      )
    }
  }
  const useLocation = () => {
    setLocationMessage('')
    setChurchSearch('loading')
    if (!navigator.geolocation) {
      setChurchSearch('error')
      setLocationMessage('Location isn’t available in this browser. You can still search by place.')
      return
    }
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const coordinates = {
          lat: position.coords.latitude,
          lon: position.coords.longitude,
        }
        setSearchCoords(coordinates)
        try {
          const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${coordinates.lat}&lon=${coordinates.lon}`,
          )
          const result = (await response.json()) as { display_name?: string }
          const address = result.display_name || 'Your current location'
          setPlace(address)
          setResolvedPlace(`Current location · ${address}`)
        } catch {
          setPlace('Your current location')
          setResolvedPlace('Your current location')
        }
        setLocationMessage('Showing churches near your current location.')
        setChurchSearch('ready')
      },
      (error) => {
        setChurchSearch('error')
        setLocationMessage(
          error.code === 1
            ? 'Location permission was blocked. Allow it in your browser settings, or search by city or postcode.'
            : error.code === 3
              ? 'Finding your location took too long. Try again, or search by city or postcode.'
              : 'We couldn’t work out your location. Search by city or postcode instead.',
        )
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    )
  }
  return (
    <main className="page-width discover">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Public square</p>
          <h1>Discover</h1>
          <p>Stories, sermons, and welcome from verified churches.</p>
        </div>
        <label className="search">
          <span>Search</span>
          <input
            placeholder="Churches, videos, topics…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      </div>
      <div className="discover-view-tabs">
        <button
          className={discoverView === 'posts' ? 'active' : ''}
          onClick={() => setDiscoverView('posts')}
        >
          Church posts
        </button>
        <button
          className={discoverView === 'churches' ? 'active' : ''}
          onClick={() => setDiscoverView('churches')}
        >
          Find a church near you
        </button>
      </div>
      {discoverView === 'churches' ? (
        <section className="church-finder">
          <div className="finder-intro">
            <div>
              <p className="eyebrow">Church directory</p>
              <h2>Find a church near you</h2>
              <p>Search nearby congregations and see which ones already gather here.</p>
            </div>
            <div className="location-action">
              <p>We use your location only to show churches near you.</p>
              <Button variant="secondary" onClick={useLocation}>
                Use my current location
              </Button>
            </div>
          </div>
          <form className="place-search" onSubmit={runPlaceSearch}>
            <label className="address-field">
              Address, city, town or postcode
              <input
                value={place}
                onChange={(event) => setPlace(event.target.value)}
                placeholder="e.g. Sandton, Johannesburg or 2196"
                autoComplete="street-address"
              />
            </label>
            <Button type="submit">Search churches</Button>
          </form>
          {resolvedPlace && churchSearch !== 'loading' && (
            <div className="resolved-place">
              <span>Searching near</span>
              <strong>{resolvedPlace}</strong>
              <button
                onClick={() => {
                  setPlace('')
                  setResolvedPlace('')
                  setSearchCoords(null)
                  setChurchSearch('idle')
                }}
              >
                Change address
              </button>
            </div>
          )}
          {locationMessage && (
            <div className={`finder-message ${churchSearch === 'error' ? 'error-message' : ''}`}>
              <strong>
                {churchSearch === 'error' ? 'Your search is still available.' : 'Location found.'}
              </strong>
              <span>{locationMessage}</span>
            </div>
          )}
          <div className="finder-filters">
            <label>
              Distance
              <select value={distance} onChange={(event) => setDistance(event.target.value)}>
                <option value="5">Within 5 km</option>
                <option value="10">Within 10 km</option>
                <option value="25">Within 25 km</option>
              </select>
            </label>
            <label>
              Denomination
              <select
                value={denomination}
                onChange={(event) => setDenomination(event.target.value)}
              >
                <option>All</option>
                <option>Anglican</option>
                <option>Baptist</option>
                <option>Catholic</option>
                <option>Methodist</option>
                <option>Non-denominational</option>
                <option>Evangelical</option>
              </select>
            </label>
            <label className="check group-filter">
              <input
                type="checkbox"
                checked={groupOnly}
                onChange={(event) => setGroupOnly(event.target.checked)}
              />
              Has a Gathered group
            </label>
          </div>
          {churchSearch === 'loading' ? (
            <div className="finder-loading" aria-live="polite">
              <span />
              <h3>Looking for churches nearby…</h3>
              <p>Checking the directory and arranging the closest results.</p>
            </div>
          ) : churchSearch === 'idle' ? (
            <div className="finder-start">
              <span className="brand-mark">G</span>
              <h3>Search anywhere in the world</h3>
              <p>
                Enter a full address, city, town or postcode above, or use your current location.
              </p>
            </div>
          ) : (
            <div className="finder-layout">
              <div className="church-results">
                <div className="result-count">
                  <strong>
                    {churchResults.length} {churchResults.length === 1 ? 'church' : 'churches'}
                  </strong>
                  <span>Gathered groups are shown first</span>
                </div>
                {churchResults.map((church, index) => (
                  <article className="church-result" key={church.id}>
                    <span className="result-number">{index + 1}</span>
                    <div>
                      <div className="result-title">
                        <h3>{church.name}</h3>
                        {church.hasGroup && <Pill tone="green">Gathered group</Pill>}
                      </div>
                      <p className="address">{church.address}</p>
                      <div className="church-facts">
                        <span>{church.distance.toFixed(1)} km away</span>
                        <span>{church.denomination}</span>
                        <span>{church.services}</span>
                      </div>
                      <div className="result-actions">
                        {church.website && (
                          <a href={`https://${church.website}`} target="_blank" rel="noreferrer">
                            {church.website}
                          </a>
                        )}
                        {church.hasGroup ? (
                          <Button variant="secondary" onClick={() => go('church')}>
                            View group
                          </Button>
                        ) : (
                          <span className="no-group">Not yet on Gathered</span>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
                {churchResults.length === 0 && (
                  <div className="empty-state">
                    <h2>
                      {directoryChurches.length === 0
                        ? 'No churches have been added to the directory yet'
                        : 'No churches found nearby, try a wider distance'}
                    </h2>
                    <p>
                      {directoryChurches.length === 0
                        ? 'Church groups appear here once they are approved.'
                        : 'You can also remove a denomination or Gathered-group filter.'}
                    </p>
                    {directoryChurches.length > 0 && (
                      <Button variant="secondary" onClick={() => setDistance('25')}>
                        Search within 25 km
                      </Button>
                    )}
                  </div>
                )}
              </div>
              <div className="finder-map" aria-label="Map showing nearby church locations">
                <div className="map-road road-one" />
                <div className="map-road road-two" />
                <span className="map-water">{resolvedPlace ? 'Search area' : 'Directory'}</span>
                <span
                  title="Your search point"
                  style={{
                    position: 'absolute',
                    left: '50%',
                    top: '50%',
                    width: 14,
                    height: 14,
                    borderRadius: '50%',
                    background: 'var(--gold)',
                    border: '3px solid white',
                    transform: 'translate(-50%, -50%)',
                    boxShadow: '0 0 0 6px #c9824233',
                    zIndex: 2,
                  }}
                />
                {searchCoords &&
                  churchResults.map((church, index) => {
                    const [left, top] = mapPosition(
                      searchCoords,
                      { lat: church.lat, lon: church.lon },
                      Number(distance),
                    )
                    return (
                      <button
                        key={church.id}
                        className={`map-pin ${church.hasGroup ? 'has-group' : ''}`}
                        style={{ left: `${left}%`, top: `${top}%` }}
                        title={`${church.name}, ${church.distance.toFixed(1)} km away`}
                        onClick={() => church.hasGroup && go('church')}
                      >
                        {index + 1}
                      </button>
                    )
                  })}
                <div className="map-key">
                  <span>
                    <i className="group-dot" /> Gathered group
                  </span>
                  <span>
                    <i /> Other church
                  </span>
                </div>
              </div>
            </div>
          )}
          <label className="save-area check">
            <input
              type="checkbox"
              checked={saveArea}
              onChange={(event) => setSaveArea(event.target.checked)}
            />
            Save this area to my profile
          </label>
          <p className="fine">
            Your location is used for this search only and is not stored unless you choose to save
            the area to your profile.
          </p>
        </section>
      ) : (
        <>
          <div className="filter-row">
            {['Following', 'Nearby', 'Popular'].map((x) => (
              <button key={x} className={tab === x ? 'selected' : ''} onClick={() => setTab(x)}>
                {x}
              </button>
            ))}
            <span className="filter-spacer" />
            <button onClick={() => setTopic(topic === 'All' ? 'Sermons' : 'All')}>
              Topic: {topic}
            </button>
            <button onClick={() => setTab('Popular')}>English</button>
            <button onClick={() => setTab('Nearby')}>Within 50 miles</button>
          </div>
          <div className="feed-layout">
            <div className="feed">
              {visiblePosts.map((post, i) => (
                <article className="post-card" key={post.title}>
                  <header>
                    <div className="avatar church-avatar">
                      {post.church.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <strong>{post.church}</strong>
                      <span>{post.place} · Verified church</span>
                    </div>
                    <Pill tone="green">Public</Pill>
                  </header>
                  {i === 0 && (
                    <div className="sermon-image">
                      <span className="play">Watch sermon</span>
                    </div>
                  )}
                  <div className="post-body">
                    <p className="overline">{post.topic}</p>
                    <h2>{post.title}</h2>
                    <p>{post.body}</p>
                  </div>
                  <footer>
                    <button onClick={() => openAction('public-forum')}>
                      Like <b>{i ? 86 : 214}</b>
                    </button>
                    <button onClick={login}>
                      Comment <b>{i ? 12 : 31}</b>
                    </button>
                    <button onClick={() => openAction('share')}>Share</button>
                    <button onClick={() => openAction('share')}>Save</button>
                    <Button variant="quiet" onClick={() => setFollowed(true)}>
                      {followed ? 'Following' : 'Follow church'}
                    </Button>
                  </footer>
                </article>
              ))}
              {visiblePosts.length === 0 && (
                <div className="empty-state">
                  <h2>No public posts match “{query}”</h2>
                  <p>Try a church name, city, or a broader topic.</p>
                  <Button variant="secondary" onClick={() => setQuery('')}>
                    Clear search
                  </Button>
                </div>
              )}
            </div>
            <aside className="discover-aside">
              <p className="overline">Church near you</p>
              <div className="avatar large">HC</div>
              <h3>Hope Community</h3>
              <p>
                Sunday services at 9:00 & 11:00
                <br />
                2.4 miles away
              </p>
              <Button variant="secondary" onClick={() => go('church')}>
                Visit this church
              </Button>
              <p className="privacy-note">
                Public pages never show member lists or members-only posts.
              </p>
            </aside>
          </div>
        </>
      )}
    </main>
  )
}

function Toggle({ billing, setBilling }: { billing: Billing; setBilling: (b: Billing) => void }) {
  return (
    <div className="toggle">
      <button className={billing === 'monthly' ? 'on' : ''} onClick={() => setBilling('monthly')}>
        Monthly
      </button>
      <button className={billing === 'annual' ? 'on' : ''} onClick={() => setBilling('annual')}>
        Annual
      </button>
    </div>
  )
}

function Pricing({
  go,
  openAction,
  billing,
  setBilling,
}: {
  go: (p: Page) => void
  openAction: (a: Action) => void
  billing: Billing
  setBilling: (b: Billing) => void
}) {
  const { fmt, prices } = useCurrency()
  const [memberInput, setMemberInput] = useState('100')
  const members = Math.max(1, Math.floor(Number(memberInput) || 1))
  const total = churchMonthly(members, prices)
  const annualTotal = total === null ? null : total * 10
  const annualSaving = total === null ? null : total * 2
  const freeMonths = monthsFree(prices)
  const changeMembers = (next: number) => setMemberInput(String(Math.max(1, Math.floor(next))))
  return (
    <main className="page-width pricing">
      <div className="offer-banner">
        <strong>Launch offer</strong>
        <span>20% off your first year with WELCOME20</span>
        <button onClick={() => go('checkout')}>Use offer</button>
      </div>
      <div className="pricing-heading">
        <p className="eyebrow">Plans for people and churches</p>
        <h1>Simple, honest pricing.</h1>
        <p>Start free. Move to Premium when the extra tools will serve you.</p>
        <Toggle billing={billing} setBilling={setBilling} />
        {billing === 'annual' && <Pill tone="gold">{freeMonths} months free</Pill>}
      </div>
      <div className="plans">
        <article className="plan-card">
          <div>
            <p className="overline">For individuals</p>
            <h2>Free</h2>
            <div className="price">{fmt(0)}</div>
            <p>Reading and community, with thoughtful limits.</p>
          </div>
          <ul>
            <li>Read every testimony and forum</li>
            <li>3 written testimonies each month</li>
            <li>2 Bible translations and 10 saved verses</li>
            <li>Starter reading plan and library previews</li>
          </ul>
          <Button variant="secondary" onClick={() => openAction('account')}>
            Create free account
          </Button>
        </article>
        <article className="plan-card featured">
          <div>
            <Pill tone="gold">Best Value</Pill>
            <p className="overline">For individuals</p>
            <h2>Premium</h2>
            <div className="price">
              {billing === 'annual' ? fmt(prices.premiumAnnual) : fmt(prices.premiumMonthly)}
              <small>{billing === 'annual' ? '/year' : '/month'}</small>
            </div>
            <p>
              {billing === 'annual'
                ? `Billed once a year · that’s ${fmt(prices.premiumAnnual / 12)}/month, ${freeMonths} months free`
                : 'Billed monthly. Cancel or pause anytime.'}
            </p>
          </div>
          <ul>
            <li>Unlimited testimonies and 2 GB uploads</li>
            <li>All Bible translations, notes and collections</li>
            <li>Full library, devotionals and reading plans</li>
            <li>Private journal and prayer reminders</li>
          </ul>
          <Button onClick={() => go('checkout')}>
            Choose {billing === 'annual' ? 'annual' : 'monthly'}
          </Button>
        </article>
      </div>
      <section className="church-pricing">
        <div className="church-price-copy">
          <p className="eyebrow">Church plan</p>
          <h2>Premium for every joined member.</h2>
          <p>
            Your church pays for members. Each pricing bracket applies only to the people inside it.
          </p>
          <table>
            <thead>
              <tr>
                <th>Joined members</th>
                <th>Rate</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>1–50</td>
                <td>{fmt(prices.tier1)} each</td>
              </tr>
              <tr>
                <td>51–200</td>
                <td>{fmt(prices.tier2)} each</td>
              </tr>
              <tr>
                <td>201–500</td>
                <td>{fmt(prices.tier3)} each</td>
              </tr>
              <tr>
                <td>501+</td>
                <td>Custom quote</td>
              </tr>
            </tbody>
          </table>
          <p className="fine">
            {fmt(prices.churchMin)} monthly minimum · Annual billing includes 2 months free.
          </p>
        </div>
        <div className="calculator">
          <Pill tone="green">30-day free trial</Pill>
          <h3>Estimate your church’s cost</h3>
          <label>
            Members
            <span className="number-stepper">
              <button
                type="button"
                onClick={() => changeMembers(members - 1)}
                disabled={members <= 1}
                aria-label="Remove one member"
              >
                −
              </button>
              <input
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                value={memberInput}
                onChange={(e) => {
                  const value = e.target.value
                  if (value === '' || /^\d+$/.test(value)) setMemberInput(value)
                }}
                onBlur={() => changeMembers(members)}
                aria-describedby="member-help"
              />
              <button
                type="button"
                onClick={() => changeMembers(members + 1)}
                aria-label="Add one member"
              >
                +
              </button>
            </span>
            <small id="member-help">Enter any whole number from 1 upward.</small>
          </label>
          {members === 51 && (
            <div className="inline-notice">
              You’ve entered the next bracket. Member 51 costs {fmt(prices.tier2)}, not{' '}
              {fmt(prices.tier1)}.
            </div>
          )}
          {members <= 500 && (
            <>
              <div className="calc-line">
                <span>
                  First {Math.min(members, 50)} at {fmt(prices.tier1)}
                </span>
                <strong>{fmt(Math.min(members, 50) * prices.tier1)}</strong>
              </div>
              {members > 50 && (
                <div className="calc-line">
                  <span>
                    Next {Math.min(members - 50, 150)} at {fmt(prices.tier2)}
                  </span>
                  <strong>{fmt(Math.min(members - 50, 150) * prices.tier2)}</strong>
                </div>
              )}
              {members > 200 && (
                <div className="calc-line">
                  <span>
                    Next {members - 200} at {fmt(prices.tier3)}
                  </span>
                  <strong>{fmt((members - 200) * prices.tier3)}</strong>
                </div>
              )}
            </>
          )}
          {members <= 50 && members * prices.tier1 < prices.churchMin && (
            <p className="warning-text">
              Your member rate is {fmt(members * prices.tier1)}; the {fmt(prices.churchMin)} monthly
              minimum applies.
            </p>
          )}
          {total === null ? (
            <div className="quote-state">
              <strong>Contact us for a quote</strong>
              <p>For groups above 500 members, we’ll prepare pricing around your church’s needs.</p>
            </div>
          ) : (
            <div className="estimate-totals">
              <div>
                <span>Monthly total</span>
                <strong>{fmt(total)}</strong>
              </div>
              <div className={billing === 'annual' ? 'chosen' : ''}>
                <span>Annual total</span>
                <strong>{fmt(annualTotal!)}</strong>
                <small>Save {fmt(annualSaving!)}</small>
              </div>
            </div>
          )}
          <Button onClick={() => openAction('group')}>
            {total === null ? 'Request a quote' : 'Start church trial'}
          </Button>
        </div>
      </section>
    </main>
  )
}

function Checkout({
  go,
  onUpgrade,
  billing,
  userName,
}: {
  go: (p: Page) => void
  onUpgrade: () => void
  billing: Billing
  userName: string
}) {
  const { fmt, prices } = useCurrency()
  const [promoOpen, setPromoOpen] = useState(false)
  const [code, setCode] = useState('')
  const [promoState, setPromoState] = useState<'none' | 'applied' | 'invalid' | 'expired' | 'used'>(
    'none',
  )
  const [complete, setComplete] = useState(false)
  const [paymentError, setPaymentError] = useState('')
  const base = billing === 'annual' ? prices.premiumAnnual : prices.premiumMonthly
  const discount = promoState === 'applied' ? base * 0.2 : 0
  const freeMonths = monthsFree(prices)
  const renewal = billing === 'annual' ? inOneYear() : inMonths(1)
  const apply = () =>
    setPromoState(
      code.toUpperCase() === 'WELCOME20'
        ? 'applied'
        : code.toUpperCase() === 'OLD20'
          ? 'expired'
          : code.toUpperCase() === 'USED20'
            ? 'used'
            : 'invalid',
    )
  if (complete)
    return (
      <main className="center-screen">
        <div className="success-mark">✓</div>
        <Pill tone="green">Payment confirmed</Pill>
        <h1>Welcome to Premium{userName ? `, ${firstNameOf(userName)}` : ''}.</h1>
        <p>
          Your saved verses, reading plan, and journal are ready. Your next renewal is{' '}
          {longDate(renewal)}.
        </p>
        <Button onClick={() => go('home')}>Go to your home feed</Button>
      </main>
    )
  return (
    <main className="checkout page-width">
      <button className="back" onClick={() => go('pricing')}>
        ← Back to plans
      </button>
      <form
        className="checkout-grid"
        onSubmit={(event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          if (!data.get('card')) {
            setPaymentError('Enter a card number to continue.')
            return
          }
          setPaymentError('')
          setComplete(true)
          onUpgrade()
        }}
      >
        <section>
          <p className="eyebrow">Secure checkout</p>
          <h1>Individual Premium</h1>
          <div className="choice-row">
            <strong>{billing === 'annual' ? 'Annual plan' : 'Monthly plan'}</strong>
            <span>
              {fmt(base)}/{billing === 'annual' ? 'year' : 'month'}
            </span>
            {billing === 'annual' && <Pill tone="gold">{freeMonths} months free</Pill>}
          </div>
          <h3>Payment details</h3>
          <label>
            Name on card
            <input defaultValue={userName} />
          </label>
          <label>
            Card number
            <input name="card" placeholder="1234 5678 9012 3456" />
            {paymentError && <span className="error">{paymentError}</span>}
          </label>
          <div className="field-row">
            <label>
              Expiry
              <input placeholder="MM / YY" />
            </label>
            <label>
              Security code
              <input placeholder="CVC" />
            </label>
          </div>
          <label className="check">
            <input type="checkbox" defaultChecked /> Email me a receipt and renewal reminders
          </label>
        </section>
        <aside className="membership-summary">
          <p className="overline">Membership summary</p>
          <div className="summary-line">
            <span>Premium {billing}</span>
            <strong>{fmt(base)}</strong>
          </div>
          {promoState === 'applied' && (
            <div className="summary-line discount">
              <span>Promo code WELCOME20</span>
              <strong>−{fmt(discount)}</strong>
            </div>
          )}
          <button type="button" className="promo-link" onClick={() => setPromoOpen(!promoOpen)}>
            Have a promo code?
          </button>
          {promoOpen && (
            <div className="promo-box">
              <div>
                <input
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value)
                    setPromoState('none')
                  }}
                  placeholder="Enter code"
                />
                <Button variant="secondary" onClick={apply}>
                  Apply
                </Button>
              </div>
              {promoState === 'applied' && (
                <p className="valid">Code applied. 20% off this membership.</p>
              )}
              {promoState === 'invalid' && (
                <p className="error">
                  We couldn’t find that code. Check the spelling and try again.
                </p>
              )}
              {promoState === 'expired' && (
                <p className="error">This code expired on January 31.</p>
              )}
              {promoState === 'used' && (
                <p className="error">This one-time code has already been used.</p>
              )}
              <p className="fine">One promo code per membership.</p>
            </div>
          )}
          <div className="summary-total">
            <span>Total today</span>
            <strong>{fmt(base - discount)}</strong>
          </div>
          <Button type="submit">Start Premium</Button>
          <p className="fine">
            Renews {billing === 'annual' ? 'annually' : 'monthly'}. Cancel or pause from Account at
            any time.
          </p>
        </aside>
      </form>
    </main>
  )
}

function AppShell({
  page,
  go,
  openAction,
  openMenu,
  children,
}: {
  page: Page
  go: (p: Page) => void
  openAction: (a: Action) => void
  openMenu: () => void
  children: React.ReactNode
}) {
  const nav = [
    ['home', 'Home'],
    ['bible', 'Bible'],
    ['discover', 'Discover'],
    ['church', 'My church'],
    ['admin', 'Church admin'],
  ] as [Page, string][]
  return (
    <div className="app-shell">
      <div className="app-main">
        <header className="app-top">
          <MenuButton open={openMenu} />
          <Brand onClick={() => go('home')} />
          <label className="global-search">
            Search Gathered
            <input placeholder="Verses, stories, churches…" />
          </label>
          <div>
            <CurrencySelect />
            <button onClick={() => openAction('notifications')}>
              Notifications <b>3</b>
            </button>
            <Button variant="secondary" onClick={() => go('pricing')}>
              Upgrade
            </Button>
          </div>
        </header>
        {children}
      </div>
      <nav className="mobile-nav">
        {nav.map(([p, label]) => (
          <button key={p} className={page === p ? 'active' : ''} onClick={() => go(p)}>
            <b>{label[0]}</b>
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}

function Home({
  go,
  openAction,
  userName,
}: {
  go: (p: Page) => void
  openAction: (a: Action) => void
  userName: string
}) {
  const [saved, setSaved] = useState(8)
  const [prayed, setPrayed] = useState(false)
  const [liked, setLiked] = useState<number[]>([])
  const now = new Date()
  const hour = now.getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const today = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  })
  return (
    <div className="workspace">
      <div className="welcome">
        <div>
          <p className="eyebrow">{today}</p>
          <h1>
            {greeting}
            {userName ? `, ${firstNameOf(userName)}` : ''}.
          </h1>
          <p>A quiet place to read, pray, and hear from your community.</p>
        </div>
        <Button onClick={() => openAction('testimony')}>Share a testimony</Button>
      </div>
      <section className="daily-verse">
        <div>
          <p className="overline">Verse for today · Romans 12:12</p>
          <blockquote>“Be joyful in hope, patient in affliction, faithful in prayer.”</blockquote>
          <div className="button-row">
            <button onClick={() => setSaved(Math.min(10, saved + 1))}>Save verse</button>
            <button onClick={() => openAction('share')}>Make a verse card</button>
            <button onClick={() => go('bible')}>Read chapter</button>
          </div>
        </div>
        <div className="save-limit">
          <span>{saved} of 10 saved verses used</span>
          <Meter value={saved * 10} warning={saved >= 8} />
          {saved === 10 ? (
            <>
              <strong>Your free save list is full.</strong>
              <p>
                You can still read and highlight Scripture. Upgrade for unlimited saves and folders.
              </p>
              <Button onClick={() => go('pricing')}>See Premium</Button>
            </>
          ) : (
            <p>{10 - saved} saves remain on your free plan.</p>
          )}
        </div>
      </section>
      <div className="home-grid">
        <section>
          <div className="section-heading">
            <div>
              <p className="eyebrow">Latest testimonies</p>
              <h2>Stories worth sitting with</h2>
            </div>
            <button onClick={() => go('discover')}>See all</button>
          </div>
          {testimonies.map((t, index) => (
            <article className="story-row" key={t.title}>
              <div className="avatar">
                {t.name
                  .split(' ')
                  .map((n) => n[0])
                  .join('')}
              </div>
              <div>
                <span>
                  {t.name} · {t.meta}
                </span>
                <h3>{t.title}</h3>
                <p>{t.excerpt}</p>
                <blockquote>{t.verse}</blockquote>
                <div>
                  <button
                    onClick={() =>
                      setLiked((current) =>
                        current.includes(index)
                          ? current.filter((item) => item !== index)
                          : [...current, index],
                      )
                    }
                  >
                    {liked.includes(index) ? 'Liked' : 'Like'}{' '}
                    {18 + (liked.includes(index) ? 1 : 0)}
                  </button>
                  <button onClick={() => openAction('public-forum')}>Comment 4</button>
                  <button onClick={() => openAction('share')}>Share</button>
                </div>
              </div>
            </article>
          ))}
        </section>
        <aside className="right-rail">
          <div className="progress-card">
            <p className="overline">Starter reading plan</p>
            <h3>Psalms for anxious days</h3>
            <p>Day 3 of 7 · Psalm 46</p>
            <Meter value={43} />
            <Button variant="secondary" onClick={() => go('bible')}>
              Continue reading
            </Button>
          </div>
          <div className="prayer-card">
            <p className="overline">Prayer wall</p>
            <h3>“Please pray for my mother’s appointment tomorrow.”</h3>
            <p>Shared by Daniel · 23 people prayed</p>
            <button onClick={() => setPrayed(true)}>
              {prayed ? 'Prayer recorded' : 'I prayed'}
            </button>
          </div>
          <div className="locked-card">
            <Pill tone="gold">Premium</Pill>
            <h3>Your private prayer list</h3>
            <p>Add reminders and keep track of answered prayers.</p>
            <button onClick={() => go('pricing')}>See what’s included</button>
          </div>
        </aside>
      </div>
    </div>
  )
}

function Bible({ go, openAction }: { go: (p: Page) => void; openAction: (a: Action) => void }) {
  const [translation, setTranslation] = useState('NIV')
  const [noteOpen, setNoteOpen] = useState(false)
  const [book, setBook] = useState('John')
  const [chapter, setChapter] = useState('15')
  const [highlighted, setHighlighted] = useState(false)
  return (
    <div className="workspace bible-page">
      <div className="bible-tools">
        <div>
          <p className="eyebrow">Bible reader</p>
          <h1>
            John <span>15</span>
          </h1>
        </div>
        <div>
          <select value={translation} onChange={(e) => setTranslation(e.target.value)}>
            <option>NIV</option>
            <option>ESV</option>
            <option disabled>NRSV — Premium</option>
            <option disabled>NLT — Premium</option>
          </select>
          <Button variant="secondary" onClick={() => go('pricing')}>
            Side-by-side <span className="lock">Premium</span>
          </Button>
        </div>
      </div>
      <div className="bible-layout">
        <aside>
          <label>
            Book
            <select value={book} onChange={(event) => setBook(event.target.value)}>
              <option>John</option>
              <option>Psalms</option>
              <option>Romans</option>
            </select>
          </label>
          <label>
            Chapter
            <select value={chapter} onChange={(event) => setChapter(event.target.value)}>
              <option>15</option>
              <option>14</option>
              <option>16</option>
            </select>
          </label>
          <hr />
          <p className="overline">In this chapter</p>
          <button className="chapter-link" onClick={() => setChapter('15')}>
            Jesus the true vine
          </button>
          <button className="chapter-link" onClick={() => setChapter('15')}>
            The world’s hatred
          </button>
          <button className="chapter-link" onClick={() => setChapter('15')}>
            Work of the Holy Spirit
          </button>
        </aside>
        <article className="scripture">
          <p className="chapter-label">
            {book} {chapter} ·{' '}
            {translation === 'NIV' ? 'New International Version' : 'English Standard Version'}
          </p>
          <h2>The Vine and the Branches</h2>
          <p>
            <sup>1</sup> “I am the true vine, and my Father is the gardener. <sup>2</sup> He cuts
            off every branch in me that bears no fruit, while every branch that does bear fruit he
            prunes so that it will be even more fruitful.
          </p>
          <p className={`selected-verse ${highlighted ? 'is-highlighted' : ''}`}>
            <sup>5</sup> “I am the vine; you are the branches. If you remain in me and I in you, you
            will bear much fruit; apart from me you can do nothing.”
            <span className="verse-actions">
              <button onClick={() => setHighlighted(!highlighted)}>
                {highlighted ? 'Remove highlight' : 'Highlight'}
              </button>
              <button onClick={() => openAction('share')}>Save</button>
              <button onClick={() => setNoteOpen(true)}>Add note</button>
              <button onClick={() => openAction('share')}>Share card</button>
            </span>
          </p>
          <p>
            <sup>9</sup> “As the Father has loved me, so have I loved you. Now remain in my love.{' '}
            <sup>10</sup> If you keep my commands, you will remain in my love.”
          </p>
        </article>
        <aside className={`note-panel ${noteOpen ? 'open' : ''}`}>
          <button className="close" onClick={() => setNoteOpen(false)}>
            Close
          </button>
          <Pill tone="gold">Premium feature</Pill>
          <h3>Keep a private note</h3>
          <p>Notes are visible only to you—even church admins cannot read them.</p>
          <textarea placeholder="What stands out to you?" />
          <Button onClick={() => go('pricing')}>Upgrade to add notes</Button>
        </aside>
      </div>
    </div>
  )
}

function ChurchPage({ login, openAction }: { login: () => void; openAction: (a: Action) => void }) {
  const [joined, setJoined] = useState(false)
  const [tab, setTab] = useState('Posts')
  return (
    <div className="church-page">
      <div className="church-cover" />
      <div className="church-profile page-width">
        <div className="church-identity">
          <div className="church-logo">SL</div>
          <div>
            <Pill tone="green">Verified church</Pill>
            <h1>St. Luke Community Church</h1>
            <p>Richmond, Virginia · Sundays at 9:00 & 11:00</p>
          </div>
        </div>
        <div className="button-row">
          <Button variant="secondary" onClick={() => setJoined(true)}>
            {joined ? 'Following' : 'Follow'}
          </Button>
          <Button onClick={() => (joined ? openAction('group-forum') : openAction('join'))}>
            {joined ? 'Open group' : 'Request to join'}
          </Button>
        </div>
      </div>
      <div className="church-tabs page-width">
        {['Posts', 'About', 'Service times', 'Videos'].map((item) => (
          <button key={item} className={tab === item ? 'active' : ''} onClick={() => setTab(item)}>
            {item}
          </button>
        ))}
      </div>
      <div className="page-width church-public-grid">
        <div>
          <h2>{tab === 'Posts' ? 'A church learning to be present.' : tab}</h2>
          <p>
            We are a multi-generational church in Richmond’s Northside, seeking to love God and
            neighbor with our whole lives. Visitors are always welcome.
          </p>
          {tab === 'Posts' &&
            churchPosts.slice(0, 1).map((post) => (
              <article className="post-card compact" key={post.title}>
                <header>
                  <div className="avatar church-avatar">SL</div>
                  <div>
                    <strong>{post.church}</strong>
                    <span>Sunday at 12:42 PM</span>
                  </div>
                  <Pill tone="green">Public</Pill>
                </header>
                <div className="post-body">
                  <p className="overline">{post.topic}</p>
                  <h2>{post.title}</h2>
                  <p>{post.body}</p>
                </div>
                <footer>
                  <button onClick={login}>Like 214</button>
                  <button onClick={login}>Log in to comment</button>
                  <button onClick={() => openAction('share')}>Share</button>
                </footer>
              </article>
            ))}
        </div>
        <aside>
          <p className="overline">Visit us</p>
          <h3>Sunday worship</h3>
          <p>
            9:00 AM · Traditional
            <br />
            11:00 AM · Contemporary
          </p>
          <hr />
          <p>
            <strong>1481 North Avenue</strong>
            <br />
            Richmond, VA 23222
          </p>
          <a href="https://example.com" target="_blank" rel="noreferrer">
            stlukerichmond.org
          </a>
          <div className="privacy-note">
            Member names and private church posts are never shown here.
          </div>
        </aside>
      </div>
    </div>
  )
}

function Admin({ openAction }: { openAction: (a: Action) => void }) {
  const { fmt, prices } = useCurrency()
  const storage = 78
  const storageTotal = 125
  const storagePercent = Math.round((storage / storageTotal) * 100)
  const members = 50
  const monthly = churchMonthly(members, prices) ?? 0
  const nextMemberRate = members < 50 ? prices.tier1 : members < 200 ? prices.tier2 : prices.tier3
  return (
    <div className="workspace admin">
      <div className="admin-heading">
        <div>
          <p className="eyebrow">St. Luke Community Church</p>
          <h1>Church admin</h1>
          <p>Only admins can view billing, invoices, and member records.</p>
        </div>
        <Button onClick={() => openAction('join')}>Invite members</Button>
      </div>
      <div className="admin-stats">
        <div>
          <span>Joined members</span>
          <strong>{members}</strong>
          <small>3 pending requests</small>
        </div>
        <div>
          <span>Current monthly estimate</span>
          <strong>{fmt(monthly)}</strong>
          <small>Next member adds {fmt(nextMemberRate)}</small>
        </div>
        <div>
          <span>Church storage</span>
          <strong>
            {storage} GB <i>of {storageTotal} GB</i>
          </strong>
          <Meter value={storagePercent} warning={storage >= 100} />
          <small>Direct uploads only</small>
        </div>
        <div>
          <span>Views this month</span>
          <strong>8,412</strong>
          <small>↑ 12% from last month</small>
        </div>
      </div>
      <div className="admin-grid">
        <section>
          <div className="section-heading">
            <div>
              <p className="overline">Members & roles</p>
              <h2>People</h2>
            </div>
            <button onClick={() => openAction('role')}>View all {members}</button>
          </div>
          <div className="people-table">
            <div className="table-head">
              <span>Member</span>
              <span>Title</span>
              <span>Permission</span>
              <span>Joined</span>
            </div>
            {[
              ['Naomi Cole', 'Pastor · Verified', 'Admin', 'Apr 2024'],
              ['Micah Reed', 'Youth Leader', 'Moderator', 'Jun 2024'],
              ['Rosa Palmer', '—', 'Member', 'Jan 2025'],
            ].map((r) => (
              <div className="table-row" key={r[0]}>
                {r.map((c, i) => (
                  <span key={c}>
                    {i === 0 ? (
                      <>
                        <b>{c}</b>
                        <small>{c.toLowerCase().replace(' ', '@')}.org</small>
                      </>
                    ) : (
                      c
                    )}
                  </span>
                ))}
                <button onClick={() => openAction('role')}>Manage</button>
              </div>
            ))}
          </div>
          <p className="privacy-note">
            Titles are public labels. Permissions control access. Church admins can never see
            private journals, notes, or prayer lists.
          </p>
        </section>
        <aside>
          <div className="admin-card">
            <p className="overline">Quick actions</p>
            <button onClick={() => openAction('media')}>
              Upload sermon <span>→</span>
            </button>
            <button onClick={() => openAction('group-forum')}>
              Create announcement <span>→</span>
            </button>
            <button onClick={() => openAction('group')}>
              Add an event <span>→</span>
            </button>
            <button onClick={() => openAction('join')}>
              Review 3 join requests <span>→</span>
            </button>
          </div>
          <div className="admin-card">
            <p className="overline">Storage</p>
            <h3>{storagePercent}% of storage used</h3>
            <p>Video 51 GB · Audio 18 GB · Images 9 GB</p>
            <button onClick={() => openAction('account')}>
              Add more storage <span>→</span>
            </button>
          </div>
        </aside>
      </div>
    </div>
  )
}

const SETUP_MESSAGE =
  'Sign-in isn’t set up on this site yet. The Supabase settings are missing.'

function LoginModal({
  close,
  complete,
  initialSignup,
  resetMode = false,
}: {
  close: () => void
  complete: (user: User) => void
  initialSignup: boolean
  resetMode?: boolean
}) {
  const [signup, setSignup] = useState(initialSignup)
  const [step, setStep] = useState<'form' | 'age' | 'verify' | 'forgot' | 'newpassword'>(
    resetMode ? 'newpassword' : 'form',
  )
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)

  const messageOf = (problem: unknown) =>
    problem instanceof Error ? problem.message : 'Something went wrong. Please try again.'

  const submit = async () => {
    setError('')
    setInfo('')
    if (!email || !password) {
      setError('Enter both your email address and password.')
      return
    }
    if (!authConfigured()) {
      setError(SETUP_MESSAGE)
      return
    }
    if (signup) {
      if (password.length < 8) {
        setError('Choose a password with at least 8 characters.')
        return
      }
      setStep('age')
      return
    }
    setBusy(true)
    try {
      const session = await signIn(email.trim(), password)
      complete({ name: session.user.name, email: session.user.email })
    } catch (problem) {
      if (problem instanceof AuthError && problem.code === 'email_not_confirmed') {
        setStep('verify')
        return
      }
      setError(messageOf(problem))
    } finally {
      setBusy(false)
    }
  }

  const createAccount = async () => {
    setError('')
    setBusy(true)
    try {
      const result = await signUp(email.trim(), password, fullName.trim())
      if (result.session) {
        complete({ name: result.session.user.name, email: result.session.user.email })
      } else {
        setStep('verify')
      }
    } catch (problem) {
      setError(messageOf(problem))
      setStep('form')
    } finally {
      setBusy(false)
    }
  }

  const resend = async () => {
    setError('')
    setInfo('')
    setBusy(true)
    try {
      await resendConfirmation(email.trim())
      setInfo('A fresh verification link was sent. Check your inbox and spam folder.')
    } catch (problem) {
      setError(messageOf(problem))
    } finally {
      setBusy(false)
    }
  }

  const sendReset = async () => {
    setError('')
    setInfo('')
    if (!email) {
      setError('Enter your email address first.')
      return
    }
    if (!authConfigured()) {
      setError(SETUP_MESSAGE)
      return
    }
    setBusy(true)
    try {
      await sendPasswordReset(email.trim())
      setInfo('If an account exists for that address, a reset link is on its way.')
    } catch (problem) {
      setError(messageOf(problem))
    } finally {
      setBusy(false)
    }
  }

  const saveNewPassword = async () => {
    setError('')
    if (password.length < 8) {
      setError('Choose a password with at least 8 characters.')
      return
    }
    setBusy(true)
    try {
      const user = await updatePassword(password)
      complete({ name: user.name, email: user.email })
    } catch (problem) {
      setError(messageOf(problem))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-wrap" role="dialog" aria-modal="true">
      <button className="modal-scrim" onClick={close} aria-label="Close" />
      <div className="modal">
        <button className="close" onClick={close}>
          Close
        </button>
        <Brand onClick={close} />
        {step === 'form' && (
          <>
            <p className="eyebrow">{signup ? 'Create your account' : 'Welcome back'}</p>
            <h2>{signup ? 'A good place to begin.' : 'Continue where you left off.'}</h2>
            <p>
              {signup
                ? 'Reading and community are free. You can choose a paid plan later.'
                : 'Log in to comment, save, follow churches, and open your private groups.'}
            </p>
            {signup && (
              <label>
                Full name
                <input
                  placeholder="Your name"
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                />
              </label>
            )}
            <label>
              Email address
              <input
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
            <label>
              Password
              <input
                type="password"
                placeholder="At least 8 characters"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            {error && <p className="error form-error">{error}</p>}
            <Button onClick={submit} disabled={busy}>
              {busy ? 'Please wait…' : signup ? 'Continue' : 'Log in'}
            </Button>
            {!signup && (
              <button
                className="underlink"
                onClick={() => {
                  setError('')
                  setInfo('')
                  setStep('forgot')
                }}
              >
                Forgot your password?
              </button>
            )}
            <hr />
            <button
              className="switch"
              onClick={() => {
                setError('')
                setSignup(!signup)
              }}
            >
              {signup ? 'Already have an account? Log in' : 'New here? Create a free account'}
            </button>
          </>
        )}
        {step === 'age' && (
          <>
            <p className="eyebrow">One quick check</p>
            <h2>Are you 16 or older?</h2>
            <p>
              Gathered is for people aged 16 and over. This helps us keep community spaces safer and
              easier to moderate.
            </p>
            <Button onClick={createAccount} disabled={busy}>
              {busy ? 'Creating your account…' : 'Yes, I’m 16 or older'}
            </Button>
            <Button variant="secondary" onClick={close}>
              No, I’m not
            </Button>
            <p className="fine">
              If you’re under 16, ask a trusted adult to help you find age-appropriate faith
              resources.
            </p>
          </>
        )}
        {step === 'verify' && (
          <>
            <div className="mail-mark">@</div>
            <p className="eyebrow">Check your inbox</p>
            <h2>Verify your email</h2>
            <p>
              We sent a link to <strong>{email}</strong>. Open it to finish setting up your
              account, then you’ll be signed in automatically. Check your spam folder if it
              doesn’t arrive within a few minutes.
            </p>
            <Button variant="secondary" onClick={resend} disabled={busy}>
              {busy ? 'Sending…' : 'Send a new link'}
            </Button>
            <button
              className="underlink"
              onClick={() => {
                setError('')
                setInfo('')
                setSignup(false)
                setStep('form')
              }}
            >
              Back to log in
            </button>
            {info && <p className="valid">{info}</p>}
            {error && <p className="error form-error">{error}</p>}
          </>
        )}
        {step === 'forgot' && (
          <>
            <p className="eyebrow">Reset your password</p>
            <h2>We’ll email you a link.</h2>
            <label>
              Email address
              <input
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
            {error && <p className="error form-error">{error}</p>}
            {info && <p className="valid">{info}</p>}
            <Button onClick={sendReset} disabled={busy}>
              {busy ? 'Sending…' : 'Send reset link'}
            </Button>
            <button
              className="underlink"
              onClick={() => {
                setError('')
                setInfo('')
                setStep('form')
              }}
            >
              Back to log in
            </button>
          </>
        )}
        {step === 'newpassword' && (
          <>
            <p className="eyebrow">Choose a new password</p>
            <h2>Almost done.</h2>
            <label>
              New password
              <input
                type="password"
                placeholder="At least 8 characters"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            {error && <p className="error form-error">{error}</p>}
            <Button onClick={saveNewPassword} disabled={busy}>
              {busy ? 'Saving…' : 'Save new password'}
            </Button>
          </>
        )}
      </div>
    </div>
  )
}

function ActionPanel({
  action,
  close,
  go,
  premium,
  setPremium,
  billing,
}: {
  action: Action
  close: () => void
  go: (page: Page) => void
  premium: boolean
  setPremium: (value: boolean) => void
  billing: Billing
}) {
  const { fmt, prices } = useCurrency()
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [conduct, setConduct] = useState(false)
  const [mediaType, setMediaType] = useState<'upload' | 'link'>('link')
  const [visibility, setVisibility] = useState<'public' | 'members'>('members')
  const [pause, setPause] = useState('1')
  const [cancelStep, setCancelStep] = useState(false)
  const renewal = billing === 'annual' ? inOneYear() : inMonths(1)
  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const required = String(data.get('content') || data.get('name') || data.get('url') || '').trim()
    if (!required) {
      setError('Please complete the required field before continuing.')
      return
    }
    if ((action === 'public-forum' || action === 'group-forum') && !conduct) {
      setError('Please accept the community conduct reminder before posting.')
      return
    }
    setError('')
    setLoading(true)
    window.setTimeout(() => {
      setLoading(false)
      setSent(true)
    }, 650)
  }

  const titles: Record<Action, string> = {
    testimony: 'Share a testimony',
    'public-forum': 'Write in the public forum',
    'group-forum': 'Post in your church group',
    media: 'Add a sermon or video',
    group: 'Create a church group',
    join: 'Join St. Luke Community Church',
    account: 'Your membership',
    role: 'Member role and public title',
    notifications: 'Notifications',
    share: 'Share from Gathered',
  }

  if (sent) {
    return (
      <div className="modal-wrap" role="dialog" aria-modal="true">
        <button className="modal-scrim" onClick={close} aria-label="Close" />
        <div className="modal action-modal">
          <div className="success-mark">✓</div>
          <p className="eyebrow">Saved</p>
          <h2>
            {action === 'join'
              ? 'Your request was sent.'
              : action === 'media'
                ? 'Your sermon is ready.'
                : 'Thank you. It’s now part of the community.'}
          </h2>
          <p>
            {action === 'join'
              ? 'An administrator at St. Luke will review it. We’ll notify you when they respond.'
              : action === 'media'
                ? `${visibility === 'public' ? 'Anyone can view it.' : 'Only joined members can view it.'} You can change visibility later.`
                : 'You can edit or remove it from your profile at any time.'}
          </p>
          <Button
            onClick={() => {
              close()
              go(action === 'media' ? 'discover' : 'home')
            }}
          >
            Done
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="modal-wrap" role="dialog" aria-modal="true">
      <button className="modal-scrim" onClick={close} aria-label="Close" />
      <div className="modal action-modal">
        <button className="close" onClick={close}>
          Close
        </button>
        <p className="eyebrow">Gathered</p>
        <h2>{titles[action]}</h2>

        {action === 'account' ? (
          <div className="account-panel">
            <div className="current-plan">
              <span>Current membership</span>
              <strong>
                {premium
                  ? `Individual Premium · ${billing === 'annual' ? 'Annual' : 'Monthly'}`
                  : 'Free account'}
              </strong>
              <p>
                {premium
                  ? `${fmt(billing === 'annual' ? prices.premiumAnnual : prices.premiumMonthly)}/${billing === 'annual' ? 'year' : 'month'} · Renews ${longDate(renewal)}`
                  : `${fmt(0)} · No payment method`}
              </p>
            </div>
            {premium ? (
              <>
                {cancelStep && (
                  <div className="conduct-box">
                    <strong>Your Premium access will end {longDate(renewal)}.</strong>
                    <p>
                      Your saved content will stay. Anything above free limits becomes view-only,
                      and we’ll email these details to you.
                    </p>
                    <label>
                      Why are you leaving? (optional)
                      <select>
                        <option>Prefer not to say</option>
                        <option>I’m not using it enough</option>
                        <option>It costs too much</option>
                        <option>I’m joining a church plan</option>
                      </select>
                    </label>
                    <div className="button-row">
                      <Button variant="danger" onClick={() => setPremium(false)}>
                        Confirm cancellation
                      </Button>
                      <Button variant="secondary" onClick={() => setCancelStep(false)}>
                        Keep my membership
                      </Button>
                    </div>
                  </div>
                )}
                <label>
                  Pause for
                  <select value={pause} onChange={(event) => setPause(event.target.value)}>
                    <option value="1">1 month</option>
                    <option value="2">2 months</option>
                    <option value="3">3 months</option>
                  </select>
                </label>
                <div className="inline-notice">
                  Your membership would resume automatically on {longDate(inMonths(Number(pause)))},
                  with a reminder beforehand.
                </div>
                <Button variant="secondary" onClick={() => setSent(true)}>
                  Pause membership
                </Button>
                {!cancelStep && (
                  <Button variant="danger" onClick={() => setCancelStep(true)}>
                    Cancel Premium
                  </Button>
                )}
              </>
            ) : (
              <>
                <p>
                  Your saved content is kept. Items above free limits are view-only until you renew.
                </p>
                <Button
                  onClick={() => {
                    close()
                    go('checkout')
                  }}
                >
                  Renew Premium
                </Button>
              </>
            )}
            <button className="underlink" onClick={() => setSent(true)}>
              Update payment method
            </button>
            <button className="underlink" onClick={() => setSent(true)}>
              Download receipts and invoices
            </button>
          </div>
        ) : action === 'role' ? (
          <form onSubmit={submit}>
            <label>
              Member
              <select name="name">
                <option>Micah Reed</option>
                <option>Naomi Cole</option>
                <option>Rosa Palmer</option>
              </select>
            </label>
            <label>
              Public church title
              <select>
                <option>Youth Leader</option>
                <option>Pastor</option>
                <option>Elder</option>
                <option>Volunteer Moderator</option>
              </select>
            </label>
            <label>
              Permission role
              <select>
                <option>Moderator</option>
                <option>Admin</option>
                <option>Member</option>
              </select>
            </label>
            <div className="title-preview">
              <div className="avatar">MR</div>
              <div>
                <strong>Micah Reed</strong>
                <span>Youth Leader · St. Luke Community Church</span>
                <p>Titles are public labels. Permissions separately control access.</p>
              </div>
            </div>
            <Button type="submit">{loading ? 'Saving…' : 'Save role and title'}</Button>
          </form>
        ) : action === 'notifications' ? (
          <form onSubmit={submit}>
            <input type="hidden" name="name" value="preferences" />
            {['Replies to my posts', 'New sermons', 'Prayer updates', 'Church announcements'].map(
              (item, index) => (
                <label className="setting-row" key={item}>
                  <span>{item}</span>
                  <input type="checkbox" defaultChecked={index !== 2} />
                </label>
              ),
            )}
            <label>
              Quiet hours
              <select>
                <option>10:00 PM–7:00 AM</option>
                <option>9:00 PM–8:00 AM</option>
                <option>Off</option>
              </select>
            </label>
            <Button type="submit">{loading ? 'Saving…' : 'Save preferences'}</Button>
          </form>
        ) : action === 'share' ? (
          <div>
            <div className="share-card">
              <blockquote>
                “Be joyful in hope, patient in affliction, faithful in prayer.”
              </blockquote>
              <span>Romans 12:12 · Gathered</span>
            </div>
            <div className="button-row">
              <Button onClick={() => setSent(true)}>Copy link</Button>
              <Button variant="secondary" onClick={() => setSent(true)}>
                Download image
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit}>
            {(action === 'public-forum' || action === 'group-forum') && (
              <div className="conduct-box">
                <strong>A reminder before you post</strong>
                <p>
                  Speak with care. No harassment, hate speech, cursing, or personal attacks. Leaders
                  follow the same standards as everyone else.
                </p>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={conduct}
                    onChange={(event) => setConduct(event.target.checked)}
                  />{' '}
                  I agree to the community conduct guidelines
                </label>
              </div>
            )}
            {action === 'media' && (
              <>
                <div className="toggle full">
                  <button
                    type="button"
                    className={mediaType === 'upload' ? 'on' : ''}
                    onClick={() => setMediaType('upload')}
                  >
                    Upload file
                  </button>
                  <button
                    type="button"
                    className={mediaType === 'link' ? 'on' : ''}
                    onClick={() => setMediaType('link')}
                  >
                    Paste video link
                  </button>
                </div>
                <div className="visibility-choice">
                  <button
                    type="button"
                    className={visibility === 'members' ? 'selected' : ''}
                    onClick={() => setVisibility('members')}
                  >
                    <strong>Members only</strong>
                    <span>Only people in this church group</span>
                  </button>
                  <button
                    type="button"
                    className={visibility === 'public' ? 'selected' : ''}
                    onClick={() => setVisibility('public')}
                  >
                    <strong>Public</strong>
                    <span>Anyone, including Discover visitors</span>
                  </button>
                </div>
                {visibility === 'public' && (
                  <div className="inline-notice">
                    Public posts can be seen by anyone. Get consent before showing congregants,
                    especially children.
                  </div>
                )}
                <label>
                  {mediaType === 'upload' ? 'Choose video or audio' : 'YouTube or Vimeo link'}
                  <input
                    name={mediaType === 'upload' ? 'content' : 'url'}
                    type={mediaType === 'upload' ? 'file' : 'url'}
                    placeholder="https://youtube.com/…"
                  />
                </label>
                <p className="fine">
                  63 GB remaining · Video maximum 5 minutes for personal uploads. Church uploads
                  accept MP4, MOV, MP3 and PDF.
                </p>
              </>
            )}
            {(action === 'testimony' || action === 'public-forum' || action === 'group-forum') && (
              <label>
                {action === 'testimony' ? 'Your story' : 'What would you like to share?'}
                <textarea
                  name="content"
                  placeholder={
                    action === 'testimony'
                      ? 'Tell the story in your own words…'
                      : 'Write with care and be specific…'
                  }
                />
              </label>
            )}
            {(action === 'group' || action === 'join') && (
              <>
                <label>
                  {action === 'group' ? 'Church name' : 'Why would you like to join?'}
                  <input
                    name="name"
                    placeholder={
                      action === 'group'
                        ? 'e.g. Grace Community Church'
                        : 'I attend the 11:00 service…'
                    }
                  />
                </label>
                {action === 'group' && (
                  <>
                    <label>
                      Location
                      <input placeholder="City and country" />
                    </label>
                    <label>
                      Website or social link
                      <input type="url" placeholder="https://…" />
                    </label>
                    <p className="fine">
                      Church registrations are reviewed before public publishing is enabled.
                    </p>
                  </>
                )}
              </>
            )}
            {error && <p className="error form-error">{error}</p>}
            <Button type="submit" disabled={loading}>
              {loading
                ? 'Saving…'
                : action === 'join'
                  ? 'Send request'
                  : action === 'group'
                    ? 'Create group'
                    : action === 'media'
                      ? 'Add sermon'
                      : 'Publish'}
            </Button>
          </form>
        )}
      </div>
    </div>
  )
}

export default function App({
  directoryChurches,
  initialCurrency,
}: {
  directoryChurches: DirectoryChurch[]
  initialCurrency: CurrencyCode
}) {
  const [page, setPage] = useState<Page>('landing')
  const [user, setUser] = useState<User | null>(null)
  const [premium, setPremium] = useState(false)
  const [billing, setBilling] = useState<Billing>('annual')
  const [showLogin, setShowLogin] = useState<'login' | 'signup' | 'reset' | null>(null)
  const [action, setAction] = useState<Action | null>(null)
  const [pendingAction, setPendingAction] = useState<Action | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [authNotice, setAuthNotice] = useState('')
  const [code, setCodeState] = useState<CurrencyCode>(initialCurrency)
  const loggedIn = user !== null
  const publicPages: Page[] = ['landing', 'pricing', 'checkout']

  // Restore a currency the visitor chose earlier.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('gathered-currency') as CurrencyCode | null
      if (saved && availableCurrencies().includes(saved)) setCodeState(saved)
    } catch {
      // storage can be blocked; the detected currency is used instead
    }
  }, [])

  // Pick up a sign-in from an email link, or restore a saved session.
  useEffect(() => {
    let cancelled = false
    const run = async () => {
      const fromLink = await readSessionFromHash()
      if (cancelled) return
      if (fromLink?.error) setAuthNotice(fromLink.error)
      if (fromLink?.session) {
        setUser({ name: fromLink.session.user.name, email: fromLink.session.user.email })
        if (fromLink.type === 'recovery') {
          setShowLogin('reset')
        } else {
          setAuthNotice('Your email is confirmed. Welcome to Gathered.')
          setPage('home')
        }
        return
      }
      const saved = await restoreSession()
      if (!cancelled && saved) {
        setUser({ name: saved.user.name, email: saved.user.email })
        setPage('home')
      }
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [])

  const setCode = (next: CurrencyCode) => {
    setCodeState(next)
    try {
      window.localStorage.setItem('gathered-currency', next)
    } catch {
      // ignore storage errors
    }
  }

  const go = (p: Page) => {
    setPage(p)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const login = () => setShowLogin('login')
  const signup = () => setShowLogin('signup')
  const openAction = (nextAction: Action) => {
    if (!loggedIn && !['share'].includes(nextAction)) {
      setPendingAction(nextAction)
      setShowLogin('login')
      return
    }
    setAction(nextAction)
  }
  const completeLogin = (nextUser: User) => {
    setUser(nextUser)
    setShowLogin(null)
    go('home')
    if (pendingAction) {
      setAction(pendingAction)
      setPendingAction(null)
    }
  }
  const logout = () => {
    void signOut()
    setUser(null)
    setPremium(false)
    go('landing')
  }
  const userName = user?.name ?? ''

  let content: React.ReactNode
  if (page === 'landing') content = <Landing go={go} login={signup} />
  else if (page === 'pricing')
    content = <Pricing go={go} openAction={openAction} billing={billing} setBilling={setBilling} />
  else if (page === 'checkout')
    content = (
      <Checkout
        go={go}
        billing={billing}
        userName={userName}
        onUpgrade={() => {
          setPremium(true)
          if (!user) setUser({ name: '', email: '' })
        }}
      />
    )
  else if (page === 'discover')
    content = (
      <Discover
        login={loggedIn ? () => {} : login}
        go={go}
        openAction={openAction}
        directoryChurches={directoryChurches}
      />
    )
  else if (page === 'home') content = <Home go={go} openAction={openAction} userName={userName} />
  else if (page === 'bible') content = <Bible go={go} openAction={openAction} />
  else if (page === 'church')
    content = <ChurchPage login={loggedIn ? () => {} : login} openAction={openAction} />
  else content = <Admin openAction={openAction} />

  const usePublicHeader = publicPages.includes(page) || (!loggedIn && page === 'discover')
  const prices = PRICES[code]
  const currencyValue: CurrencyContextValue = {
    code,
    setCode,
    prices,
    fmt: (amount: number) => formatMoney(amount, code),
  }
  return (
    <CurrencyContext.Provider value={currencyValue}>
      {authNotice && (
        <div className="notice page-width">
          <span>{authNotice}</span>
          <button onClick={() => setAuthNotice('')}>Dismiss</button>
        </div>
      )}
      {usePublicHeader && (
        <PublicHeader
          page={page}
          go={go}
          openLogin={login}
          openSignup={signup}
          openMenu={() => setMenuOpen(true)}
        />
      )}
      {usePublicHeader ? (
        content
      ) : (
        <AppShell
          page={page}
          go={go}
          openAction={openAction}
          openMenu={() => setMenuOpen(true)}
        >
          {content}
        </AppShell>
      )}
      {showLogin && (
        <LoginModal
          close={() => {
            setShowLogin(null)
            setPendingAction(null)
          }}
          complete={completeLogin}
          initialSignup={showLogin === 'signup'}
          resetMode={showLogin === 'reset'}
        />
      )}
      {menuOpen && (
        <UniversalMenu
          close={() => setMenuOpen(false)}
          go={go}
          loggedIn={loggedIn}
          openLogin={login}
          openAction={openAction}
          user={user}
          premium={premium}
          logout={logout}
        />
      )}
      {action && (
        <ActionPanel
          action={action}
          close={() => setAction(null)}
          go={go}
          premium={premium}
          setPremium={setPremium}
          billing={billing}
        />
      )}
    </CurrencyContext.Provider>
  )
}

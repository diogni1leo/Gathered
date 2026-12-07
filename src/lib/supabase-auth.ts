// Talks to Supabase Auth over its REST API using fetch, so no extra packages are needed.
// Needs these two environment variables in Vercel (then redeploy):
//   NEXT_PUBLIC_SUPABASE_URL       e.g. https://abcdxyz.supabase.co
//   NEXT_PUBLIC_SUPABASE_ANON_KEY  the project's anon / publishable key

export type AuthUser = { id: string; email: string; name: string }

export type Session = {
  accessToken: string
  refreshToken: string
  expiresAt: number // seconds since epoch
  user: AuthUser
}

export class AuthError extends Error {
  code: string
  constructor(message: string, code = '') {
    super(message)
    this.code = code
  }
}

const BASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '')
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
const STORAGE_KEY = 'gathered-session'

export const authConfigured = () => Boolean(BASE_URL && ANON_KEY)

/* ---------- helpers ---------- */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = Record<string, any>

const nowInSeconds = () => Math.floor(Date.now() / 1000)

function friendlyMessage(data: Raw | null, status: number): string {
  const code = data?.error_code ?? data?.code
  const raw = data?.msg ?? data?.message ?? data?.error_description ?? data?.error ?? ''
  switch (code) {
    case 'invalid_credentials':
      return 'That email or password doesn’t match. Please try again.'
    case 'email_not_confirmed':
      return 'Please confirm your email first. Check your inbox for the link.'
    case 'user_already_exists':
    case 'email_exists':
      return 'An account with this email already exists. Try logging in instead.'
    case 'weak_password':
      return 'That password is too easy to guess. Try a longer one with a mix of characters.'
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'Too many attempts. Please wait a few minutes and try again.'
    case 'email_address_invalid':
    case 'validation_failed':
      return 'That email address doesn’t look right.'
    case 'same_password':
      return 'Choose a password that is different from your old one.'
    case 'bad_jwt':
    case 'session_expired':
    case 'session_not_found':
      return 'Your link has expired. Please request a new one.'
  }
  if (status === 429) return 'Too many attempts. Please wait a few minutes and try again.'
  return raw ? String(raw) : 'Something went wrong. Please try again.'
}

async function request(
  path: string,
  options: { method?: 'GET' | 'POST' | 'PUT'; body?: Raw; token?: string } = {},
): Promise<Raw | null> {
  let response: Response
  try {
    response = await fetch(`${BASE_URL}/auth/v1${path}`, {
      method: options.method ?? 'POST',
      headers: {
        apikey: ANON_KEY,
        'Content-Type': 'application/json',
        Authorization: `Bearer ${options.token ?? ANON_KEY}`,
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
    })
  } catch {
    throw new AuthError('We couldn’t reach the server. Check your connection and try again.')
  }
  const text = await response.text()
  let data: Raw | null = null
  try {
    data = text ? (JSON.parse(text) as Raw) : null
  } catch {
    data = null
  }
  if (!response.ok) {
    throw new AuthError(friendlyMessage(data, response.status), data?.error_code ?? data?.code ?? '')
  }
  return data
}

function userFrom(raw: Raw): AuthUser {
  const email = String(raw.email ?? '')
  const name = String(raw.user_metadata?.full_name ?? '').trim() || email.split('@')[0] || ''
  return { id: String(raw.id ?? ''), email, name }
}

function sessionFrom(data: Raw): Session {
  return {
    accessToken: String(data.access_token),
    refreshToken: String(data.refresh_token),
    expiresAt: Number(data.expires_at) || nowInSeconds() + Number(data.expires_in || 3600),
    user: userFrom(data.user ?? {}),
  }
}

/* ---------- local storage (can be blocked, so always guarded) ---------- */

function saveSession(session: Session) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
  } catch {
    // storage unavailable: the person simply stays signed in until they close the page
  }
}

function loadSession(): Session | null {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    return stored ? (JSON.parse(stored) as Session) : null
  } catch {
    return null
  }
}

function clearSession() {
  try {
    window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore
  }
}

/* ---------- public functions ---------- */

export async function signUp(
  email: string,
  password: string,
  fullName: string,
): Promise<{ session: Session | null }> {
  const redirect = encodeURIComponent(window.location.origin)
  const data = await request(`/signup?redirect_to=${redirect}`, {
    body: { email, password, data: { full_name: fullName, age_confirmed: true } },
  })
  // Email confirmation switched off: Supabase returns a session straight away.
  if (data?.access_token) {
    const session = sessionFrom(data)
    saveSession(session)
    return { session }
  }
  // With confirmation on, an address that already exists comes back with no identities.
  if (Array.isArray(data?.identities) && data.identities.length === 0) {
    throw new AuthError(
      'An account with this email already exists. Try logging in instead.',
      'user_already_exists',
    )
  }
  return { session: null }
}

export async function signIn(email: string, password: string): Promise<Session> {
  const data = await request('/token?grant_type=password', { body: { email, password } })
  const session = sessionFrom(data ?? {})
  saveSession(session)
  return session
}

export async function resendConfirmation(email: string) {
  const redirect = encodeURIComponent(window.location.origin)
  await request(`/resend?redirect_to=${redirect}`, { body: { type: 'signup', email } })
}

export async function sendPasswordReset(email: string) {
  const redirect = encodeURIComponent(window.location.origin)
  await request(`/recover?redirect_to=${redirect}`, { body: { email } })
}

export async function updatePassword(password: string): Promise<AuthUser> {
  const session = loadSession()
  if (!session) {
    throw new AuthError('Your link has expired. Please request a new one.', 'session_expired')
  }
  const data = await request('/user', {
    method: 'PUT',
    token: session.accessToken,
    body: { password },
  })
  return userFrom(data ?? {})
}

export async function signOut() {
  const session = loadSession()
  clearSession()
  if (!session) return
  try {
    await request('/logout', { token: session.accessToken })
  } catch {
    // already signed out on our side
  }
}

// Returns the saved session, refreshing it if it has expired or is about to.
export async function restoreSession(): Promise<Session | null> {
  const session = loadSession()
  if (!session) return null
  if (session.expiresAt - 60 > nowInSeconds()) return session
  try {
    const data = await request('/token?grant_type=refresh_token', {
      body: { refresh_token: session.refreshToken },
    })
    const refreshed = sessionFrom(data ?? {})
    saveSession(refreshed)
    return refreshed
  } catch {
    clearSession()
    return null
  }
}

// When someone clicks the link in a confirmation or reset email, Supabase sends them back to
// the site with their sign-in details after a "#". This picks them up and tidies the address.
export async function readSessionFromHash(): Promise<{
  session?: Session
  type?: string
  error?: string
} | null> {
  if (typeof window === 'undefined') return null
  const hash = window.location.hash.replace(/^#/, '')
  if (!hash.includes('access_token=') && !hash.includes('error=')) return null
  const params = new URLSearchParams(hash)
  window.history.replaceState(null, '', window.location.pathname + window.location.search)

  if (params.get('error')) {
    return {
      error:
        params.get('error_code') === 'otp_expired'
          ? 'That link has expired or was already used. Log in, or ask for a new link.'
          : params.get('error_description') || 'That link didn’t work. Please try again.',
    }
  }
  const accessToken = params.get('access_token')
  const refreshToken = params.get('refresh_token')
  if (!accessToken || !refreshToken) return null
  try {
    const raw = await request('/user', { method: 'GET', token: accessToken })
    const session: Session = {
      accessToken,
      refreshToken,
      expiresAt:
        Number(params.get('expires_at')) || nowInSeconds() + Number(params.get('expires_in') || 3600),
      user: userFrom(raw ?? {}),
    }
    saveSession(session)
    return { session, type: params.get('type') ?? undefined }
  } catch (problem) {
    return { error: problem instanceof Error ? problem.message : 'That link didn’t work.' }
  }
}

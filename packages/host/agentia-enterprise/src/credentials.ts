/**
 * Per-user Google credential capture for Agentia Enterprise.
 *
 * Each user of the deployment connects their own Google account through the
 * standard OAuth2 authorization-code flow (the same pattern as the installed
 * Gmail connector). Tokens are stored per user, keyed by the stable Authentik
 * `sub`, in the instance profile state so that the user's applications and
 * jobs — which run under that same user identity — can use the credentials.
 *
 * The flow is copy-back based: the Google redirect target
 * `http://localhost:8486/callback` is not served by anything; after
 * authorising, the user's browser shows a connection error and the user
 * copies the full address-bar URL into the panel. Port 8486 avoids the
 * Gmail connector's 8485.
 */
import { randomBytes } from 'node:crypto'
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export type CredentialLevel = 'none' | 'read' | 'draft' | 'write'

/** Google scopes per access level (mirrors the Gmail connector levels). */
export const LEVEL_SCOPES: Record<Exclude<CredentialLevel, 'none'>, string[]> = {
  read: [
    'openid',
    'email',
    'profile',
    'https://www.googleapis.com/auth/gmail.readonly',
  ],
  draft: [
    'openid',
    'email',
    'profile',
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/gmail.compose',
  ],
  write: [
    'openid',
    'email',
    'profile',
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/gmail.compose',
    'https://www.googleapis.com/auth/gmail.modify',
  ],
}

export const REDIRECT_URI = 'http://localhost:8486/callback'

export interface GoogleOAuthConfig {
  clientId: string
  clientSecret: string
  redirectUri?: string | undefined
}

export interface UserCredential {
  sub: string
  email: string
  username: string
  level: Exclude<CredentialLevel, 'none'>
  accessToken: string
  refreshToken: string
  tokenType: string
  /** Epoch milliseconds; null when Google did not report an expiry. */
  expiresAt: number | null
  scopes: string[]
  connectedAt: string
}

export interface CredentialsState {
  oauth: GoogleOAuthConfig | null
  users: Record<string, UserCredential>
}

/**
 * Resolve the per-user instance profile directory. The plugin host receives
 * it from the loader when available; otherwise the standard DSH_HOME layout.
 */
export function resolveProfileDir(ctxGet?: (key: string) => unknown): string {
  const fromCtx = ctxGet?.('pluginPackages') as { resolution?: { profileDir?: string } } | undefined
  if (fromCtx?.resolution?.profileDir) {
    return fromCtx.resolution.profileDir
  }
  const home = process.env.DSH_HOME ?? process.env.HOME ?? '.'
  const profile = process.env.DSH_PROFILE ?? 'web'
  return join(home, 'profiles', profile)
}

function statePath(profileDir: string): string {
  return join(profileDir, 'agentia-enterprise', 'state.json')
}

export function loadCredentials(profileDir: string): CredentialsState {
  try {
    const raw = JSON.parse(readFileSync(statePath(profileDir), 'utf8')) as Partial<CredentialsState>
    return { oauth: raw.oauth ?? null, users: raw.users ?? {} }
  } catch {
    return { oauth: null, users: {} }
  }
}

export function saveCredentials(profileDir: string, state: CredentialsState): void {
  const dir = join(profileDir, 'agentia-enterprise')
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  writeFileSync(statePath(profileDir), JSON.stringify(state, null, 2) + '\n')
  try { chmodSync(statePath(profileDir), 0o600) } catch { /* best effort */ }
}

/** Build the Google authorization URL for the connect/re-authorization flow. */
export function buildAuthUrl(config: GoogleOAuthConfig, level: Exclude<CredentialLevel, 'none'>, state: string): string {
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri ?? REDIRECT_URI,
    response_type: 'code',
    scope: LEVEL_SCOPES[level].join(' '),
    access_type: 'offline',
    prompt: 'consent',
    state,
  })
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
}

/** Parse the callback URL the user copies back; returns the authorization code (or null). */
export function extractCode(callbackUrl: string): string | null {
  try {
    const url = new URL(callbackUrl.trim())
    const code = url.searchParams.get('code')
    if (code) return code
    // Accept the raw query string too (?code=...&state=...).
    const fallback = new URLSearchParams(callbackUrl.trim().replace(/^#/, ''))
    return fallback.get('code')
  } catch {
    return null
  }
}

/** Mint a short unguessable `state` value for the authorization request. */
export function newAuthState(): string {
  return randomBytes(16).toString('hex')
}

export interface TokenResponse {
  access_token: string
  refresh_token?: string
  token_type: string
  expires_in?: number
  scope?: string
}

/** Exchange an authorization code for tokens (POSTs to Google). */
export async function exchangeCode(
  config: GoogleOAuthConfig,
  code: string,
  fetchImpl: typeof fetch = fetch,
): Promise<TokenResponse> {
  const body = new URLSearchParams({
    code,
    client_id: config.clientId,
    client_secret: config.clientSecret,
    redirect_uri: config.redirectUri ?? REDIRECT_URI,
    grant_type: 'authorization_code',
  })
  const res = await fetchImpl('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`google-token ${res.status}${text ? `: ${text.slice(0, 200)}` : ''}`)
  }
  return (await res.json()) as TokenResponse
}

/** Refresh an expired access token. */
export async function refreshTokens(
  config: GoogleOAuthConfig,
  refreshToken: string,
  fetchImpl: typeof fetch = fetch,
): Promise<TokenResponse> {
  const body = new URLSearchParams({
    refresh_token: refreshToken,
    client_id: config.clientId,
    client_secret: config.clientSecret,
    grant_type: 'refresh_token',
  })
  const res = await fetchImpl('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`google-refresh ${res.status}${text ? `: ${text.slice(0, 200)}` : ''}`)
  }
  return (await res.json()) as TokenResponse
}

/** Fetch the connected account's email + name. */
export async function fetchUserInfo(
  accessToken: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ email: string; username: string }> {
  const res = await fetchImpl('https://www.googleapis.com/oauth2/v2/userinfo', {
    headers: { authorization: `Bearer ${accessToken}` },
  })
  if (!res.ok) {
    throw new Error(`google-userinfo ${res.status}`)
  }
  const info = (await res.json()) as { email?: string; name?: string }
  return { email: info.email ?? 'unknown', username: info.name ?? (info.email ?? 'unknown') }
}

/** True when the stored access token is still usable (refreshed when stale by callers). */
export function tokenUsable(credential: UserCredential, now: number = Date.now()): boolean {
  if (credential.expiresAt === null) return true
  return credential.expiresAt - 60_000 > now
}

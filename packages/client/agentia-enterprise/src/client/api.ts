/**
 * Browser-side client of the Agentia Enterprise API. The SSO gateway proxies
 * every path to the DSH web server, so same-origin fetches reach the routes
 * registered by @agentia/dsh-agentia-enterprise-host.
 *
 * The acting user identity rides the `x-agentia-actor` header, read from
 * `window.__DSH_SSO__` (injected by the SSO gateway on every page load).
 * The host keys per-user credential state by that `sub`, so every user of the
 * deployment stores their own Google account.
 */

/** One machine identity as reported by the host. */
export interface EnterpriseMachine {
  /** Stable machine serial (SRV-XXXXX-XXXXX-XXXXX). */
  serial: string
  /** Hostname the deployment runs on. */
  hostname: string
  /** License server base URL. */
  server: string
}

/** Effective licence status as computed by the host. */
export type EnterpriseLicenseStatus = 'unactivated' | 'valid' | 'grace' | 'expired'

/** The licence block of the status payload. */
export interface EnterpriseLicense {
  status: EnterpriseLicenseStatus
  reason: string
  key: string | null
  plan: 'monthly' | 'yearly' | null
  seats: number | null
  seatsUsed: number | null
  activatedAt: string | null
  expiresAt: string | null
  lastVerifiedAt: string | null
  server: string
}

/** The acting user as the host sees it. */
export interface EnterpriseActor {
  sub: string
  email: string | null
  username: string | null
}

/** The acting user's Google credential (masked, no tokens). */
export interface EnterpriseCredential {
  connected: boolean
  email: string
  username: string
  level: 'read' | 'draft' | 'write'
  scopes: string[]
  connectedAt: string
  tokenUsable: boolean
}

/** The combined status payload the panel renders. */
export interface EnterpriseStatus {
  machine: EnterpriseMachine
  license: EnterpriseLicense
  actor: EnterpriseActor | null
  credentials: EnterpriseCredential | null
  oauthConfigured: boolean
}

/** The credential levels the panel offers. */
export type EnterpriseCredentialLevel = 'read' | 'draft' | 'write'

/** Read one JSON document from the enterprise API (actor header attached). */
async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(path, { headers: actorHeaders() })
  if (!response.ok) throw new Error(`enterprise ${path}: HTTP ${response.status}`)
  return (await response.json()) as T
}

/** Write one JSON document to the enterprise API (actor header attached). */
async function writeJson<T>(path: string, method: string, body: unknown): Promise<T> {
  const response = await fetch(path, {
    method,
    headers: { 'content-type': 'application/json', ...actorHeaders() },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    let detail = ''
    try {
      const parsed = (await response.json()) as { detail?: string; error?: string }
      detail = parsed.detail ?? parsed.error ?? ''
    } catch { /* non-JSON error body */ }
    throw new Error(`enterprise ${path}: HTTP ${response.status}${detail ? ` — ${detail}` : ''}`)
  }
  return (await response.json()) as T
}

/**
 * Build the acting-user headers from `window.__DSH_SSO__`.
 * @returns the headers to attach to every request (empty when no SSO identity).
 */
function actorHeaders(): Record<string, string> {
  const sso = (globalThis as { __DSH_SSO__?: { sub?: string; email?: string; username?: string } }).__DSH_SSO__
  if (sso === undefined || sso.sub === undefined) return {}
  return { 'x-agentia-actor': JSON.stringify({ sub: sso.sub, email: sso.email, username: sso.username }) }
}

/** The enterprise API surface the panel drives. */
export const enterpriseApi = {
  /** @returns the combined machine / licence / credential status. */
  status: () => getJson<EnterpriseStatus>('/api/agentia-enterprise/status'),

  /**
   * Activate a licence key on this machine's serial.
   * @param key - the AGNT-XXXX-XXXX-XXXX-XXXX key.
   */
  activate: (key: string) =>
    writeJson<{ ok: boolean; license: EnterpriseLicense }>('/api/agentia-enterprise/license/activate', 'POST', { key }),

  /** Re-verify the licence online (refreshes the cached terms + grace window). */
  verify: () =>
    writeJson<{ ok: boolean; license: EnterpriseLicense }>('/api/agentia-enterprise/license/verify', 'POST', {}),

  /**
   * Get a payment link extending the licence.
   * @param plan - monthly or yearly.
   */
  extend: (plan: 'monthly' | 'yearly') =>
    writeJson<{ ok: boolean; paymentUrl: string; plan: 'monthly' | 'yearly' }>('/api/agentia-enterprise/license/extend', 'POST', { plan }),

  /**
   * Point the deployment at a license server.
   * @param url - the license server base URL.
   */
  setServer: (url: string) =>
    writeJson<{ ok: boolean; server: string }>('/api/agentia-enterprise/license/server', 'POST', { url }),

  /**
   * Store the deployment's Google OAuth application.
   * @param clientId - the OAuth client id.
   * @param clientSecret - the OAuth client secret.
   */
  configureOAuth: (clientId: string, clientSecret: string) =>
    writeJson<{ ok: boolean }>('/api/agentia-enterprise/credentials/configure', 'POST', { clientId, clientSecret }),

  /**
   * Start the per-user Google authorization flow.
   * @param level - the requested access level (default read).
   * @returns the URL the user opens in their browser.
   */
  connect: (level?: EnterpriseCredentialLevel) =>
    writeJson<{ ok: boolean; authUrl: string; authState: string; level: EnterpriseCredentialLevel }>('/api/agentia-enterprise/credentials/connect', 'POST', { level }),

  /**
   * Finish the flow with the copy-back callback URL.
   * @param callbackUrl - the full address-bar URL from the browser.
   * @param level - the level that was authorised.
   */
  finish: (callbackUrl: string, level?: EnterpriseCredentialLevel) =>
    writeJson<{ ok: boolean; credentials: EnterpriseCredential }>('/api/agentia-enterprise/credentials/finish', 'POST', { callbackUrl, level }),

  /**
   * Change the acting user's access level.
   * @param level - none disconnects; read/draft/write re-authorises.
   */
  setLevel: (level: 'none' | EnterpriseCredentialLevel) =>
    writeJson<{ ok: boolean; disconnected?: boolean; reauthorize?: boolean; level?: EnterpriseCredentialLevel; authUrl?: string; authState?: string }>('/api/agentia-enterprise/credentials/level', 'POST', { level }),

  /** Disconnect the acting user's stored Google credentials. */
  disconnect: () =>
    writeJson<{ ok: boolean; disconnected: boolean }>('/api/agentia-enterprise/credentials/disconnect', 'POST', {}),
}

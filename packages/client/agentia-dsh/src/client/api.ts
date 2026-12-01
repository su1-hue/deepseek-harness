/**
 * Browser-side client of the agentiaDSH share API. The SSO gateway proxies
 * every path to the DSH web server, so same-origin fetches reach the host
 * routes registered by @agentia/dsh-agentia-host.
 */

/** One queued share request as stored by the host policy engine. */
export interface AgentiaPendingRequest {
  /** Stable request identifier (dedupe key of the queue). */
  requestId: string
  /** Originating application name. */
  source?: string
  /** Shared target descriptor. */
  target?: {
    type: string
    id?: string
    title?: string
  }
  /** Recipient the request wants to share with. */
  recipient?: {
    sub?: string
    name?: string
    email?: string
  }
  /** Requested permission rank. */
  permission?: 'view' | 'edit'
  /** ISO timestamp of the request. */
  requestedAt?: string
  /** Human-readable summary of what would be shared. */
  payloadSummary?: string
}

/** One audit line of the JSONL share log. */
export interface AgentiaEvent {
  /** ISO timestamp stamped by the host. */
  ts: string
  /** Event kind: share-requested, share-decided, share-granted, policy-updated, app-level-changed, app-added, app-connect-started. */
  event: string
  [field: string]: unknown
}

/** Per-app access level (v2): 0 OFF · 1 READ · 2 DRAFT · 3 WRITE/SEND. */
export type AgentiaAppLevel = 0 | 1 | 2 | 3

/** Connection state of one app row. */
export type AgentiaAppStatus = 'connected' | 'connecting' | 'off'

/** One app row of the access panel (the concept's 4-position model). */
export interface AgentiaApp {
  /** Stable app id (catalog id or custom OAuth id). */
  id: string
  /** Display name override (custom apps). */
  name?: string
  /** Connection state driving whether the level toggle is live. */
  status: AgentiaAppStatus
  /** `'harness'` = built-in Workspace connector, `'oauth'` = external OAuth. */
  source: 'harness' | 'oauth'
  /** The current 4-position level. */
  level: AgentiaAppLevel
}

/** The policy evaluated by both the TS engine and the Python gateway mirror. */
export interface AgentiaPolicy {
  /** Hold every request until a decision. */
  requireConsent: boolean
  /** Record a share-requested line for every request. */
  logAll: boolean
  /** Highest permission the policy may grant. */
  maxPermission: 'view' | 'edit'
  /** Recipient allow-list; null means everyone. */
  allowedRecipients: string[] | null
  /** Recipient deny-list. */
  deniedRecipients: string[]
  /** Case-insensitive PII patterns (regex or literal). */
  piiPatterns: string[]
  /** Per-app access state (v2), keyed by app id. */
  apps: Record<string, AgentiaApp>
}

/** Read one JSON document from the agentia API. */
async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(path)
  if (!response.ok) throw new Error(`agentia ${path}: HTTP ${response.status}`)
  return (await response.json()) as T
}

/** Write one JSON document to the agentia API. */
async function writeJson<T>(path: string, method: string, body: unknown): Promise<T> {
  const response = await fetch(path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) throw new Error(`agentia ${path}: HTTP ${response.status}`)
  return (await response.json()) as T
}

/** Read-only + decision surface of the agentia share API. */
export const agentiaApi = {
  /** @returns the pending consent queue. */
  pending: () => getJson<{ requests: AgentiaPendingRequest[] }>('/api/agentia/pending'),
  /** @returns the most recent audit lines (host caps the window). */
  log: () => getJson<{ events: AgentiaEvent[] }>('/api/agentia/log'),
  /** @returns the active policy. */
  policy: () => getJson<{ policy: AgentiaPolicy }>('/api/agentia/policy'),
  /**
   * Record one decision on a queued request.
   * @param requestId - queued request id.
   * @param decision - allow or deny.
   */
  decide: (requestId: string, decision: 'allow' | 'deny') =>
    writeJson<{ ok: boolean }>('/api/agentia/decide', 'POST', { requestId, decision }),
  /**
   * Persist a new policy.
   * @param policy - full replacement policy.
   */
  savePolicy: (policy: AgentiaPolicy) =>
    writeJson<{ ok: boolean }>('/api/agentia/policy', 'PUT', policy),

  /** @returns the per-app access state (v2 levels). */
  apps: () => getJson<{ apps: Record<string, AgentiaApp> }>('/api/agentia/apps'),
  /**
   * Set one connected app's access level.
   * @param id - app id.
   * @param level - the new level (0..3).
   */
  setAppLevel: (id: string, level: AgentiaAppLevel) =>
    writeJson<{ ok: boolean; apps: Record<string, AgentiaApp> }>('/api/agentia/apps', 'POST', { id, level }),
  /**
   * Add one custom OAuth app to the catalog.
   * @param id - stable app id (a-z, 0-9, dash).
   * @param name - display name.
   */
  addApp: (id: string, name: string) =>
    writeJson<{ ok: boolean; apps: Record<string, AgentiaApp> }>('/api/agentia/apps/add', 'POST', { id, name }),
  /**
   * Start the OAuth connection of one off app.
   * @param id - app id.
   */
  connectApp: (id: string) =>
    writeJson<{ ok: boolean; apps: Record<string, AgentiaApp> }>('/api/agentia/apps/connect', 'POST', { id }),
}

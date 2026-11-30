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
  /** Event kind: share-requested, share-decided, share-granted, policy-updated. */
  event: string
  [field: string]: unknown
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
}

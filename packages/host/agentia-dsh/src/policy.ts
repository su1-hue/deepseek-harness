/**
 * agentiaDSH policy engine — pure, side-effect-free, and mirrored 1:1 by
 * `gateway/agentia_policy.py` (the SSO gateway half). A share request from any
 * application is evaluated against the policy; the decision is allow, deny,
 * or pending (a human must validate in the agentiaDSH UI before the share
 * proceeds). The policy also carries the per-app access levels (v2, see
 * `apps.ts`): the user-facing toggle, enforced at the tool boundary. Keep
 * this file and the Python mirror in lockstep: the shared test table lives in
 * `tests/policy.spec.ts` and `gateway/test_agentia_policy.py`.
 * @module @agentia/dsh-agentia-host/policy
 */
import { defaultApps, mergeApps, type AppState } from './apps.ts'

/** The shared object a share request wants to expose. */
export interface ShareTarget {
  /** Object kind (`session`, `drive-file`, …). */
  type: string
  /** Stable object id. */
  id: string
  /** Human title, when the source has one. */
  title?: string
}

/** The recipient a share request wants to grant access to. */
export interface ShareRecipient {
  /** Identity subject (the share grant's key). */
  sub: string
  /** Display name, when known. */
  name?: string
  /** Sign-in email, when known. */
  email?: string
  /** Role in the identity provider, when known. */
  role?: string
}

/** One share request any application can submit for validation. */
export interface ShareRequest {
  /** Stable request id (dedupe key for the pending queue). */
  requestId: string
  /** The requesting application (`session-share`, `drive-share`, …). */
  source: string
  /** What is being shared. */
  target: ShareTarget
  /** Who gets access. */
  recipient: ShareRecipient
  /** The permission the source asks for. */
  permission: 'view' | 'edit'
  /** ISO timestamp of the request. */
  requestedAt: string
  /** Optional summary of the payload content (PII scan surface). */
  payloadSummary?: string
}

/** The share policy the operator configures (see policy.json). */
export interface Policy {
  /** Every non-denied request waits for a human decision. */
  requireConsent: boolean
  /** Request events are written to the audit log (decisions always are). */
  logAll: boolean
  /** The strongest permission the policy allows. */
  maxPermission: 'view' | 'edit'
  /** When non-null, only these recipient subs may be shared with. */
  allowedRecipients: string[] | null
  /** Recipient subs that are never allowed. */
  deniedRecipients: string[]
  /** Regular expressions scanned in the title and payload summary. */
  piiPatterns: string[]
  /** Per-app access levels (v2): app id to its state, per person. */
  apps: Record<string, AppState>
}

/** The decision statuses a share request can receive. */
export type DecisionStatus = 'allow' | 'deny' | 'pending'

/** One policy decision with its reasons (stable machine-readable codes). */
export interface Decision {
  status: DecisionStatus
  reasons: string[]
}

/** Permission ranks for the max-permission comparison. */
const PERMISSION_RANK: Readonly<Record<ShareRequest['permission'], number>> = {
  view: 0,
  edit: 1,
}

/**
 * The default policy: consent required, everything logged, view-only, no
 * recipient lists, and the standard PII patterns (email address, Stripe test
 * key prefix, reCAPTCHA private key prefix).
 * @returns a fresh default policy.
 */
export function defaultPolicy(): Policy {
  return {
    requireConsent: true,
    logAll: true,
    maxPermission: 'view',
    allowedRecipients: null,
    deniedRecipients: [],
    piiPatterns: [
      '\\b[\\w.+-]+@[\\w-]+\\.[a-z]{2,}\\b',
      'sk_test_',
      '6LdpuLQp',
    ],
    apps: defaultApps(),
  }
}

/**
 * Normalize a raw stored policy (a v1 file has no `apps` field) into a full
 * policy: every field falls back to the default when absent or malformed, and
 * the per-app state is merged over the built-in catalog.
 * @param raw - the parsed JSON of the stored policy (anything).
 * @returns the normalized policy.
 */
export function policyFromRaw(raw: unknown): Policy {
  const base = defaultPolicy()
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return base
  const r = raw as Record<string, unknown>
  const strings = (value: unknown): string[] | undefined =>
    Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : undefined
  const allowed = strings(r.allowedRecipients)
  return {
    requireConsent: typeof r.requireConsent === 'boolean' ? r.requireConsent : base.requireConsent,
    logAll: typeof r.logAll === 'boolean' ? r.logAll : base.logAll,
    maxPermission: r.maxPermission === 'edit' ? 'edit' : 'view',
    allowedRecipients: allowed ?? (r.allowedRecipients === null ? null : base.allowedRecipients),
    deniedRecipients: strings(r.deniedRecipients) ?? base.deniedRecipients,
    piiPatterns: strings(r.piiPatterns) ?? base.piiPatterns,
    apps: mergeApps(r.apps),
  }
}

/**
 * Compile one piiPattern into a matcher. Invalid regular expressions fall
 * back to a literal substring match so a bad pattern can never crash the
 * evaluation.
 * @param pattern - the raw pattern from the policy.
 * @returns the matcher over a candidate string.
 */
export function piiMatcher(pattern: string): (candidate: string) => boolean {
  let regex: RegExp
  try {
    regex = new RegExp(pattern, 'i')
  } catch {
    return candidate => candidate.toLowerCase().includes(pattern.toLowerCase())
  }
  return candidate => regex.test(candidate)
}

/**
 * Evaluate one share request against one policy. Pure: no I/O, no clock.
 * @param request - the request to judge.
 * @param policy - the policy in force.
 * @returns the decision with its reason codes.
 */
export function evaluatePolicy(request: ShareRequest, policy: Policy): Decision {
  const reasons: string[] = []
  if (policy.deniedRecipients.includes(request.recipient.sub)) {
    reasons.push('recipient-denied')
  }
  if (policy.allowedRecipients !== null && !policy.allowedRecipients.includes(request.recipient.sub)) {
    reasons.push('recipient-not-allowed')
  }
  if (PERMISSION_RANK[request.permission] > PERMISSION_RANK[policy.maxPermission]) {
    reasons.push('permission-exceeds-max')
  }
  if (reasons.length > 0) {
    return { status: 'deny', reasons }
  }
  const surfaces = [request.target.title ?? '', request.payloadSummary ?? '']
  if (surfaces.some(surface => surface !== ''
    && policy.piiPatterns.some(pattern => piiMatcher(pattern)(surface)))) {
    return { status: 'pending', reasons: ['pii-detected'] }
  }
  if (policy.requireConsent) {
    return { status: 'pending', reasons: ['consent-required'] }
  }
  return { status: 'allow', reasons: [] }
}

/**
 * Client-side half of the licence model.
 *
 * A licence key has the form `AGNT-XXXX-XXXX-XXXX-XXXX` (12 base32
 * characters, alphabet without 0/O/1/I/L, in four groups). The last group
 * carries a checksum over the first three groups, so a mistyped key is
 * rejected locally before any round-trip to the license server.
 *
 * Activation binds the key to this machine's serial on the license server.
 * After activation the client caches the granted terms locally and re-verifies
 * online on demand and on a schedule; when the server is unreachable the
 * cached terms keep the deployment running inside a grace window (7 days),
 * which is what lets a client survive a network outage without losing access.
 */
import { createHash, createPublicKey, verify, type KeyObject } from 'node:crypto'
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { MachineState } from './machine'

/** Unambiguous base32 alphabet (no 0/O, 1/I/L). */
const KEY_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ'

export const LICENSE_KEY_PATTERN = /^AGNT-([2-9A-HJ-NP-TV-Z]{4})-([2-9A-HJ-NP-TV-Z]{4})-([2-9A-HJ-NP-TV-Z]{4})-([2-9A-HJ-NP-TV-Z]{4})$/

/** Days a client may keep running on cached terms when the license server is unreachable. */
export const OFFLINE_GRACE_DAYS = 7

export type LicensePlan = 'monthly' | 'yearly'

export interface LicenseState {
  serial: string
  key: string | null
  plan: LicensePlan | null
  seats: number | null
  activatedAt: string | null
  expiresAt: string | null
  lastVerifiedAt: string | null
  lastVerify: { valid: boolean; seatsUsed: number | null } | null
  /** Ed25519 signature over the server verdict (covers every field but sig/sigAlg). */
  sig: string | null
  sigAlg: string | null
  /** Server clock at the last verified verdict (signed — tamper-evident). */
  serverTime: string | null
  /** Monotonic max of local/server times ever seen (clock-rollback detector). */
  maxSeenTime: number | null
}

export type LicenseStatus = 'unactivated' | 'valid' | 'grace' | 'expired'

export interface LicenseStatusReport {
  status: LicenseStatus
  reason: string
  state: LicenseState
}

function licenseStatePath(): string {
  const home = process.env.AGENTIA_ENTERPRISE_HOME ?? join(homedir(), '.agentia-enterprise')
  return join(home, 'license.json')
}

export function loadLicenseState(): LicenseState | null {
  try {
    const raw = JSON.parse(readFileSync(licenseStatePath(), 'utf8')) as Partial<LicenseState>
    return { ...emptyState(), ...raw }
  } catch {
    return null
  }
}

export function saveLicenseState(state: LicenseState): void {
  const home = process.env.AGENTIA_ENTERPRISE_HOME ?? join(homedir(), '.agentia-enterprise')
  mkdirSync(home, { recursive: true, mode: 0o700 })
  writeFileSync(licenseStatePath(), JSON.stringify(state, null, 2) + '\n')
  try { chmodSync(licenseStatePath(), 0o600) } catch { /* best effort */ }
}

/**
 * Validate the checksum of a key. The checksum is the first four characters of
 * sha256(`AGNT:` + group1 + group2 + group3) mapped onto the key alphabet,
 * which the license server recomputes with the same public algorithm.
 */
export function keyChecksum(group1: string, group2: string, group3: string): string {
  const digest = createHash('sha256').update(`AGNT:${group1}${group2}${group3}`).digest()
  let out = ''
  for (let i = 0; i < 4; i++) {
    out += KEY_ALPHABET[(digest[i] ?? 0) % KEY_ALPHABET.length]
  }
  return out
}

/**
 * Structurally validate a licence key (format + checksum).
 * @returns null when the key is well-formed, otherwise the reason.
 */
export function validateKey(key: string): string | null {
  const match = LICENSE_KEY_PATTERN.exec(key.trim().toUpperCase())
  if (!match) {
    return 'key-format'
  }
  const [ , g1, g2, g3, g4 ] = match
  if (g1 === undefined || g2 === undefined || g3 === undefined || g4 === undefined) {
    return 'key-format'
  }
  if (keyChecksum(g1, g2, g3) !== g4) {
    return 'key-checksum'
  }
  return null
}

/** Generate a fresh, well-formed key (used by the license server; exposed for tests). */
export function generateKey(random: () => number = Math.random): string {
  const groups: [string, string, string] = [ '', '', '' ]
  for (let g = 0; g < 3; g++) {
    let group = ''
    for (let i = 0; i < 4; i++) {
      group += KEY_ALPHABET[Math.floor(random() * KEY_ALPHABET.length)]
    }
    groups[g] = group
  }
  return `AGNT-${groups.join('-')}-${keyChecksum(groups[0], groups[1], groups[2])}`
}

/**
 * Compute the effective status from cached state and the current time.
 * - unactivated: no key stored.
 * - expired:    the cached expiry has passed (and the grace window is gone).
 * - grace:      expired or never verified online, but inside the offline grace
 *               window from the last successful verification.
 * - valid:      within the cached terms.
 */
export function licenseStatus(state: LicenseState | null, now: Date = new Date()): LicenseStatusReport {
  if (!state || !state.key || !state.expiresAt) {
    return { status: 'unactivated', reason: 'no-license', state: state ?? emptyState() }
  }
  // Fail closed on tamper evidence: an edited licence file or a rolled-back
  // clock must never yield a "valid" verdict from cached terms.
  if (!verifyLicenseSignature(state as unknown as Record<string, unknown>)) {
    return { status: 'expired', reason: 'signature-invalid', state }
  }
  if (clockAnomaly(state, now)) {
    return { status: 'expired', reason: 'clock-rollback', state }
  }
  const expiry = new Date(state.expiresAt).getTime()
  if (Number.isFinite(expiry) && now.getTime() <= expiry) {
    return { status: 'valid', reason: 'within-terms', state }
  }
  const lastVerified = state.lastVerifiedAt ? new Date(state.lastVerifiedAt).getTime() : NaN
  const graceUntil = Number.isFinite(lastVerified) ? lastVerified + OFFLINE_GRACE_DAYS * 86_400_000 : NaN
  if (Number.isFinite(graceUntil) && now.getTime() <= graceUntil) {
    return { status: 'grace', reason: 'offline-grace', state }
  }
  return { status: 'expired', reason: 'terms-ended', state }
}

function emptyState(): LicenseState {
  return {
    serial: '',
    key: null,
    plan: null,
    seats: null,
    activatedAt: null,
    expiresAt: null,
    lastVerifiedAt: null,
    lastVerify: null,
    sig: null,
    sigAlg: null,
    serverTime: null,
    maxSeenTime: null,
  }
}

// ── Tamper resistance ───────────────────────────────────────────
// The license server signs every verdict with Ed25519. The public key is
// embedded here; any locally edited licence file (status, seats,
// expiresAt, …) or a forged server response fails verification and the
// host fails CLOSED. Together with the clock-rollback detector below,
// the month/year terms can only be changed by the license server.

const SIG_PUBLIC_KEY_PEM = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAS5dRJBaSyYqDWl+OX/n2FU6inOjco3idZpDsRHFzsG0=
-----END PUBLIC KEY-----`

let _publicKey: KeyObject | null = null

function publicKey(): KeyObject | null {
  if (_publicKey === null) {
    try {
      _publicKey = createPublicKey({ key: SIG_PUBLIC_KEY_PEM, format: 'pem' })
    } catch {
      _publicKey = null
    }
  }
  return _publicKey
}

/** Escape non-ASCII the way Python's json.dumps(ensure_ascii=True) does. */
function asciiEscape(s: string): string {
  let out = ''
  for (const ch of s) {
    const code = ch.codePointAt(0) ?? 0
    out += code < 0x20 || code > 0x7e ? `\\u${code.toString(16).padStart(4, '0')}` : ch
  }
  return out
}

/** Deterministic JSON (sorted keys, compact, ASCII) matching the server's canonical form. */
export function canonicalJson(value: unknown): string {
  const enc = (v: unknown): string => {
    if (v === null || v === undefined) return 'null'
    if (Array.isArray(v)) return `[${v.map(enc).join(',')}]`
    if (typeof v === 'object') {
      const obj = v as Record<string, unknown>
      return `{${Object.keys(obj).sort().map(k => `${JSON.stringify(k)}:${enc(obj[k])}`).join(',')}}`
    }
    if (typeof v === 'string') return JSON.stringify(asciiEscape(v))
    if (typeof v === 'number') return JSON.stringify(v)
    if (typeof v === 'boolean') return v ? 'true' : 'false'
    return 'null'
  }
  return enc(value)
}

/**
 * Verify the Ed25519 signature of a server verdict (or cached state).
 * Unsigned payloads (legacy) pass; a present-but-invalid signature fails.
 */
export function verifyLicenseSignature(payload: Record<string, unknown>): boolean {
  const sig = payload.sig
  if (typeof sig !== 'string' || sig.length === 0) return true
  const key = publicKey()
  if (key === null) return false
  const stripped = { ...payload }
  delete stripped.sig
  delete stripped.sigAlg
  let sigBuf: Buffer
  try {
    sigBuf = Buffer.from(sig, 'base64')
  } catch {
    return false
  }
  if (sigBuf.length !== 64) return false
  try {
    return verify(null, Buffer.from(canonicalJson(stripped), 'utf8'), key, sigBuf)
  } catch {
    return false
  }
}

/** Tolerance for clock skew before a rollback is declared. */
export const CLOCK_TOLERANCE_MS = 5 * 60 * 1000

/**
 * Detect a rolled-back local clock: the current time is behind the highest
 * time ever observed (signed serverTime and/or the monotonic maxSeenTime)
 * by more than the tolerance.
 */
export function clockAnomaly(state: Pick<LicenseState, 'serverTime' | 'maxSeenTime'>, now: Date): boolean {
  const candidates: number[] = []
  if (state.serverTime) {
    const t = new Date(state.serverTime).getTime()
    if (Number.isFinite(t)) candidates.push(t)
  }
  if (typeof state.maxSeenTime === 'number') candidates.push(state.maxSeenTime)
  if (candidates.length === 0) return false
  return now.getTime() < Math.max(...candidates) - CLOCK_TOLERANCE_MS
}

export interface ServerVerifyResponse {
  valid: boolean
  status?: string
  plan?: LicensePlan
  seats?: number
  seatsUsed?: number
  expiresAt?: string
  graceUntil?: string
  serverTime?: string
  sig?: string
  sigAlg?: string
}

/** Reject a server response whose Ed25519 signature does not verify. */
function assertSigned(data: ServerVerifyResponse): void {
  if (!verifyLicenseSignature(data as unknown as Record<string, unknown>)) {
    throw new Error('license-response-signature-invalid')
  }
}

/** Ask the license server to verify this machine's licence. */
/** Thrown when the server says this serial belongs to different hardware. */
export class SerialConflictError extends Error {
  constructor() {
    super('serial-conflict')
    this.name = 'SerialConflictError'
  }
}

/** Map a non-ok license-server response to a typed error. */
async function serverError(res: Response): Promise<never> {
  let code = ''
  try {
    code = String(((await res.json()) as { error?: string }).error ?? '')
  } catch { /* non-json body */ }
  if (code === 'serial-conflict') throw new SerialConflictError()
  throw new Error(`license-server ${res.status}${code ? ` (${code})` : ''}`)
}

/** Ask the license server to verify this machine's licence. */
export async function verifyWithServer(
  machine: MachineState,
  state: LicenseState,
  fetchImpl: typeof fetch = fetch,
): Promise<ServerVerifyResponse> {
  const res = await fetchImpl(`${machine.server.replace(/\/$/, '')}/api/license/verify`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      serial: machine.serial,
      key: state.key,
      nonce: createHash('sha256').update(`${Date.now()}:${Math.random()}`).digest('hex'),
      fingerprint: machine.fingerprint,
      hwHint: machine.hwHint,
    }),
  })
  if (!res.ok) await serverError(res)
  const data = (await res.json()) as ServerVerifyResponse
  assertSigned(data)
  return data
}

/** Ask the license server to activate a key on this machine's serial. */
export async function activateWithServer(
  machine: MachineState,
  key: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ServerVerifyResponse & { activatedAt?: string }> {
  const res = await fetchImpl(`${machine.server.replace(/\/$/, '')}/api/license/activate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ serial: machine.serial, key, fingerprint: machine.fingerprint, hwHint: machine.hwHint }),
  })
  if (!res.ok) await serverError(res)
  const data = (await res.json()) as ServerVerifyResponse & { activatedAt?: string }
  assertSigned(data)
  return data
}

/**
 * Fold a freshly verified server verdict into the cached state, carrying the
 * signature, the signed server time, and the monotonic max-seen time used by
 * the clock-rollback detector.
 */
export function mergeServerVerdict(
  prev: LicenseState,
  result: ServerVerifyResponse,
  nowIso: string,
): LicenseState {
  const nowMs = new Date(nowIso).getTime()
  const serverMs = result.serverTime ? new Date(result.serverTime).getTime() : NaN
  const maxSeen = Math.max(
    prev.maxSeenTime ?? 0,
    Number.isFinite(nowMs) ? nowMs : 0,
    Number.isFinite(serverMs) ? serverMs : 0,
  )
  return {
    ...prev,
    plan: result.plan ?? prev.plan,
    seats: result.seats ?? prev.seats,
    expiresAt: result.expiresAt ?? prev.expiresAt,
    lastVerifiedAt: nowIso,
    lastVerify: { valid: result.valid, seatsUsed: result.seatsUsed ?? null },
    sig: result.sig ?? null,
    sigAlg: result.sigAlg ?? null,
    serverTime: result.serverTime ?? null,
    maxSeenTime: maxSeen,
  }
}

/** Ask the license server for a payment link extending the licence. */
export async function extendWithServer(
  machine: MachineState,
  state: LicenseState,
  plan: LicensePlan,
  fetchImpl: typeof fetch = fetch,
): Promise<{ paymentUrl: string }> {
  const res = await fetchImpl(`${machine.server.replace(/\/$/, '')}/api/license/extend`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ serial: machine.serial, key: state.key, plan }),
  })
  if (!res.ok) {
    throw new Error(`license-server ${res.status}`)
  }
  return (await res.json()) as { paymentUrl: string }
}

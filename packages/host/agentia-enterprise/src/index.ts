/**
 * Agentia Enterprise host service.
 *
 * Registers the `/api/agentia-enterprise/*` routes on the DSH web server:
 *
 * - `GET  /api/agentia-enterprise/status` — machine serial, effective license
 *   status (valid / grace / expired / unactivated) with seat usage, and the
 *   acting user's Google credential state (masked).
 * - `POST /api/agentia-enterprise/license/activate` — bind a licence key to
 *   this machine's serial on the license server.
 * - `POST /api/agentia-enterprise/license/verify` — online re-verification;
 *   refreshes the cached terms (feeds the offline grace window).
 * - `POST /api/agentia-enterprise/license/extend` — a payment link for a
 *   1-month or 1-year extension.
 * - `POST /api/agentia-enterprise/license/server` — point the deployment at
 *   its license server (default https://license.vr2.in).
 * - `POST /api/agentia-enterprise/credentials/configure` — the deployment's
 *   Google OAuth client id/secret (machine-level configuration).
 * - `POST /api/agentia-enterprise/credentials/connect` — start the per-user
 *   Google authorization-code flow (returns the URL to open).
 * - `POST /api/agentia-enterprise/credentials/finish` — exchange the
 *   copy-back callback URL for tokens and store them for the acting user.
 * - `POST /api/agentia-enterprise/credentials/level` — change the access
 *   level (none disconnects; read/draft/write re-authorise with new scopes).
 * - `POST /api/agentia-enterprise/credentials/disconnect` — remove the
 *   acting user's stored credentials.
 *
 * The acting user identity rides the `x-agentia-actor` header as JSON
 * `{ sub, email, username }`, set by the UI from `window.__DSH_SSO__` (the
 * same channel as the agentia-dsh host). The `sub` is the stable Authentik
 * user id: credential state is keyed by it, so every user of the deployment
 * stores their own Google account.
 * @module @agentia/dsh-agentia-enterprise-host
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import z from 'zod'
import {
  buildAuthUrl,
  exchangeCode,
  extractCode,
  fetchUserInfo,
  loadCredentials,
  resolveProfileDir,
  saveCredentials,
  tokenUsable,
  newAuthState,
  type CredentialsState,
  type GoogleOAuthConfig,
  type UserCredential,
} from './credentials.ts'
import {
  activateWithServer,
  extendWithServer,
  licenseStatus,
  loadLicenseState,
  mergeServerVerdict,
  saveLicenseState,
  SerialConflictError,
  validateKey,
  verifyWithServer,
  type LicensePlan,
  type LicenseState,
  type ServerVerifyResponse,
} from './license.ts'
import {
  ensureMachineState,
  rederiveMachineState,
  regenerateCollisionSalt,
  saveMachineState,
  type MachineState,
} from './machine.ts'

export const name = 'agentia-enterprise'
export const inject = ['webServer']

/** The acting user as the API sees it. */
const ActorSchema = z.object({
  sub: z.string().min(1).max(128),
  email: z.string().optional(),
  username: z.string().optional(),
})

/** A licence key activation. */
const ActivateSchema = z.object({
  key: z.string().min(8).max(40),
})

/** A licence extension request. */
const ExtendSchema = z.object({
  plan: z.enum(['monthly', 'yearly']).optional(),
})

/** A license-server URL change. */
const ServerSchema = z.object({
  url: z.string().url().max(256),
})

/** The deployment's Google OAuth application. */
const ConfigureSchema = z.object({
  clientId: z.string().min(4).max(256),
  clientSecret: z.string().min(4).max(256),
  redirectUri: z.string().url().max(256).optional(),
})

/** A connect / re-authorisation start. */
const ConnectSchema = z.object({
  level: z.enum(['read', 'draft', 'write']).optional(),
})

/** A copy-back callback finish. */
const FinishSchema = z.object({
  callbackUrl: z.string().min(8).max(2048),
  level: z.enum(['read', 'draft', 'write']).optional(),
})

/** A level change. */
const LevelSchema = z.object({
  level: z.enum(['none', 'read', 'draft', 'write']),
})

/** A route handler on the DSH web server. */
export type EnterpriseHandler = (req: IncomingMessage, res: ServerResponse) => Promise<void>

/** The environment one handler set operates on (overrides for tests). */
export interface EnterpriseEnv {
  /** The per-user instance profile directory (credential state lives here). */
  profileDir: string
  /** The SSO gateway's instances map (used for seat-usage counting). */
  ssoInstancesPath?: string
}

/** The maximum request body the routes accept. */
const BODY_LIMIT = 102_400

/**
 * Write one JSON response.
 * @param res - the server response.
 * @param status - the HTTP status.
 * @param body - the JSON body.
 */
export function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
  })
  res.end(payload)
}

/**
 * Read and parse a JSON request body, enforcing the size limit.
 * @param req - the incoming request.
 * @returns the parsed body, or null when the body is empty, too large, or not JSON.
 */
export async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length
    if (size > BODY_LIMIT) return null
    chunks.push(chunk)
  }
  if (chunks.length === 0) return null
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    return null
  }
}

/**
 * Read the acting user from the `x-agentia-actor` header (JSON `{sub,email,username}`
 * or a bare sub string).
 * @param req - the incoming request.
 * @returns the parsed actor, or null when absent/unparsable.
 */
export function actorOf(req: IncomingMessage): { sub: string; email?: string | undefined; username?: string | undefined } | null {
  const raw = req.headers['x-agentia-actor']
  const value = Array.isArray(raw) ? raw[0] : raw
  if (typeof value !== 'string' || value.length === 0 || value.length > 1024) return null
  try {
    const parsed = ActorSchema.safeParse(JSON.parse(value))
    if (parsed.success) return parsed.data
  } catch {
    // bare sub string
  }
  if (/^[A-Za-z0-9._-]{1,128}$/.test(value)) return { sub: value }
  return null
}

/** Count the SSO instances currently connected (seat usage on this machine). */
function seatsUsed(ssoInstancesPath: string | undefined): number | null {
  try {
    const raw = readFileSync(ssoInstancesPath ?? join(homedir(), '.dsh-sso', 'instances.json'), 'utf8')
    const map = JSON.parse(raw) as Record<string, { port?: number }>
    return Object.keys(map).length
  } catch {
    return null
  }
}

/** The credential view the API returns (never the tokens). */
function credentialView(credential: UserCredential | undefined): Record<string, unknown> | null {
  if (credential === undefined) return null
  return {
    connected: true,
    email: credential.email,
    username: credential.username,
    level: credential.level,
    scopes: credential.scopes,
    connectedAt: credential.connectedAt,
    tokenUsable: tokenUsable(credential),
  }
}

/**
 * Build the ten route handlers for one environment. Exported for tests;
 * `apply` wires the production instance onto the web server.
 * @param env - the profile directory and optional SSO instances path.
 * @returns the named handlers.
 */
export function createEnterpriseHandlers(env: EnterpriseEnv) {
  let machine: MachineState | null = null
  const machineOf = (): MachineState => {
    if (machine === null) machine = ensureMachineState()
    return machine
  }

  const loadCreds = (): CredentialsState => loadCredentials(env.profileDir)
  const saveCreds = (state: CredentialsState): void => saveCredentials(env.profileDir, state)

  /**
   * Serial-conflict arbitration: the license server told us this serial is
   * already owned by different hardware (cloned image / duplicated template).
   * Regenerate the collision salt → derive a NEW serial → re-register. The
   * original owner keeps the contested serial; we get a clean identity.
   */
  const resolveSerialConflict = (): void => {
    regenerateCollisionSalt()
    machine = rederiveMachineState(machineOf())
  }

  const licenseBlock = (state: LicenseState | null) => {
    const report = licenseStatus(state)
    return {
      status: report.status,
      reason: report.reason,
      key: state?.key ?? null,
      plan: state?.plan ?? null,
      seats: state?.seats ?? null,
      seatsUsed: seatsUsed(env.ssoInstancesPath),
      activatedAt: state?.activatedAt ?? null,
      expiresAt: state?.expiresAt ?? null,
      lastVerifiedAt: state?.lastVerifiedAt ?? null,
      server: machineOf().server,
    }
  }

  return {
    /** `GET /api/agentia-enterprise/status` — the combined panel payload. */
    status: async (_req: IncomingMessage, res: ServerResponse): Promise<void> => {
      if (_req.method !== 'GET') {
        sendJson(res, 405, { error: 'method not allowed' })
        return
      }
      const actor = actorOf(_req)
      const creds = loadCreds()
      sendJson(res, 200, {
        machine: { serial: machineOf().serial, hostname: machineOf().hostname, server: machineOf().server },
        license: licenseBlock(loadLicenseState()),
        actor: actor ? { sub: actor.sub, email: actor.email ?? null, username: actor.username ?? null } : null,
        credentials: actor ? credentialView(creds.users[actor.sub]) : null,
        oauthConfigured: creds.oauth !== null,
      })
    },

    /** `POST /api/agentia-enterprise/license/activate` — bind a key to this serial. */
    licenseActivate: async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
      if (req.method !== 'POST') {
        sendJson(res, 405, { error: 'method not allowed' })
        return
      }
      const body = ActivateSchema.safeParse(await readJsonBody(req))
      if (!body.success) {
        sendJson(res, 400, { error: 'invalid key' })
        return
      }
      const key = body.data.key.trim().toUpperCase()
      const invalid = validateKey(key)
      if (invalid !== null) {
        sendJson(res, 400, { error: invalid })
        return
      }
      try {
        let result: Awaited<ReturnType<typeof activateWithServer>>
        try {
          result = await activateWithServer(machineOf(), key)
        } catch (err) {
          if (!(err instanceof SerialConflictError)) throw err
          resolveSerialConflict()
          result = await activateWithServer(machineOf(), key)
        }
        const now = new Date().toISOString()
        const base: LicenseState = {
          serial: machineOf().serial,
          key,
          plan: result.plan ?? 'yearly',
          seats: result.seats ?? 4,
          activatedAt: result.activatedAt ?? now,
          expiresAt: result.expiresAt ?? now,
          lastVerifiedAt: now,
          lastVerify: { valid: result.valid, seatsUsed: result.seatsUsed ?? null },
          sig: null,
          sigAlg: null,
          serverTime: null,
          maxSeenTime: null,
        }
        const state = mergeServerVerdict(base, result, now)
        saveLicenseState(state)
        sendJson(res, 200, { ok: true, license: licenseBlock(state) })
      } catch (err) {
        sendJson(res, 502, { error: 'license-server unreachable', detail: String(err) })
      }
    },

    /** `POST /api/agentia-enterprise/license/verify` — online re-verification. */
    licenseVerify: async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
      if (req.method !== 'POST') {
        sendJson(res, 405, { error: 'method not allowed' })
        return
      }
      const state = loadLicenseState()
      if (state === null || state.key === null) {
        sendJson(res, 400, { error: 'no-license' })
        return
      }
      try {
        let result: ServerVerifyResponse
        try {
          result = await verifyWithServer(machineOf(), state)
        } catch (err) {
          if (!(err instanceof SerialConflictError)) throw err
          resolveSerialConflict()
          result = await verifyWithServer(machineOf(), state)
        }
        const updated = mergeServerVerdict(state, result, new Date().toISOString())
        saveLicenseState(updated)
        sendJson(res, 200, { ok: true, license: licenseBlock(updated) })
      } catch (err) {
        sendJson(res, 502, { error: 'license-server unreachable', detail: String(err), license: licenseBlock(state) })
      }
    },

    /** `POST /api/agentia-enterprise/license/extend` — a payment link. */
    licenseExtend: async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
      if (req.method !== 'POST') {
        sendJson(res, 405, { error: 'method not allowed' })
        return
      }
      const body = ExtendSchema.safeParse(await readJsonBody(req))
      if (!body.success) {
        sendJson(res, 400, { error: 'invalid plan' })
        return
      }
      const state = loadLicenseState()
      if (state === null || state.key === null) {
        sendJson(res, 400, { error: 'no-license' })
        return
      }
      const plan: LicensePlan = body.data.plan ?? 'yearly'
      try {
        const result = await extendWithServer(machineOf(), state, plan)
        sendJson(res, 200, { ok: true, paymentUrl: result.paymentUrl, plan })
      } catch (err) {
        sendJson(res, 502, { error: 'license-server unreachable', detail: String(err) })
      }
    },

    /** `POST /api/agentia-enterprise/license/server` — set the license server URL. */
    licenseServer: async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
      if (req.method !== 'POST') {
        sendJson(res, 405, { error: 'method not allowed' })
        return
      }
      const body = ServerSchema.safeParse(await readJsonBody(req))
      if (!body.success) {
        sendJson(res, 400, { error: 'invalid url' })
        return
      }
      const machineState = machineOf()
      machineState.server = body.data.url
      saveMachineState(machineState)
      machine = machineState
      sendJson(res, 200, { ok: true, server: machineState.server })
    },

    /** `POST /api/agentia-enterprise/credentials/configure` — the Google OAuth app. */
    credentialsConfigure: async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
      if (req.method !== 'POST') {
        sendJson(res, 405, { error: 'method not allowed' })
        return
      }
      const body = ConfigureSchema.safeParse(await readJsonBody(req))
      if (!body.success) {
        sendJson(res, 400, { error: 'invalid oauth config' })
        return
      }
      const state = loadCreds()
      const config: GoogleOAuthConfig = {
        clientId: body.data.clientId,
        clientSecret: body.data.clientSecret,
        redirectUri: body.data.redirectUri,
      }
      state.oauth = config
      saveCreds(state)
      sendJson(res, 200, { ok: true })
    },

    /** `POST /api/agentia-enterprise/credentials/connect` — start the OAuth flow. */
    credentialsConnect: async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
      if (req.method !== 'POST') {
        sendJson(res, 405, { error: 'method not allowed' })
        return
      }
      const actor = actorOf(req)
      if (actor === null) {
        sendJson(res, 400, { error: 'no-actor' })
        return
      }
      const body = ConnectSchema.safeParse(await readJsonBody(req))
      if (!body.success) {
        sendJson(res, 400, { error: 'invalid level' })
        return
      }
      const state = loadCreds()
      if (state.oauth === null) {
        sendJson(res, 400, { error: 'oauth-not-configured' })
        return
      }
      const existing = state.users[actor.sub]
      const level = body.data.level ?? existing?.level ?? 'read'
      const authState = newAuthState()
      sendJson(res, 200, {
        ok: true,
        authUrl: buildAuthUrl(state.oauth, level, authState),
        authState,
        level,
      })
    },

    /** `POST /api/agentia-enterprise/credentials/finish` — exchange the copy-back code. */
    credentialsFinish: async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
      if (req.method !== 'POST') {
        sendJson(res, 405, { error: 'method not allowed' })
        return
      }
      const actor = actorOf(req)
      if (actor === null) {
        sendJson(res, 400, { error: 'no-actor' })
        return
      }
      const body = FinishSchema.safeParse(await readJsonBody(req))
      if (!body.success) {
        sendJson(res, 400, { error: 'invalid callback url' })
        return
      }
      const code = extractCode(body.data.callbackUrl)
      if (code === null) {
        sendJson(res, 400, { error: 'no-code' })
        return
      }
      const state = loadCreds()
      if (state.oauth === null) {
        sendJson(res, 400, { error: 'oauth-not-configured' })
        return
      }
      const level = body.data.level ?? 'read'
      try {
        const tokens = await exchangeCode(state.oauth, code)
        const info = await fetchUserInfo(tokens.access_token)
        const credential: UserCredential = {
          sub: actor.sub,
          email: info.email,
          username: info.username,
          level,
          accessToken: tokens.access_token,
          refreshToken: tokens.refresh_token ?? '',
          tokenType: tokens.token_type ?? 'Bearer',
          expiresAt: tokens.expires_in !== undefined ? Date.now() + tokens.expires_in * 1000 : null,
          scopes: (tokens.scope ?? '').split(' ').filter(Boolean),
          connectedAt: new Date().toISOString(),
        }
        state.users[actor.sub] = credential
        saveCreds(state)
        sendJson(res, 200, { ok: true, credentials: credentialView(credential) })
      } catch (err) {
        sendJson(res, 502, { error: 'google-oauth failed', detail: String(err) })
      }
    },

    /** `POST /api/agentia-enterprise/credentials/level` — change the access level. */
    credentialsLevel: async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
      if (req.method !== 'POST') {
        sendJson(res, 405, { error: 'method not allowed' })
        return
      }
      const actor = actorOf(req)
      if (actor === null) {
        sendJson(res, 400, { error: 'no-actor' })
        return
      }
      const body = LevelSchema.safeParse(await readJsonBody(req))
      if (!body.success) {
        sendJson(res, 400, { error: 'invalid level' })
        return
      }
      const state = loadCreds()
      if (body.data.level === 'none') {
        Reflect.deleteProperty(state.users, actor.sub)
        saveCreds(state)
        sendJson(res, 200, { ok: true, disconnected: true })
        return
      }
      if (state.oauth === null) {
        sendJson(res, 400, { error: 'oauth-not-configured' })
        return
      }
      const existing = state.users[actor.sub]
      if (existing === undefined) {
        sendJson(res, 400, { error: 'not-connected' })
        return
      }
      // A level change re-authorises with the new scope set (same as connect).
      const authState = newAuthState()
      sendJson(res, 200, {
        ok: true,
        reauthorize: true,
        level: body.data.level,
        authUrl: buildAuthUrl(state.oauth, body.data.level, authState),
        authState,
      })
    },

    /** `POST /api/agentia-enterprise/credentials/disconnect` — drop the stored tokens. */
    credentialsDisconnect: async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
      if (req.method !== 'POST') {
        sendJson(res, 405, { error: 'method not allowed' })
        return
      }
      const actor = actorOf(req)
      if (actor === null) {
        sendJson(res, 400, { error: 'no-actor' })
        return
      }
      const state = loadCreds()
      Reflect.deleteProperty(state.users, actor.sub)
      saveCreds(state)
      sendJson(res, 200, { ok: true, disconnected: true })
    },
  }
}

/**
 * Apply the Agentia Enterprise host service: register the ten routes on the
 * DSH web server. The registration disposers ride `ctx.effect`, so the routes
 * go away with the service.
 * @param ctx - the Cordis context (webServer service injected).
 */
export function apply(ctx: Context): void {
  const profileDir = resolveProfileDir((key: string) => (ctx as { get?: (key: string) => unknown }).get?.(key))
  const handlers = createEnterpriseHandlers({
    profileDir,
    ssoInstancesPath: process.env.AGENTIA_SSO_INSTANCES ?? join(homedir(), '.dsh-sso', 'instances.json'),
  })
  const register = (path: string, handler: EnterpriseHandler): void => {
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path, handler }), `agentia-enterprise: ${path}`)
  }
  register('/api/agentia-enterprise/status', handlers.status)
  register('/api/agentia-enterprise/license/activate', handlers.licenseActivate)
  register('/api/agentia-enterprise/license/verify', handlers.licenseVerify)
  register('/api/agentia-enterprise/license/extend', handlers.licenseExtend)
  register('/api/agentia-enterprise/license/server', handlers.licenseServer)
  register('/api/agentia-enterprise/credentials/configure', handlers.credentialsConfigure)
  register('/api/agentia-enterprise/credentials/connect', handlers.credentialsConnect)
  register('/api/agentia-enterprise/credentials/finish', handlers.credentialsFinish)
  register('/api/agentia-enterprise/credentials/level', handlers.credentialsLevel)
  register('/api/agentia-enterprise/credentials/disconnect', handlers.credentialsDisconnect)
}

/**
 * agentiaDSH host service — share governance for DSH.
 *
 * Registers the `/api/agentia/*` routes on the DSH web server:
 *
 * - `POST /api/agentia/request` — any application (or the SSO gateway's Python
 *   half) submits a share request; the policy engine decides allow / deny /
 *   pending, the decision is audited, and pending requests queue for consent.
 * - `GET  /api/agentia/pending` — the pending consent queue (the UI lists it).
 * - `POST /api/agentia/decide` — a human decision (allow / deny) on one queued
 *   request; recorded in the audit log with the acting identity.
 * - `GET  /api/agentia/log` — the append-only JSONL audit log (last 200 lines).
 * - `GET/PUT /api/agentia/policy` — read / update the share policy.
 * - `GET  /api/agentia/apps` — the per-app access state (v2 levels).
 * - `POST /api/agentia/apps` — set one connected app's level (0..3).
 * - `POST /api/agentia/apps/add` — add one OAuth app to the catalog.
 * - `POST /api/agentia/apps/connect` — start connecting one off app.
 *
 * The routes are loopback-only in practice: the DSH web server binds the
 * machine, and public access goes through the SSO gateway, which is the
 * security boundary (the session-share contract says the same). The acting
 * identity rides the `x-agentia-actor` header, set by the UI from
 * `window.__DSH_SSO__`.
 * @module @agentia/dsh-agentia-host
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import z from 'zod'
import { appendEvent, readEvents, readPending, removePending, writePending } from './log.ts'
import type { AppState } from './apps.ts'
import { agentiaHome, pathsOf } from './paths.ts'
import { defaultPolicy, evaluatePolicy, policyFromRaw, type Decision, type Policy, type ShareRequest } from './policy.ts'

export const name = 'agentia-dsh'
export const inject = ['webServer']

/** The per-app state as the API sees it (zod-validated on write). */
export const AppStateSchema = z.object({
  id: z.string().min(1),
  name: z.string().optional(),
  status: z.enum(['connected', 'connecting', 'off']),
  source: z.enum(['harness', 'oauth']),
  level: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
})

/** The policy as the API sees it (zod-validated on write). */
export const PolicySchema = z.object({
  requireConsent: z.boolean(),
  logAll: z.boolean(),
  maxPermission: z.enum(['view', 'edit']),
  allowedRecipients: z.array(z.string()).nullable(),
  deniedRecipients: z.array(z.string()),
  piiPatterns: z.array(z.string()),
  apps: z.record(z.string(), AppStateSchema),
})

/** One share request as the API sees it (zod-validated on submit). */
export const ShareRequestSchema = z.object({
  requestId: z.string().min(1),
  source: z.string().min(1),
  target: z.object({
    type: z.string().min(1),
    id: z.string().min(1),
    title: z.string().optional(),
  }),
  recipient: z.object({
    sub: z.string().min(1),
    name: z.string().optional(),
    email: z.string().optional(),
    role: z.string().optional(),
  }),
  permission: z.enum(['view', 'edit']),
  requestedAt: z.string().min(1),
  payloadSummary: z.string().optional(),
})

/** One consent decision as the API sees it. */
export const DecideSchema = z.object({
  requestId: z.string().min(1),
  decision: z.enum(['allow', 'deny']),
  actor: z.string().max(256).optional(),
})

/** A per-app level change as the API sees it. */
export const SetAppLevelSchema = z.object({
  id: z.string().min(1),
  level: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
})

/** A new OAuth app as the API sees it. */
export const AddAppSchema = z.object({
  id: z.string().min(1).max(64).regex(/^[a-z0-9-]+$/),
  name: z.string().min(1).max(64),
})

/** An app connection start as the API sees it. */
export const ConnectAppSchema = z.object({
  id: z.string().min(1),
})

/** A route handler on the DSH web server. */
export type AgentiaHandler = (req: IncomingMessage, res: ServerResponse) => Promise<void>

/** The environment one handler set operates on (home override for tests). */
export interface AgentiaEnv {
  /** The agentiaDSH home directory. */
  home: string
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
 * Build the eight route handlers for one home directory. Exported for tests;
 * `apply` wires the production instance onto the web server.
 * @param env - the home directory to use.
 * @returns the named handlers.
 */
export function createAgentiaHandlers(env: AgentiaEnv) {
  const paths = pathsOf(env.home)
  const actorOf = (req: IncomingMessage): string => {
    const raw = req.headers['x-agentia-actor']
    const value = Array.isArray(raw) ? raw[0] : raw
    return typeof value === 'string' && value.length > 0 && value.length <= 256 ? value : 'unknown'
  }
  const loadPolicy = async (): Promise<Policy> => {
    try {
      const raw = await (await import('node:fs/promises')).readFile(paths.policy, 'utf8')
      // policyFromRaw also migrates v1 files (no `apps` field) to the v2 shape.
      return policyFromRaw(JSON.parse(raw))
    } catch {
      return defaultPolicy()
    }
  }

  return {
    /** `GET /api/agentia/log` — the audit log (last 200 events). */
    log: async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
      if (req.method !== 'GET') {
        sendJson(res, 405, { error: 'method not allowed' })
        return
      }
      sendJson(res, 200, { events: await readEvents(paths.log, 200) })
    },

    /** `GET /api/agentia/pending` — the pending consent queue. */
    pending: async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
      if (req.method !== 'GET') {
        sendJson(res, 405, { error: 'method not allowed' })
        return
      }
      sendJson(res, 200, { requests: await readPending(paths.pending) })
    },

    /** `POST /api/agentia/request` — submit a share request for validation. */
    request: async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
      if (req.method !== 'POST') {
        sendJson(res, 405, { error: 'method not allowed' })
        return
      }
      const body = ShareRequestSchema.safeParse(await readJsonBody(req))
      if (!body.success) {
        sendJson(res, 400, { error: 'invalid share request' })
        return
      }
      const request = body.data as ShareRequest
      const policy = await loadPolicy()
      const decision: Decision = evaluatePolicy(request, policy)
      if (policy.logAll) {
        await appendEvent(paths.log, {
          event: 'share-requested',
          requestId: request.requestId,
          source: request.source,
          targetId: request.target.id,
          targetTitle: request.target.title ?? null,
          recipientSub: request.recipient.sub,
          permission: request.permission,
          decision: decision.status,
          reasons: decision.reasons,
        })
      }
      if (decision.status === 'pending') {
        const queue = await readPending(paths.pending)
        if (!queue.some(r => r.requestId === request.requestId)) {
          await writePending(paths.pending, [...queue, request])
        }
      }
      sendJson(res, 200, { decision })
    },

    /** `POST /api/agentia/decide` — record a human consent decision. */
    decide: async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
      if (req.method !== 'POST') {
        sendJson(res, 405, { error: 'method not allowed' })
        return
      }
      const body = DecideSchema.safeParse(await readJsonBody(req))
      if (!body.success) {
        sendJson(res, 400, { error: 'invalid decision' })
        return
      }
      const { requestId, decision, actor } = body.data
      const queue = await readPending(paths.pending)
      const request = queue.find(r => r.requestId === requestId)
      if (request === undefined) {
        sendJson(res, 404, { error: 'request not in the pending queue' })
        return
      }
      await removePending(paths.pending, requestId)
      const actorName = actor ?? actorOf(req)
      await appendEvent(paths.log, {
        event: 'share-decided',
        requestId,
        decision,
        actor: actorName,
        source: request.source,
        targetId: request.target.id,
        recipientSub: request.recipient.sub,
        permission: request.permission,
      })
      if (decision === 'allow') {
        await appendEvent(paths.log, {
          event: 'share-granted',
          requestId,
          source: request.source,
          targetId: request.target.id,
          recipientSub: request.recipient.sub,
          permission: request.permission,
        })
      }
      sendJson(res, 200, { ok: true })
    },

    /** `GET|PUT /api/agentia/policy` — read or update the share policy. */
    policy: async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
      if (req.method === 'GET') {
        sendJson(res, 200, { policy: await loadPolicy() })
        return
      }
      if (req.method !== 'PUT') {
        sendJson(res, 405, { error: 'method not allowed' })
        return
      }
      const body = PolicySchema.safeParse(await readJsonBody(req))
      if (!body.success) {
        sendJson(res, 400, { error: 'invalid policy' })
        return
      }
      const policy = body.data as Policy
      const { mkdir, writeFile } = await import('node:fs/promises')
      await mkdir(paths.home, { recursive: true })
      await writeFile(paths.policy, `${JSON.stringify(policy, null, 2)}\n`, 'utf8')
      await appendEvent(paths.log, {
        event: 'policy-updated',
        actor: actorOf(req),
        requireConsent: policy.requireConsent,
        maxPermission: policy.maxPermission,
      })
      sendJson(res, 200, { ok: true })
    },

    /** `GET /api/agentia/apps` — the per-app access state (v2). */
    apps: async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
      if (req.method !== 'GET') {
        sendJson(res, 405, { error: 'method not allowed' })
        return
      }
      sendJson(res, 200, { apps: (await loadPolicy()).apps })
    },

    /** `POST /api/agentia/apps` — set one connected app's access level. */
    setAppLevel: async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
      if (req.method !== 'POST') {
        sendJson(res, 405, { error: 'method not allowed' })
        return
      }
      const body = SetAppLevelSchema.safeParse(await readJsonBody(req))
      if (!body.success) {
        sendJson(res, 400, { error: 'invalid level change' })
        return
      }
      const { id, level } = body.data
      const policy = await loadPolicy()
      const app = policy.apps[id]
      if (app === undefined) {
        sendJson(res, 400, { error: 'unknown app' })
        return
      }
      if (app.status !== 'connected') {
        sendJson(res, 409, { error: 'app not connected' })
        return
      }
      policy.apps[id] = { ...app, level }
      const { mkdir, writeFile } = await import('node:fs/promises')
      await mkdir(paths.home, { recursive: true })
      await writeFile(paths.policy, `${JSON.stringify(policy, null, 2)}\n`, 'utf8')
      await appendEvent(paths.log, {
        event: 'app-level-changed',
        actor: actorOf(req),
        appId: id,
        level,
      })
      sendJson(res, 200, { ok: true, apps: policy.apps })
    },

    /** `POST /api/agentia/apps/add` — add one OAuth app to the catalog. */
    addApp: async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
      if (req.method !== 'POST') {
        sendJson(res, 405, { error: 'method not allowed' })
        return
      }
      const body = AddAppSchema.safeParse(await readJsonBody(req))
      if (!body.success) {
        sendJson(res, 400, { error: 'invalid app' })
        return
      }
      const { id, name } = body.data
      const policy = await loadPolicy()
      const existing = policy.apps[id]
      if (existing !== undefined) {
        sendJson(res, 409, { error: 'app already exists' })
        return
      }
      const app: AppState = { id, name, status: 'off', source: 'oauth', level: 0 }
      policy.apps[id] = app
      const { mkdir, writeFile } = await import('node:fs/promises')
      await mkdir(paths.home, { recursive: true })
      await writeFile(paths.policy, `${JSON.stringify(policy, null, 2)}\n`, 'utf8')
      await appendEvent(paths.log, { event: 'app-added', actor: actorOf(req), appId: id })
      sendJson(res, 200, { ok: true, apps: policy.apps })
    },

    /** `POST /api/agentia/apps/connect` — start connecting one off app. */
    connectApp: async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
      if (req.method !== 'POST') {
        sendJson(res, 405, { error: 'method not allowed' })
        return
      }
      const body = ConnectAppSchema.safeParse(await readJsonBody(req))
      if (!body.success) {
        sendJson(res, 400, { error: 'invalid app' })
        return
      }
      const { id } = body.data
      const policy = await loadPolicy()
      const app = policy.apps[id]
      if (app === undefined) {
        sendJson(res, 400, { error: 'unknown app' })
        return
      }
      if (app.status !== 'off') {
        sendJson(res, 409, { error: 'app already connecting or connected' })
        return
      }
      policy.apps[id] = { ...app, status: 'connecting' }
      const { mkdir, writeFile } = await import('node:fs/promises')
      await mkdir(paths.home, { recursive: true })
      await writeFile(paths.policy, `${JSON.stringify(policy, null, 2)}\n`, 'utf8')
      await appendEvent(paths.log, { event: 'app-connect-started', actor: actorOf(req), appId: id })
      sendJson(res, 200, { ok: true, apps: policy.apps })
    },
  }
}

/**
 * Apply the agentiaDSH host service: register the eight routes on the DSH web
 * server. The registration disposers ride `ctx.effect`, so the routes go away
 * with the service.
 * @param ctx - the Cordis context (webServer service injected).
 */
export function apply(ctx: Context): void {
  const handlers = createAgentiaHandlers({ home: agentiaHome() })
  const register = (path: string, handler: AgentiaHandler): void => {
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path, handler }), `agentia-dsh: ${path}`)
  }
  register('/api/agentia/log', handlers.log)
  register('/api/agentia/pending', handlers.pending)
  register('/api/agentia/request', handlers.request)
  register('/api/agentia/decide', handlers.decide)
  register('/api/agentia/policy', handlers.policy)
  register('/api/agentia/apps', handlers.apps)
  register('/api/agentia/apps/add', handlers.addApp)
  register('/api/agentia/apps/connect', handlers.connectApp)
}

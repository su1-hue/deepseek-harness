/**
 * Host half of the Delete session plugin.
 *
 * One `webServer` route wraps the core `workspaceRegistry.deleteSession` so the
 * browser can ask for a permanent deletion over the same-origin `/api` space,
 * and a capability probe lets the Client feature-detect cores that predate the
 * core delete. Live instances still running the old core answer the probe with
 * `supported: false`, so the Client hides the menu item rather than show a
 * button that fails.
 *
 * Security has one home, here. Every route admits its request through the
 * composition's `connection` service (`admit`): its Host/Origin fence defeats
 * DNS rebinding and cross-site calls (the CSRF defence), and its browser
 * authentication (the login-token cookie) gates every caller before any
 * deletion is reachable. The fence alone admits any authenticated peer, owner
 * or not, so this plugin adds the ownership check the fence omits: only the
 * instance's `owner` principal may proceed. A non-owner peer — a remote
 * authority holding a grant — is refused with 403, mirroring the client-side
 * `useSessionAccess` gate that hides the action for non-owner (shared)
 * sessions. A caller that is the owner but names a session that is not theirs
 * (another user's id) is refused by the registry as an unknown session (404),
 * because each user's instance owns only its own sessions.
 * On top of that fence the delete route validates its body at the wire: an
 * `application/json` media type, a bounded size, and a canonical `session-`
 * id. The session-id shape is re-checked here because the id is untrusted at
 * the wire and the registry refuses to interpret a malformed id before any
 * state or filesystem access.
 */

import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import {
  DELETE_SESSION_CAPABILITY_PATH,
  DELETE_SESSION_ID_PATTERN,
  DELETE_SESSION_PATH,
} from './shared.ts'

/** Cordis function-plugin name. */
export const name = 'delete-session'

/** The route carrier and the trust fence guarding every route. */
export const inject = ['webServer', 'connection']

/** The slice of the core workspace registry this plugin drives; absent on old cores. */
interface WorkspaceRegistryDelete {
  deleteSession?(
    sessionId: string,
    options?: { readonly stopActivity?: boolean },
  ): Promise<void>
}

/** The caller identity the connection layer fixes for an admitted Peer. */
interface AdmittedPrincipal {
  readonly kind: string
}

/** The connection layer's admission verdict for one request. */
interface ConnectionAdmission {
  readonly rejection?: 401 | 403
  readonly peer?: { readonly principal: AdmittedPrincipal }
}

/** The connection service's trust fence (Host/Origin + browser auth) and admission. */
interface ConnectionTrust {
  admit(request: { readonly headers: IncomingMessage['headers'] }): ConnectionAdmission
}

/** A core `SessionActivity` entry as thrown by `WorkspaceActiveSessionError`. */
interface ActiveSessionActivity {
  readonly kind: string
  readonly items?: readonly { readonly id: string; readonly label?: string }[]
}

const BODY_LIMIT_BYTES = 102_400

function connectionOf(ctx: Context): ConnectionTrust {
  return ctx.get('connection') as ConnectionTrust
}

/**
 * Admit a request and require the caller to be this instance's owner.
 * @param ctx - the Cordis context (connection service injected).
 * @param req - the incoming request.
 * @returns the refusal status (401/403 from the fence, or 403 for a non-owner
 *   peer), or undefined when the request may proceed. Fails closed: an
 *   admission with neither a rejection nor an owner peer is refused.
 */
function authorize(ctx: Context, req: IncomingMessage): 401 | 403 | undefined {
  const admission = connectionOf(ctx).admit(req)
  if (admission.rejection !== undefined) return admission.rejection
  if (admission.peer?.principal.kind !== 'owner') return 403
  return undefined
}

/** Write a JSON body and finish the response. @param res - the response. @param status - the status code. @param body - the JSON value. */
function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status
  res.setHeader('content-type', 'application/json')
  res.end(JSON.stringify(body))
}

/**
 * Read the request body as a bounded UTF-8 string.
 * @param req - the request.
 * @returns the body text (possibly empty), or null when it exceeds {@link BODY_LIMIT_BYTES}.
 */
async function readBoundedBody(req: IncomingMessage): Promise<string | null> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += (chunk as Buffer).length
    if (size > BODY_LIMIT_BYTES) return null
    chunks.push(chunk as Buffer)
  }
  return Buffer.concat(chunks).toString('utf8')
}

/** The user-facing text of a core error, whether or not it is an `Error`. @param error - the thrown value. */
function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * Apply the Delete session host service: register the delete and capability
 * routes on the DSH web server. The registration disposers ride `ctx.effect`,
 * so the routes go away with the service when the plugin is disabled.
 * @param ctx - the Cordis context (webServer and connection services injected).
 */
export function apply(ctx: Context): void {
  const registry = ctx.get('workspaceRegistry') as WorkspaceRegistryDelete | undefined
  const supported = typeof registry?.deleteSession === 'function'

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: DELETE_SESSION_PATH,
    handler: async (req, res) => {
      const refusal = authorize(ctx, req)
      if (refusal !== undefined) {
        res.statusCode = refusal
        res.end()
        return
      }
      if (req.method !== 'POST') {
        sendJson(res, 405, { code: 'method-not-allowed', message: 'method must be POST' })
        return
      }
      const essence = String(req.headers['content-type']).split(';', 1)[0]?.trim().toLowerCase()
      if (essence !== 'application/json') {
        sendJson(res, 415, { code: 'unsupported-media-type', message: 'content-type must be application/json' })
        return
      }
      const text = await readBoundedBody(req)
      if (text === null) {
        sendJson(res, 413, { code: 'payload-too-large', message: 'request body is too large' })
        return
      }
      let parsed: unknown
      try {
        parsed = JSON.parse(text)
      } catch {
        sendJson(res, 400, { code: 'bad-request', message: 'body must be valid JSON' })
        return
      }
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        sendJson(res, 400, { code: 'bad-request', message: 'body must be a JSON object' })
        return
      }
      const record = parsed as Record<string, unknown>
      const sessionId = typeof record.sessionId === 'string' ? record.sessionId : undefined
      if (sessionId === undefined || !DELETE_SESSION_ID_PATTERN.test(sessionId)) {
        sendJson(res, 400, {
          code: 'session-id-invalid',
          message: 'sessionId must be a canonical session-<uuid> id',
          sessionId: sessionId ?? '',
        })
        return
      }
      if (!supported) {
        sendJson(res, 501, { code: 'unsupported', message: 'this core does not support session deletion' })
        return
      }
      const stopActivity = record.stopActivity === true
      try {
        await registry?.deleteSession?.(sessionId, stopActivity ? { stopActivity: true } : {})
        sendJson(res, 200, { deleted: true })
      } catch (error) {
        const name = error instanceof Error ? error.name : undefined
        if (name === 'WorkspaceSessionIdInvalidError') {
          const id = (error as { sessionId?: string }).sessionId ?? sessionId
          sendJson(res, 400, { code: 'session-id-invalid', message: errorMessage(error), sessionId: id })
          return
        }
        if (name === 'WorkspaceUnknownSessionError') {
          sendJson(res, 404, { code: 'not-found', message: errorMessage(error), sessionId })
          return
        }
        if (name === 'WorkspaceActiveSessionError') {
          const activity = (error as { activity?: readonly ActiveSessionActivity[] }).activity ?? []
          sendJson(res, 409, {
            code: 'session-active',
            message: errorMessage(error),
            sessionId,
            activity: activity.map(entry => ({
              kind: entry.kind,
              names: entry.items?.map(item => item.label ?? item.id),
            })),
          })
          return
        }
        sendJson(res, 500, { code: 'internal', message: errorMessage(error) })
      }
    },
  }), 'delete-session: POST /api/delete-session/delete')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: DELETE_SESSION_CAPABILITY_PATH,
    handler: async (req, res) => {
      const refusal = authorize(ctx, req)
      if (refusal !== undefined) {
        res.statusCode = refusal
        res.end()
        return
      }
      if (req.method !== 'GET') {
        sendJson(res, 405, { code: 'method-not-allowed', message: 'method must be GET' })
        return
      }
      sendJson(res, 200, { supported })
    },
  }), 'delete-session: GET /api/delete-session/capability')
}

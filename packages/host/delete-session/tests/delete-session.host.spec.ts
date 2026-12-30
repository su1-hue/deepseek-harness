/** The delete-session host routes: the delete endpoint and the capability probe. */

import type { IncomingMessage, ServerResponse } from 'node:http'
import { Context } from '@deepseek-ai/cordis'
import type { WebServer } from '@deepseek-ai/dsh-host-webserver'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apply, inject, name } from '../src/index.ts'
import {
  DELETE_SESSION_CAPABILITY_PATH,
  DELETE_SESSION_PATH,
} from '../src/shared.ts'

const VALID_SESSION_ID = 'session-01234567-89ab-4cde-8f01-23456789abcd'

interface RegisteredRoute {
  kind: string
  path: string
  handler: (req: IncomingMessage, res: ServerResponse) => Promise<void>
}

interface MountOptions {
  /** The trust-fence verdict; undefined means the request is trusted. */
  rejection?: 401 | 403
  /** The admitted peer's principal kind; defaults to 'owner'. Ignored when `rejection` is set. */
  principalKind?: string
  /** Whether the core exposes `workspaceRegistry.deleteSession`. */
  supported?: boolean
  /** The core delete implementation; defaults to a no-op. */
  deleteSession?: (sessionId: string, options?: { stopActivity?: boolean }) => Promise<void>
}

interface RecordedResponse {
  status: number
  headers: Record<string, string>
  body: string
}

/** Contexts mounted this run; disposed in teardown so route effects are released. */
const contexts: Context[] = []

function mockResponse(): { res: ServerResponse; recorded: RecordedResponse } {
  const recorded: RecordedResponse = { status: 0, headers: {}, body: '' }
  const res = {
    get statusCode() { return recorded.status },
    set statusCode(value: number) { recorded.status = value },
    setHeader(key: string, value: string) { recorded.headers[key.toLowerCase()] = value },
    end(body?: string) { recorded.body = body ?? '' },
  }
  return { res: res as unknown as ServerResponse, recorded }
}

function mockRequest(method: string, body: string | undefined, headers: Record<string, string> = {}): IncomingMessage {
  const chunks = body === undefined ? [] : [Buffer.from(body, 'utf8')]
  const req = {
    method,
    url: DELETE_SESSION_PATH,
    headers,
    [Symbol.asyncIterator]: async function* () {
      for (const chunk of chunks) yield chunk
    },
  }
  return req as unknown as IncomingMessage
}

/** Mount the plugin into a fresh context and settle its fiber so `apply` has run. */
async function mount(options: MountOptions = {}): Promise<{ routes: RegisteredRoute[] }> {
  const context = new Context()
  contexts.push(context)
  const routes: RegisteredRoute[] = []
  const webServer = {
    register: (route: RegisteredRoute) => { routes.push(route); return () => {} },
  }
  context.provide('webServer', webServer as unknown as WebServer)
  context.provide('connection', {
    admit: vi.fn(() => options.rejection !== undefined
      ? { rejection: options.rejection }
      : { peer: { principal: { kind: options.principalKind ?? 'owner' } } }),
  })
  if (options.supported !== false) {
    context.provide('workspaceRegistry', {
      deleteSession: options.deleteSession ?? (async () => {}),
    })
  }
  await context.plugin({ name, inject, apply })
  return { routes }
}

async function call(
  route: RegisteredRoute,
  method: string,
  body: string | undefined,
  headers: Record<string, string> = {},
): Promise<RecordedResponse> {
  const { res, recorded } = mockResponse()
  await route.handler(mockRequest(method, body, headers), res)
  return recorded
}

describe('delete-session host routes', () => {
  afterEach(async () => {
    for (const context of contexts.splice(0)) {
      await context.fiber.dispose()
    }
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  it('registers the delete and capability routes', async () => {
    const { routes } = await mount()
    const paths = routes.map(route => route.path)
    expect(paths).toContain(DELETE_SESSION_PATH)
    expect(paths).toContain(DELETE_SESSION_CAPABILITY_PATH)
  })

  describe('capability probe', () => {
    it('answers supported:true on a core with deleteSession', async () => {
      const { routes } = await mount({ supported: true })
      const route = routes.find(entry => entry.path === DELETE_SESSION_CAPABILITY_PATH)!
      const recorded = await call(route, 'GET', undefined)
      expect(recorded.status).toBe(200)
      expect(JSON.parse(recorded.body)).toEqual({ supported: true })
    })

    it('answers supported:false on an old core without deleteSession', async () => {
      const { routes } = await mount({ supported: false })
      const route = routes.find(entry => entry.path === DELETE_SESSION_CAPABILITY_PATH)!
      const recorded = await call(route, 'GET', undefined)
      expect(recorded.status).toBe(200)
      expect(JSON.parse(recorded.body)).toEqual({ supported: false })
    })

    it('rejects a non-GET method', async () => {
      const { routes } = await mount()
      const route = routes.find(entry => entry.path === DELETE_SESSION_CAPABILITY_PATH)!
      const recorded = await call(route, 'POST', undefined)
      expect(recorded.status).toBe(405)
      expect(JSON.parse(recorded.body).code).toBe('method-not-allowed')
    })

    it('answers the trust fence before the method check', async () => {
      const { routes } = await mount({ rejection: 401 })
      const route = routes.find(entry => entry.path === DELETE_SESSION_CAPABILITY_PATH)!
      const recorded = await call(route, 'GET', undefined)
      expect(recorded.status).toBe(401)
      expect(recorded.body).toBe('')
    })

    it('refuses a non-owner peer before answering the probe', async () => {
      const { routes } = await mount({ principalKind: 'remote' })
      const route = routes.find(entry => entry.path === DELETE_SESSION_CAPABILITY_PATH)!
      const recorded = await call(route, 'GET', undefined)
      expect(recorded.status).toBe(403)
      expect(recorded.body).toBe('')
    })
  })

  describe('delete endpoint', () => {
    it('deletes a session on a supported core', async () => {
      const seen: { sessionId?: string; options?: { stopActivity?: boolean } | undefined } = {}
      const deleteSession = vi.fn(async (sessionId: string, options?: { stopActivity?: boolean }) => {
        seen.sessionId = sessionId
        seen.options = options
      })
      const { routes } = await mount({ deleteSession })
      const route = routes.find(entry => entry.path === DELETE_SESSION_PATH)!
      const recorded = await call(
        route, 'POST', JSON.stringify({ sessionId: VALID_SESSION_ID, stopActivity: true }),
        { 'content-type': 'application/json' },
      )
      expect(recorded.status).toBe(200)
      expect(JSON.parse(recorded.body)).toEqual({ deleted: true })
      expect(seen.sessionId).toBe(VALID_SESSION_ID)
      expect(seen.options).toEqual({ stopActivity: true })
    })

    it('omits stopActivity when the request does not ask to stop', async () => {
      const seen: { options?: { stopActivity?: boolean } | undefined } = {}
      const deleteSession = vi.fn(async (_sessionId: string, options?: { stopActivity?: boolean }) => {
        seen.options = options
      })
      const { routes } = await mount({ deleteSession })
      const route = routes.find(entry => entry.path === DELETE_SESSION_PATH)!
      const recorded = await call(
        route, 'POST', JSON.stringify({ sessionId: VALID_SESSION_ID }),
        { 'content-type': 'application/json' },
      )
      expect(recorded.status).toBe(200)
      expect(seen.options).toEqual({})
    })

    it('rejects a non-POST method', async () => {
      const { routes } = await mount()
      const route = routes.find(entry => entry.path === DELETE_SESSION_PATH)!
      const recorded = await call(route, 'GET', undefined, { 'content-type': 'application/json' })
      expect(recorded.status).toBe(405)
      expect(JSON.parse(recorded.body).code).toBe('method-not-allowed')
    })

    it('rejects a non-JSON content type', async () => {
      const { routes } = await mount()
      const route = routes.find(entry => entry.path === DELETE_SESSION_PATH)!
      const recorded = await call(route, 'POST', 'sessionId=abc', { 'content-type': 'text/plain' })
      expect(recorded.status).toBe(415)
      expect(JSON.parse(recorded.body).code).toBe('unsupported-media-type')
    })

    it('rejects an oversized body', async () => {
      const { routes } = await mount()
      const route = routes.find(entry => entry.path === DELETE_SESSION_PATH)!
      const oversized = JSON.stringify({ sessionId: VALID_SESSION_ID, padding: 'x'.repeat(110_000) })
      const recorded = await call(route, 'POST', oversized, { 'content-type': 'application/json' })
      expect(recorded.status).toBe(413)
      expect(JSON.parse(recorded.body).code).toBe('payload-too-large')
    })

    it('rejects an empty body as an unparseable payload', async () => {
      const { routes } = await mount()
      const route = routes.find(entry => entry.path === DELETE_SESSION_PATH)!
      const recorded = await call(route, 'POST', '', { 'content-type': 'application/json' })
      expect(recorded.status).toBe(400)
      expect(JSON.parse(recorded.body).code).toBe('bad-request')
    })

    it('rejects invalid JSON', async () => {
      const { routes } = await mount()
      const route = routes.find(entry => entry.path === DELETE_SESSION_PATH)!
      const recorded = await call(route, 'POST', '{not json', { 'content-type': 'application/json' })
      expect(recorded.status).toBe(400)
      expect(JSON.parse(recorded.body).code).toBe('bad-request')
    })

    it('rejects a non-object JSON body', async () => {
      const { routes } = await mount()
      const route = routes.find(entry => entry.path === DELETE_SESSION_PATH)!
      const recorded = await call(route, 'POST', JSON.stringify('a string'), { 'content-type': 'application/json' })
      expect(recorded.status).toBe(400)
      expect(JSON.parse(recorded.body).code).toBe('bad-request')
    })

    it('rejects a JSON array body', async () => {
      const { routes } = await mount()
      const route = routes.find(entry => entry.path === DELETE_SESSION_PATH)!
      const recorded = await call(route, 'POST', JSON.stringify([VALID_SESSION_ID]), { 'content-type': 'application/json' })
      expect(recorded.status).toBe(400)
      expect(JSON.parse(recorded.body).code).toBe('bad-request')
    })

    it('rejects a missing session id', async () => {
      const { routes } = await mount()
      const route = routes.find(entry => entry.path === DELETE_SESSION_PATH)!
      const recorded = await call(route, 'POST', JSON.stringify({}), { 'content-type': 'application/json' })
      expect(recorded.status).toBe(400)
      expect(JSON.parse(recorded.body)).toMatchObject({ code: 'session-id-invalid', sessionId: '' })
    })

    it('rejects a malformed session id', async () => {
      const { routes } = await mount()
      const route = routes.find(entry => entry.path === DELETE_SESSION_PATH)!
      const recorded = await call(
        route, 'POST', JSON.stringify({ sessionId: 'not-a-session-id' }),
        { 'content-type': 'application/json' },
      )
      expect(recorded.status).toBe(400)
      expect(JSON.parse(recorded.body).code).toBe('session-id-invalid')
    })

    it('answers 501 on a core without deleteSession', async () => {
      const { routes } = await mount({ supported: false })
      const route = routes.find(entry => entry.path === DELETE_SESSION_PATH)!
      const recorded = await call(
        route, 'POST', JSON.stringify({ sessionId: VALID_SESSION_ID }),
        { 'content-type': 'application/json' },
      )
      expect(recorded.status).toBe(501)
      expect(JSON.parse(recorded.body).code).toBe('unsupported')
    })

    it('maps an invalid-session-id core error to 400', async () => {
      const error = new Error('cannot delete session: not a canonical session id')
      error.name = 'WorkspaceSessionIdInvalidError'
      ;(error as { sessionId?: string }).sessionId = 'session-bad'
      const deleteSession = vi.fn(async () => { throw error })
      const { routes } = await mount({ deleteSession })
      const route = routes.find(entry => entry.path === DELETE_SESSION_PATH)!
      const recorded = await call(
        route, 'POST', JSON.stringify({ sessionId: VALID_SESSION_ID }),
        { 'content-type': 'application/json' },
      )
      expect(recorded.status).toBe(400)
      expect(JSON.parse(recorded.body)).toMatchObject({ code: 'session-id-invalid', sessionId: 'session-bad' })
    })

    it('maps an unknown-session core error to 404', async () => {
      const error = new Error('cannot delete session: no such session')
      error.name = 'WorkspaceUnknownSessionError'
      const deleteSession = vi.fn(async () => { throw error })
      const { routes } = await mount({ deleteSession })
      const route = routes.find(entry => entry.path === DELETE_SESSION_PATH)!
      const recorded = await call(
        route, 'POST', JSON.stringify({ sessionId: VALID_SESSION_ID }),
        { 'content-type': 'application/json' },
      )
      expect(recorded.status).toBe(404)
      expect(JSON.parse(recorded.body)).toMatchObject({ code: 'not-found', sessionId: VALID_SESSION_ID })
    })

    it('refuses a cross-user id: the owner of one instance cannot delete another user\'s session', async () => {
      // The caller is admitted as the owner of THIS instance, but names a
      // session that belongs to another user. That id is unknown in this
      // instance's registry, so the core refuses it as an unknown session and
      // the route answers 404 — no deletion is attempted.
      const FOREIGN_SESSION_ID = 'session-fedcba98-7654-4321-abcd-ef0123456789'
      const deleteSession = vi.fn(async () => {
        throw Object.assign(new Error('cannot delete session: no such session'), { name: 'WorkspaceUnknownSessionError' })
      })
      const { routes } = await mount({ deleteSession })
      const route = routes.find(entry => entry.path === DELETE_SESSION_PATH)!
      const recorded = await call(
        route, 'POST', JSON.stringify({ sessionId: FOREIGN_SESSION_ID }),
        { 'content-type': 'application/json' },
      )
      expect(recorded.status).toBe(404)
      expect(JSON.parse(recorded.body)).toMatchObject({ code: 'not-found', sessionId: FOREIGN_SESSION_ID })
      expect(deleteSession).toHaveBeenCalledWith(FOREIGN_SESSION_ID, {})
    })

    it('maps an active-session core error to 409 with the activity list', async () => {
      const error = new Error('cannot delete session: the session is active (turn, subagent)')
      error.name = 'WorkspaceActiveSessionError'
      ;(error as { activity?: unknown[] }).activity = [
        { kind: 'turn' },
        { kind: 'subagent', items: [{ id: 'sub-1', label: 'Explore' }, { id: 'sub-2' }] },
      ]
      const deleteSession = vi.fn(async () => { throw error })
      const { routes } = await mount({ deleteSession })
      const route = routes.find(entry => entry.path === DELETE_SESSION_PATH)!
      const recorded = await call(
        route, 'POST', JSON.stringify({ sessionId: VALID_SESSION_ID }),
        { 'content-type': 'application/json' },
      )
      expect(recorded.status).toBe(409)
      expect(JSON.parse(recorded.body)).toMatchObject({
        code: 'session-active',
        sessionId: VALID_SESSION_ID,
        activity: [{ kind: 'turn' }, { kind: 'subagent', names: ['Explore', 'sub-2'] }],
      })
    })

    it('maps an invalid-session-id core error without its own sessionId to the requested id', async () => {
      const error = new Error('cannot delete session: not a canonical session id')
      error.name = 'WorkspaceSessionIdInvalidError'
      const deleteSession = vi.fn(async () => { throw error })
      const { routes } = await mount({ deleteSession })
      const route = routes.find(entry => entry.path === DELETE_SESSION_PATH)!
      const recorded = await call(
        route, 'POST', JSON.stringify({ sessionId: VALID_SESSION_ID }),
        { 'content-type': 'application/json' },
      )
      expect(recorded.status).toBe(400)
      expect(JSON.parse(recorded.body)).toMatchObject({ code: 'session-id-invalid', sessionId: VALID_SESSION_ID })
    })

    it('maps an active-session core error without an activity list to an empty list', async () => {
      const error = new Error('cannot delete session: the session is active')
      error.name = 'WorkspaceActiveSessionError'
      const deleteSession = vi.fn(async () => { throw error })
      const { routes } = await mount({ deleteSession })
      const route = routes.find(entry => entry.path === DELETE_SESSION_PATH)!
      const recorded = await call(
        route, 'POST', JSON.stringify({ sessionId: VALID_SESSION_ID }),
        { 'content-type': 'application/json' },
      )
      expect(recorded.status).toBe(409)
      expect(JSON.parse(recorded.body)).toMatchObject({ code: 'session-active', sessionId: VALID_SESSION_ID, activity: [] })
    })

    it('falls back to an internal error for a non-Error throw', async () => {
      const deleteSession = vi.fn(async () => { throw 'boom' })
      const { routes } = await mount({ deleteSession })
      const route = routes.find(entry => entry.path === DELETE_SESSION_PATH)!
      const recorded = await call(
        route, 'POST', JSON.stringify({ sessionId: VALID_SESSION_ID }),
        { 'content-type': 'application/json' },
      )
      expect(recorded.status).toBe(500)
      expect(JSON.parse(recorded.body)).toMatchObject({ code: 'internal', message: 'boom' })
    })

    it('answers the trust fence before any body validation', async () => {
      const { routes } = await mount({ rejection: 403 })
      const route = routes.find(entry => entry.path === DELETE_SESSION_PATH)!
      const recorded = await call(
        route, 'POST', JSON.stringify({ sessionId: VALID_SESSION_ID }),
        { 'content-type': 'application/json' },
      )
      expect(recorded.status).toBe(403)
      expect(recorded.body).toBe('')
    })

    it('refuses a non-owner peer before touching the registry', async () => {
      // A remote authority holding a grant is admitted by the fence but is not
      // the instance owner; the route refuses it with 403 and never reaches the
      // core delete, mirroring the client-side useSessionAccess gate.
      const deleteSession = vi.fn(async () => {})
      const { routes } = await mount({ principalKind: 'remote', deleteSession })
      const route = routes.find(entry => entry.path === DELETE_SESSION_PATH)!
      const recorded = await call(
        route, 'POST', JSON.stringify({ sessionId: VALID_SESSION_ID }),
        { 'content-type': 'application/json' },
      )
      expect(recorded.status).toBe(403)
      expect(recorded.body).toBe('')
      expect(deleteSession).not.toHaveBeenCalled()
    })
  })
})

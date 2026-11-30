import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import { apply, createAgentiaHandlers } from '../src/index.ts'
import { defaultPolicy } from '../src/policy.ts'

let home: string

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), 'agentia-api-'))
})

afterEach(async () => {
  await rm(home, { recursive: true, force: true })
})

function mockRes(): { res: ServerResponse; status: number; body(): unknown } {
  const state = { status: 0, payload: '' }
  const res = {
    writeHead(status: number, _headers: Record<string, string | number>): void {
      state.status = status
    },
    end(payload?: string): void {
      if (payload !== undefined) state.payload = payload
    },
  } as unknown as ServerResponse
  return {
    res,
    get status() {
      return state.status
    },
    body: () => JSON.parse(state.payload),
  }
}

function mockReq(method: string, body: unknown = undefined, headers: Record<string, string> = {}): IncomingMessage {
  const payload = body === undefined ? undefined : Buffer.from(JSON.stringify(body))
  const req = {
    method,
    headers,
    [Symbol.asyncIterator]: async function* () {
      if (payload !== undefined) yield payload
    },
  }
  return req as unknown as IncomingMessage
}

const shareRequest = (overrides: Record<string, unknown> = {}) => ({
  requestId: 'req-1',
  source: 'session-share',
  target: { type: 'session', id: 'sess-1', title: 'Weekly sync' },
  recipient: { sub: 'user-a' },
  permission: 'view',
  requestedAt: '2026-11-30T00:00:00Z',
  ...overrides,
})

describe('createAgentiaHandlers', () => {
  it('serves the audit log on GET and rejects other methods', async () => {
    const handlers = createAgentiaHandlers({ home })
    const get = mockRes()
    await handlers.log(mockReq('GET'), get.res)
    expect(get.status).toBe(200)
    expect(get.body()).toEqual({ events: [] })

    const post = mockRes()
    await handlers.log(mockReq('POST'), post.res)
    expect(post.status).toBe(405)
  })

  it('serves the pending queue on GET and rejects other methods', async () => {
    const handlers = createAgentiaHandlers({ home })
    const get = mockRes()
    await handlers.pending(mockReq('GET'), get.res)
    expect(get.status).toBe(200)
    expect(get.body()).toEqual({ requests: [] })

    const put = mockRes()
    await handlers.pending(mockReq('PUT', {}), put.res)
    expect(put.status).toBe(405)
  })

  it('rejects an invalid share request', async () => {
    const handlers = createAgentiaHandlers({ home })
    const out = mockRes()
    await handlers.request(mockReq('POST', { requestId: '' }), out.res)
    expect(out.status).toBe(400)
  })

  it('queues a pending request, audits it, and reports the decision', async () => {
    const handlers = createAgentiaHandlers({ home })
    const out = mockRes()
    await handlers.request(mockReq('POST', shareRequest()), out.res)
    expect(out.status).toBe(200)
    expect(out.body()).toEqual({ decision: { status: 'pending', reasons: ['consent-required'] } })

    const pending = JSON.parse(await readFile(join(home, 'pending.json'), 'utf8')) as { requestId: string }[]
    expect(pending.map(r => r.requestId)).toEqual(['req-1'])

    const logRaw = await readFile(join(home, 'shares.jsonl'), 'utf8')
    const events = logRaw.trim().split('\n').map(line => JSON.parse(line) as { event: string })
    expect(events.map(e => e.event)).toEqual(['share-requested'])
  })

  it('does not duplicate the same requestId in the queue', async () => {
    const handlers = createAgentiaHandlers({ home })
    const first = mockRes()
    await handlers.request(mockReq('POST', shareRequest()), first.res)
    const second = mockRes()
    await handlers.request(mockReq('POST', shareRequest()), second.res)
    const pending = JSON.parse(await readFile(join(home, 'pending.json'), 'utf8')) as { requestId: string }[]
    expect(pending).toHaveLength(1)
  })

  it('denies an over-permission request without queuing', async () => {
    await writeFile(join(home, 'policy.json'), JSON.stringify({ ...defaultPolicy(), maxPermission: 'view' }))
    const handlers = createAgentiaHandlers({ home })
    const out = mockRes()
    await handlers.request(mockReq('POST', shareRequest({ permission: 'edit' })), out.res)
    expect(out.status).toBe(200)
    expect(out.body()).toEqual({ decision: { status: 'deny', reasons: ['permission-exceeds-max'] } })
  })

  it('answers 404 for a decision on an unknown request', async () => {
    const handlers = createAgentiaHandlers({ home })
    const out = mockRes()
    await handlers.decide(mockReq('POST', { requestId: 'nope', decision: 'allow' }), out.res)
    expect(out.status).toBe(404)
  })

  it('rejects an invalid decision body', async () => {
    const handlers = createAgentiaHandlers({ home })
    const out = mockRes()
    await handlers.decide(mockReq('POST', { requestId: 'req-1', decision: 'maybe' }), out.res)
    expect(out.status).toBe(400)
  })

  it('records an allow decision, empties the queue, and logs grant', async () => {
    const handlers = createAgentiaHandlers({ home })
    await handlers.request(mockReq('POST', shareRequest()), mockRes().res)
    const out = mockRes()
    await handlers.decide(mockReq('POST', { requestId: 'req-1', decision: 'allow', actor: 'su1@vr2.in' }), out.res)
    expect(out.status).toBe(200)

    const pending = JSON.parse(await readFile(join(home, 'pending.json'), 'utf8')) as unknown[]
    expect(pending).toEqual([])
    const events = (await readFile(join(home, 'shares.jsonl'), 'utf8'))
      .trim().split('\n').map(line => (JSON.parse(line) as { event: string; actor?: string }).event)
    expect(events).toEqual(['share-requested', 'share-decided', 'share-granted'])
    const decided = JSON.parse((await readFile(join(home, 'shares.jsonl'), 'utf8')).trim().split('\n')[1]) as { actor: string }
    expect(decided.actor).toBe('su1@vr2.in')
  })

  it('records a deny decision without a grant event', async () => {
    const handlers = createAgentiaHandlers({ home })
    await handlers.request(mockReq('POST', shareRequest()), mockRes().res)
    const out = mockRes()
    await handlers.decide(mockReq('POST', { requestId: 'req-1', decision: 'deny' }), out.res)
    expect(out.status).toBe(200)
    const events = (await readFile(join(home, 'shares.jsonl'), 'utf8'))
      .trim().split('\n').map(line => (JSON.parse(line) as { event: string }).event)
    expect(events).toEqual(['share-requested', 'share-decided'])
  })

  it('reads the default policy when none is stored', async () => {
    const handlers = createAgentiaHandlers({ home })
    const out = mockRes()
    await handlers.policy(mockReq('GET'), out.res)
    expect(out.status).toBe(200)
    const { policy } = out.body() as { policy: unknown }
    expect(policy).toEqual(defaultPolicy())
  })

  it('falls back to the default policy for a corrupt policy file', async () => {
    await writeFile(join(home, 'policy.json'), 'not json')
    const handlers = createAgentiaHandlers({ home })
    const out = mockRes()
    await handlers.policy(mockReq('GET'), out.res)
    const { policy } = out.body() as { policy: unknown }
    expect(policy).toEqual(defaultPolicy())
  })

  it('persists a valid policy update and logs it with the acting identity', async () => {
    const handlers = createAgentiaHandlers({ home })
    const stored = { requireConsent: false, logAll: true, maxPermission: 'edit', allowedRecipients: null, deniedRecipients: [], piiPatterns: [] }
    const out = mockRes()
    await handlers.policy(mockReq('PUT', stored, { 'x-agentia-actor': 'su1@vr2.in' }), out.res)
    expect(out.status).toBe(200)

    const persisted = JSON.parse(await readFile(join(home, 'policy.json'), 'utf8')) as unknown
    expect(persisted).toEqual(stored)
    const events = (await readFile(join(home, 'shares.jsonl'), 'utf8'))
      .trim().split('\n').map(line => JSON.parse(line) as { event: string; actor?: string })
    expect(events.at(-1)).toMatchObject({ event: 'policy-updated', actor: 'su1@vr2.in' })
  })

  it('rejects an invalid policy update', async () => {
    const handlers = createAgentiaHandlers({ home })
    const out = mockRes()
    await handlers.policy(mockReq('PUT', { requireConsent: 'yes' }), out.res)
    expect(out.status).toBe(400)
  })

  it('rejects methods other than GET and PUT on the policy route', async () => {
    const handlers = createAgentiaHandlers({ home })
    const out = mockRes()
    await handlers.policy(mockReq('DELETE'), out.res)
    expect(out.status).toBe(405)
  })

  it('rejects an over-limit request body', async () => {
    const handlers = createAgentiaHandlers({ home })
    const big = Buffer.alloc(102_401, 97)
    const req = {
      method: 'POST',
      headers: {},
      [Symbol.asyncIterator]: async function* () {
        yield big
      },
    } as unknown as IncomingMessage
    const out = mockRes()
    await handlers.request(req, out.res)
    expect(out.status).toBe(400)
  })
})

describe('apply', () => {
  it('registers the five routes as effects on the web server', async () => {
    const registered: { path: string }[] = []
    const effects: (() => unknown)[] = []
    const ctx = {
      effect(setup: () => unknown, _label: string): void {
        // Cordis runs the setup synchronously when the fiber starts; the
        // returned disposer is what the effect hands back.
        effects.push(setup())
      },
      webServer: {
        register(spec: { kind: string; path: string; handler: unknown }): () => void {
          registered.push({ path: spec.path })
          return () => undefined
        },
      },
    } as unknown as Context
    process.env.AGENTIA_HOME = home
    try {
      apply(ctx)
      expect(registered.map(r => r.path).sort()).toEqual([
        '/api/agentia/decide',
        '/api/agentia/log',
        '/api/agentia/pending',
        '/api/agentia/policy',
        '/api/agentia/request',
      ])
      for (const dispose of effects) dispose()
    } finally {
      delete process.env.AGENTIA_HOME
    }
  })
})

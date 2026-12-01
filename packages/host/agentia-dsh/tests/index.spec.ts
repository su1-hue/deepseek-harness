import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import { apply, createAgentiaHandlers, readJsonBody } from '../src/index.ts'
import { defaultPolicy } from '../src/policy.ts'
import { agentiaHome } from '../src/paths.ts'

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
    body: () => JSON.parse(state.payload) as unknown,
  }
}

function mockReq(method: string, body?: unknown, headers: Record<string, string> = {}): IncomingMessage {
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
    const decided = JSON.parse((await readFile(join(home, 'shares.jsonl'), 'utf8')).trim().split('\n')[1]!) as { actor: string }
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
    const stored = { ...defaultPolicy(), requireConsent: false, maxPermission: 'edit' }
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

  it('serves the default per-app state on GET apps', async () => {
    const handlers = createAgentiaHandlers({ home })
    const get = mockRes()
    await handlers.apps(mockReq('GET'), get.res)
    expect(get.status).toBe(200)
    expect(get.body()).toEqual({ apps: defaultPolicy().apps })

    const post = mockRes()
    await handlers.apps(mockReq('POST', {}), post.res)
    expect(post.status).toBe(405)
  })

  it('migrates a stored v1 policy to v2 on the apps route', async () => {
    const v1 = { requireConsent: false, logAll: true, maxPermission: 'view', allowedRecipients: null, deniedRecipients: [], piiPatterns: [] }
    await writeFile(join(home, 'policy.json'), JSON.stringify(v1))
    const handlers = createAgentiaHandlers({ home })
    const out = mockRes()
    await handlers.apps(mockReq('GET'), out.res)
    const { apps } = out.body() as { apps: Record<string, { level: number; status: string }> }
    expect(apps.gmail!.level).toBe(1)
    expect(apps.salesforce!.status).toBe('off')
  })

  it('sets a connected app level, persists it, and audits it', async () => {
    const handlers = createAgentiaHandlers({ home })
    const out = mockRes()
    await handlers.setAppLevel(mockReq('POST', { id: 'gmail', level: 3 }, { 'x-agentia-actor': 'su1@vr2.in' }), out.res)
    expect(out.status).toBe(200)
    const { apps } = out.body() as { apps: Record<string, { level: number }> }
    expect(apps.gmail!.level).toBe(3)

    const persisted = JSON.parse(await readFile(join(home, 'policy.json'), 'utf8')) as { apps: Record<string, { level: number }> }
    expect(persisted.apps.gmail!.level).toBe(3)
    const events = (await readFile(join(home, 'shares.jsonl'), 'utf8'))
      .trim().split('\n').map(line => JSON.parse(line) as { event: string; appId?: string; actor?: string })
    expect(events.at(-1)).toMatchObject({ event: 'app-level-changed', appId: 'gmail', actor: 'su1@vr2.in' })
  })

  it('refuses a level change on an unknown or not-connected app', async () => {
    const handlers = createAgentiaHandlers({ home })
    const unknown = mockRes()
    await handlers.setAppLevel(mockReq('POST', { id: 'nope', level: 1 }), unknown.res)
    expect(unknown.status).toBe(400)

    const off = mockRes()
    await handlers.setAppLevel(mockReq('POST', { id: 'salesforce', level: 2 }), off.res)
    expect(off.status).toBe(409)
  })

  it('rejects an invalid level body', async () => {
    const handlers = createAgentiaHandlers({ home })
    const out = mockRes()
    await handlers.setAppLevel(mockReq('POST', { id: 'gmail', level: 9 }), out.res)
    expect(out.status).toBe(400)
  })

  it('adds a custom OAuth app, then refuses a duplicate', async () => {
    const handlers = createAgentiaHandlers({ home })
    const out = mockRes()
    await handlers.addApp(mockReq('POST', { id: 'hubspot', name: 'Hubspot' }, { 'x-agentia-actor': 'su1@vr2.in' }), out.res)
    expect(out.status).toBe(200)
    const { apps } = out.body() as { apps: Record<string, unknown> }
    expect(apps.hubspot).toEqual({ id: 'hubspot', name: 'Hubspot', status: 'off', source: 'oauth', level: 0 })

    const dup = mockRes()
    await handlers.addApp(mockReq('POST', { id: 'hubspot', name: 'Hubspot' }), dup.res)
    expect(dup.status).toBe(409)

    const bad = mockRes()
    await handlers.addApp(mockReq('POST', { id: 'UPPER Case', name: 'x' }), bad.res)
    expect(bad.status).toBe(400)

    const events = (await readFile(join(home, 'shares.jsonl'), 'utf8'))
      .trim().split('\n').map(line => JSON.parse(line) as { event: string; appId?: string })
    expect(events.at(-1)).toMatchObject({ event: 'app-added', appId: 'hubspot' })
  })

  it('starts a connection for an off app and audits it', async () => {
    const handlers = createAgentiaHandlers({ home })
    const out = mockRes()
    await handlers.connectApp(mockReq('POST', { id: 'salesforce' }, { 'x-agentia-actor': 'su1@vr2.in' }), out.res)
    expect(out.status).toBe(200)
    const { apps } = out.body() as { apps: Record<string, { status: string }> }
    expect(apps.salesforce!.status).toBe('connecting')

    const persisted = JSON.parse(await readFile(join(home, 'policy.json'), 'utf8')) as { apps: Record<string, { status: string }> }
    expect(persisted.apps.salesforce!.status).toBe('connecting')

    const again = mockRes()
    await handlers.connectApp(mockReq('POST', { id: 'salesforce' }), again.res)
    expect(again.status).toBe(409)

    const connected = mockRes()
    await handlers.connectApp(mockReq('POST', { id: 'gmail' }), connected.res)
    expect(connected.status).toBe(409)

    const unknown = mockRes()
    await handlers.connectApp(mockReq('POST', { id: 'nope' }), unknown.res)
    expect(unknown.status).toBe(400)

    const invalid = mockRes()
    await handlers.connectApp(mockReq('POST', {}), invalid.res)
    expect(invalid.status).toBe(400)

    const events = (await readFile(join(home, 'shares.jsonl'), 'utf8'))
      .trim().split('\n').map(line => JSON.parse(line) as { event: string; appId?: string; actor?: string })
    expect(events.at(-1)).toMatchObject({ event: 'app-connect-started', appId: 'salesforce', actor: 'su1@vr2.in' })
  })

  it('rejects a share request submitted with a non-POST method', async () => {
    const handlers = createAgentiaHandlers({ home })
    const out = mockRes()
    await handlers.request(mockReq('GET'), out.res)
    expect(out.status).toBe(405)
  })

  it('keeps the first value of a repeated actor header', async () => {
    const handlers = createAgentiaHandlers({ home })
    const queued = mockRes()
    await handlers.request(mockReq('POST', shareRequest()), queued.res)
    expect(queued.status).toBe(200)

    const headers = { 'x-agentia-actor': ['first@vr2.in', 'second@vr2.in'] } as unknown as Record<string, string>
    const out = mockRes()
    await handlers.decide(mockReq('POST', { requestId: 'req-1', decision: 'allow' }, headers), out.res)
    expect(out.status).toBe(200)

    const logRaw = await readFile(join(home, 'shares.jsonl'), 'utf8')
    const events = logRaw.trim().split('\n').map(line => JSON.parse(line) as { event: string; actor?: string })
    expect(events.find(e => e.event === 'share-decided')).toMatchObject({ actor: 'first@vr2.in' })
  })

  it('rejects non-POST methods on the consent and app routes', async () => {
    const handlers = createAgentiaHandlers({ home })
    for (const method of ['GET', 'PUT']) {
      const decide = mockRes()
      await handlers.decide(mockReq(method), decide.res)
      expect(decide.status).toBe(405)

      const level = mockRes()
      await handlers.setAppLevel(mockReq(method), level.res)
      expect(level.status).toBe(405)

      const add = mockRes()
      await handlers.addApp(mockReq(method), add.res)
      expect(add.status).toBe(405)

      const connect = mockRes()
      await handlers.connectApp(mockReq(method), connect.res)
      expect(connect.status).toBe(405)
    }
  })

  it('rejects a non-GET apps listing', async () => {
    const handlers = createAgentiaHandlers({ home })
    const out = mockRes()
    await handlers.apps(mockReq('POST'), out.res)
    expect(out.status).toBe(405)
  })

  it('logs a null title when the target has none and skips logging when logAll is off', async () => {
    const handlers = createAgentiaHandlers({ home })

    const out = mockRes()
    await handlers.request(mockReq('POST', shareRequest({ target: { type: 'file', id: 'f-1' } })), out.res)
    expect(out.status).toBe(200)
    let logRaw = await readFile(join(home, 'shares.jsonl'), 'utf8')
    let events = logRaw
      .trim()
      .split('\n')
      .map(line => JSON.parse(line) as { event: string; targetTitle?: string | null })
    expect(events.find(e => e.event === 'share-requested')?.targetTitle).toBeNull()

    const read = mockRes()
    await handlers.policy(mockReq('GET'), read.res)
    const { policy } = read.body() as { policy: { logAll: boolean } }
    const updated = mockRes()
    await handlers.policy(mockReq('PUT', { ...policy, logAll: false }), updated.res)
    expect(updated.status).toBe(200)

    const again = mockRes()
    await handlers.request(mockReq('POST', shareRequest()), again.res)
    expect(again.status).toBe(200)
    logRaw = await readFile(join(home, 'shares.jsonl'), 'utf8')
    events = logRaw.trim().split('\n').map(line => JSON.parse(line) as { event: string })
    expect(events.filter(e => e.event === 'share-requested')).toHaveLength(1)
  })
})

describe('readJsonBody', () => {
  it('parses a JSON body', async () => {
    await expect(readJsonBody(mockReq('POST', { a: 1 }))).resolves.toEqual({ a: 1 })
  })

  it('returns null for an empty body', async () => {
    await expect(readJsonBody(mockReq('POST'))).resolves.toBeNull()
  })

  it('returns null for a body that is not JSON', async () => {
    const req = {
      method: 'POST',
      headers: {},
      [Symbol.asyncIterator]: async function* () {
        yield Buffer.from('not json')
      },
    } as unknown as IncomingMessage
    await expect(readJsonBody(req)).resolves.toBeNull()
  })
})

describe('agentiaHome', () => {
  it('falls back to ~/.dsh-agentia when AGENTIA_HOME is unset', () => {
    delete process.env.AGENTIA_HOME
    try {
      expect(agentiaHome()).toBe(join(homedir(), '.dsh-agentia'))
    } finally {
      process.env.AGENTIA_HOME = home
    }
  })
})

describe('apply', () => {
  it('registers the eight routes as effects on the web server', async () => {
    const registered: { path: string }[] = []
    const effects: (() => unknown)[] = []
    const ctx = {
      effect(setup: () => (() => unknown), _label: string): void {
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
        '/api/agentia/apps',
        '/api/agentia/apps/add',
        '/api/agentia/apps/connect',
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

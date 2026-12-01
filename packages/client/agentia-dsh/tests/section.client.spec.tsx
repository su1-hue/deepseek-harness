// @vitest-environment jsdom
/** The Agentia section: access panel (v2 levels), pending queue decisions, audit table, policy save. */

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { Mock } from 'vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AgentiaSection } from '../src/client/AgentiaSection.tsx'
import type { AgentiaSectionProps } from '../src/client/AgentiaSection.tsx'
import { en, type AgentiaKey } from '../src/client/locales.ts'
import type {
  AgentiaApp,
  AgentiaEvent,
  AgentiaPendingRequest,
  AgentiaPolicy,
} from '../src/client/api.ts'

afterEach(() => {
  cleanup()
  delete (window as { __DSH_SSO__?: unknown }).__DSH_SSO__
})

const t = (key: AgentiaKey) => en[key]

/** One queued request fixture. */
const request: AgentiaPendingRequest = {
  requestId: 'req-1',
  source: 'drive-export',
  target: { type: 'file', title: 'parts.csv' },
  recipient: { sub: 'u@vr2.in', name: 'User One' },
  permission: 'view',
  requestedAt: '2026-11-29T21:00:00Z',
  payloadSummary: '3470 rows',
}

/** One audit line fixture. */
const event: AgentiaEvent = {
  ts: '2026-11-29T21:00:01Z',
  event: 'share-requested',
  requestId: 'req-1',
}

/** The default app-state fixture (concept summary: drafts / read-only / off / not connected). */
const apps: Record<string, AgentiaApp> = {
  gmail: { id: 'gmail', status: 'connected', source: 'harness', level: 2 },
  drive: { id: 'drive', status: 'connected', source: 'harness', level: 1 },
  chat: { id: 'chat', status: 'connected', source: 'harness', level: 0 },
  salesforce: { id: 'salesforce', status: 'off', source: 'oauth', level: 0 },
}

/** The default policy fixture (v2: per-app state is part of the policy). */
const policy: AgentiaPolicy = {
  requireConsent: true,
  logAll: true,
  maxPermission: 'view',
  allowedRecipients: null,
  deniedRecipients: [],
  piiPatterns: ['sk_test_'],
  apps,
}

interface ApiState {
  queue: AgentiaPendingRequest[]
  events: AgentiaEvent[]
  active: Record<string, unknown>
  apps: Record<string, AgentiaApp>
  decided: Array<{ requestId: string; decision: 'allow' | 'deny' }>
  saved: Record<string, unknown>[]
  appCalls: Array<{ route: 'level' | 'add' | 'connect'; body: Record<string, unknown> }>
  fail: { decide?: boolean; policy?: boolean; level?: boolean; add?: boolean; connect?: boolean }
}

/** Stub the agentia API surface over a mutable state object. */
function stubApi(state: ApiState): Mock {
  const fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const body = init?.body === undefined ? undefined : (JSON.parse(init.body as string) as Record<string, unknown>)
    const json = (data: unknown) => new Response(JSON.stringify(data), { status: 200, headers: { 'content-type': 'application/json' } })
    if (input === '/api/agentia/pending' && method === 'GET') return json({ requests: state.queue })
    if (input === '/api/agentia/log' && method === 'GET') return json({ events: state.events })
    if (input === '/api/agentia/policy' && method === 'GET') return json({ policy: state.active })
    if (input === '/api/agentia/apps' && method === 'GET') return json({ apps: state.apps })
    if (input === '/api/agentia/decide' && method === 'POST') {
      if (body === undefined) return new Response('missing body', { status: 400 })
      if (state.fail.decide) return new Response('boom', { status: 500 })
      state.decided.push(body as { requestId: string; decision: 'allow' | 'deny' })
      state.queue = state.queue.filter(row => row.requestId !== body.requestId)
      return json({ ok: true })
    }
    if (input === '/api/agentia/policy' && method === 'PUT') {
      if (body === undefined) return new Response('missing body', { status: 400 })
      if (state.fail.policy) return new Response('boom', { status: 500 })
      state.saved.push(body)
      state.active = body
      return json({ ok: true })
    }
    if (input === '/api/agentia/apps' && method === 'POST') {
      if (body === undefined) return new Response('missing body', { status: 400 })
      state.appCalls.push({ route: 'level', body })
      if (state.fail.level) return new Response('boom', { status: 500 })
      const app = state.apps[body.id as string]
      if (app === undefined || app.status !== 'connected') return new Response('no', { status: 409 })
      app.level = body.level as 0 | 1 | 2 | 3
      return json({ ok: true, apps: state.apps })
    }
    if (input === '/api/agentia/apps/add' && method === 'POST') {
      if (body === undefined) return new Response('missing body', { status: 400 })
      state.appCalls.push({ route: 'add', body })
      if (state.fail.add) return new Response('boom', { status: 500 })
      state.apps[body.id as string] = { id: body.id as string, name: body.name as string, status: 'off', source: 'oauth', level: 0 }
      return json({ ok: true, apps: state.apps })
    }
    if (input === '/api/agentia/apps/connect' && method === 'POST') {
      if (body === undefined) return new Response('missing body', { status: 400 })
      state.appCalls.push({ route: 'connect', body })
      if (state.fail.connect) return new Response('boom', { status: 500 })
      const app = state.apps[body.id as string]
      if (app === undefined || app.status !== 'off') return new Response('no', { status: 409 })
      app.status = 'connecting'
      return json({ ok: true, apps: state.apps })
    }
    return new Response('unknown route', { status: 404 })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function renderSection() {
  const props = { t } as AgentiaSectionProps
  return render(<AgentiaSection {...props} />)
}

function stateWith(appsState: Record<string, AgentiaApp> = apps): ApiState {
  const appsCopy = structuredClone(appsState)
  return {
    queue: [],
    events: [],
    active: { ...policy, apps: appsCopy },
    apps: appsCopy,
    decided: [],
    saved: [],
    appCalls: [],
    fail: {},
  }
}

describe('AgentiaSection — access panel (v2)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('shows the app rows, source tags and the live summary', async () => {
    stubApi(stateWith())
    renderSection()

    expect(await screen.findByRole('heading', { name: en.accessTitle })).toBeTruthy()
    expect(screen.getByText(en.accessSubtitle)).toBeTruthy()
    expect(screen.getByText('Gmail')).toBeTruthy()
    expect(screen.getByText('Drive')).toBeTruthy()
    expect(screen.getByText('Chat')).toBeTruthy()
    expect(screen.getAllByText(en.sourceHarness)).toHaveLength(3)
    expect(screen.getByText(en.sourceOAuth)).toBeTruthy()
    expect(screen.getByText(en.moreApps)).toBeTruthy()
    expect(screen.getByText(`${en.summaryNow}:`)).toBeTruthy()
    expect(screen.getByText(en.accessPerPerson)).toBeTruthy()
    expect(screen.getByText(/Gmail drafts — you approve sends/)).toBeTruthy()
    expect(screen.getByText(/Drive read-only/)).toBeTruthy()
    expect(screen.getByText(/Chat off/)).toBeTruthy()
    expect(screen.getByText(/Salesforce not connected/)).toBeTruthy()
  })

  it('renders the SSO user badge from the web shell', async () => {
    ;(window as { __DSH_SSO__?: unknown }).__DSH_SSO__ = { username: 'su1@vr2.in' }
    stubApi(stateWith())
    renderSection()
    expect(await screen.findByText('su1@vr2.in')).toBeTruthy()
    cleanup()

    ;(window as { __DSH_SSO__?: unknown }).__DSH_SSO__ = { sub: 'sso-sub' }
    stubApi(stateWith())
    renderSection()
    expect(await screen.findByText('sso-sub')).toBeTruthy()
    cleanup()

    stubApi(stateWith())
    renderSection()
    expect(await screen.findByRole('heading', { name: en.accessTitle })).toBeTruthy()
    expect(screen.queryByText('su1@vr2.in')).toBeNull()
  })

  it('falls back to the stored name, then the id, for custom apps', async () => {
    const custom = {
      ...apps,
      hubspot: { id: 'hubspot', name: 'Hubspot', status: 'connected' as const, source: 'oauth' as const, level: 1 as const },
      'crm-x': { id: 'crm-x', status: 'connected' as const, source: 'oauth' as const, level: 0 as const },
    }
    stubApi(stateWith(custom))
    renderSection()

    expect(await screen.findByText('Hubspot')).toBeTruthy()
    expect(screen.getByText('crm-x')).toBeTruthy()
  })

  it('sets a level through the segmented toggle and persists it', async () => {
    const state = stateWith()
    stubApi(state)
    renderSection()

    const row = (await screen.findByText('Gmail')).closest('li') as HTMLElement
    fireEvent.click(within(row).getByRole('button', { name: `3 ${en.levelWrite}` }))

    await vi.waitFor(() => {
      expect(state.appCalls).toEqual([{ route: 'level', body: { id: 'gmail', level: 3 } }])
    })
    expect(state.apps.gmail?.level).toBe(3)
    expect(await screen.findByText(en.levelSaved)).toBeTruthy()
  })

  it('starts a connection for an off app and shows the connecting strip', async () => {
    const state = stateWith()
    stubApi(state)
    renderSection()

    const row = (await screen.findByText('Salesforce')).closest('li') as HTMLElement
    fireEvent.click(within(row).getByRole('button', { name: en.connect }))

    await vi.waitFor(() => {
      expect(state.apps.salesforce?.status).toBe('connecting')
    })
    expect(await screen.findByText(/Connecting to/)).toBeTruthy()
    expect(screen.getByText(en.connectStarted)).toBeTruthy()
  })

  it('adds a custom OAuth app from the form, validating the id', async () => {
    const state = stateWith()
    stubApi(state)
    renderSection()

    fireEvent.click(await screen.findByText(en.addApp))
    const idInput = screen.getByPlaceholderText(en.addAppId)
    fireEvent.change(idInput, { target: { value: 'Bad ID' } })
    const submit = screen.getByRole('button', { name: en.addAppSubmit }) as HTMLButtonElement
    expect(submit.disabled).toBe(true)

    fireEvent.change(idInput, { target: { value: 'crm-9' } })
    fireEvent.change(screen.getByPlaceholderText(en.addAppName), { target: { value: 'CRM' } })
    fireEvent.click(screen.getByRole('button', { name: en.addAppSubmit }))

    await vi.waitFor(() => {
      expect(state.appCalls).toEqual([{ route: 'add', body: { id: 'crm-9', name: 'CRM' } }])
    })
    expect(state.apps['crm-9']).toEqual({ id: 'crm-9', name: 'CRM', status: 'off', source: 'oauth', level: 0 })
    expect(await screen.findByText('CRM')).toBeTruthy()
    expect(screen.getByText(en.addedApp)).toBeTruthy()
  })

  it('reports a failure when an app action is refused', async () => {
    const state = stateWith()
    state.fail = { level: true }
    stubApi(state)
    renderSection()

    const row = (await screen.findByText('Gmail')).closest('li') as HTMLElement
    fireEvent.click(within(row).getByRole('button', { name: `0 ${en.levelOff}` }))

    expect(await screen.findByText(en.appActionError)).toBeTruthy()
  })

  it('reports a failure when the connection start is refused', async () => {
    const state = stateWith()
    state.fail = { connect: true }
    stubApi(state)
    renderSection()

    const row = (await screen.findByText('Salesforce')).closest('li') as HTMLElement
    fireEvent.click(within(row).getByRole('button', { name: en.connect }))

    expect(await screen.findByText(en.appActionError)).toBeTruthy()
  })

  it('reports a failure when adding an app is refused', async () => {
    const state = stateWith()
    state.fail = { add: true }
    stubApi(state)
    renderSection()

    fireEvent.click(await screen.findByText(en.addApp))
    fireEvent.change(screen.getByPlaceholderText(en.addAppId), { target: { value: 'crm-9' } })
    fireEvent.change(screen.getByPlaceholderText(en.addAppName), { target: { value: 'CRM' } })
    fireEvent.click(screen.getByRole('button', { name: en.addAppSubmit }))

    expect(await screen.findByText(en.appActionError)).toBeTruthy()
  })

  it('survives unmount before the initial load settles', async () => {
    let settle: (value: unknown) => void = () => {}
    const gate = new Promise<unknown>((resolve) => {
      settle = resolve
    })
    vi.stubGlobal('fetch', vi.fn(async () => {
      await gate
      return new Response('{"ok":true}', { status: 200, headers: { 'content-type': 'application/json' } })
    }))
    const view = renderSection()
    view.unmount()
    settle({})
    await gate
    expect(screen.queryByText(en.title)).toBeNull()
  })

  it('ignores a load failure that arrives after unmount', async () => {
    let fail: (error: unknown) => void = () => {}
    const gate = new Promise<unknown>((_resolve, reject) => { fail = reject })
    vi.stubGlobal('fetch', vi.fn(async () => {
      await gate
      return new Response('off', { status: 503 })
    }))
    const view = renderSection()
    view.unmount()
    fail(new Error('late'))
    await gate.catch(() => undefined)
    expect(screen.queryByText(en.title)).toBeNull()
  })

  it('shows the empty state when no app is registered', async () => {
    stubApi(stateWith({}))
    renderSection()

    expect(await screen.findByText(en.appsEmpty)).toBeTruthy()
    expect(screen.queryByText(en.moreApps)).toBeNull()
  })
})

describe('AgentiaSection — sharing (v1)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('shows the empty states when nothing is queued or logged', async () => {
    stubApi(stateWith())
    renderSection()

    expect(await screen.findByRole('heading', { name: en.title })).toBeTruthy()
    expect(screen.getByText(en.intro)).toBeTruthy()
    expect(screen.getByText(en.pendingEmpty)).toBeTruthy()
    expect(screen.getByText(en.logEmpty)).toBeTruthy()
    expect(screen.getByRole('checkbox', { name: /Exiger le consentement|Require consent/ })).toBeTruthy()
  })

  it('lists the queued request with its fields', async () => {
    const state = stateWith()
    state.queue = [request]
    state.events = [event]
    stubApi(state)
    renderSection()

    expect(await screen.findByText('parts.csv')).toBeTruthy()
    expect(screen.getByText('drive-export')).toBeTruthy()
    expect(screen.getByText('User One')).toBeTruthy()
    expect(screen.getByText('view')).toBeTruthy()
    expect(screen.getByText('share-requested')).toBeTruthy()
  })

  it('renders sparse requests and events without optional fields', async () => {
    const state = stateWith()
    state.queue = [{ requestId: 'req-2' }]
    state.events = [{ ts: 'not-a-date', event: 'share-requested' }]
    stubApi(state)
    renderSection()

    expect(await screen.findByText('share-requested')).toBeTruthy()
    expect(screen.getByText('not-a-date')).toBeTruthy()
    expect(screen.getByRole('button', { name: en.validate })).toBeTruthy()
  })

  it('decides a request: Approve posts allow and refreshes the queue', async () => {
    const state = stateWith()
    state.queue = [request]
    state.events = [event]
    stubApi(state)
    renderSection()

    const approve = await screen.findByRole('button', { name: en.validate })
    fireEvent.click(approve)

    await vi.waitFor(() => {
      expect(state.decided).toEqual([{ requestId: 'req-1', decision: 'allow' }])
    })
    expect(await screen.findByText(en.decided)).toBeTruthy()
    expect(await screen.findByText(en.pendingEmpty)).toBeTruthy()
  })

  it('decides a request: Refuse posts deny', async () => {
    const state = stateWith()
    state.queue = [request]
    stubApi(state)
    renderSection()

    const refuse = await screen.findByRole('button', { name: en.refuse })
    fireEvent.click(refuse)

    await vi.waitFor(() => {
      expect(state.decided).toEqual([{ requestId: 'req-1', decision: 'deny' }])
    })
    expect(await screen.findByText(en.decided)).toBeTruthy()
  })

  it('reports a failure when the decision cannot be recorded', async () => {
    const state = stateWith()
    state.queue = [request]
    state.fail = { decide: true }
    stubApi(state)
    renderSection()

    const approve = await screen.findByRole('button', { name: en.validate })
    fireEvent.click(approve)

    expect(await screen.findByText(en.decideError)).toBeTruthy()
  })

  it('saves an edited policy through PUT', async () => {
    const state = stateWith()
    stubApi(state)
    renderSection()

    const consent = await screen.findByRole('checkbox', { name: /Require consent|Exiger le consentement/ })
    fireEvent.click(consent)
    fireEvent.click(screen.getByRole('checkbox', { name: /Log every request|Consigner chaque demande/ }))
    const permission = screen.getByRole('combobox')
    fireEvent.change(permission, { target: { value: 'edit' } })
    fireEvent.change(permission, { target: { value: 'view' } })
    fireEvent.click(screen.getByRole('button', { name: en.save }))

    await vi.waitFor(() => {
      expect(state.saved).toEqual([
        expect.objectContaining({ requireConsent: false, maxPermission: 'view', logAll: false }),
      ])
    })
    expect(await screen.findByText(en.saved)).toBeTruthy()
  })

  it('reports a failure when the policy cannot be saved', async () => {
    const state = stateWith()
    state.fail = { policy: true }
    stubApi(state)
    renderSection()

    const consent = await screen.findByRole('checkbox', { name: /Require consent|Exiger le consentement/ })
    fireEvent.click(consent)
    fireEvent.click(screen.getByRole('button', { name: en.save }))

    expect(await screen.findByText(en.saveError)).toBeTruthy()
  })

  it('raises the load error when the gateway is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('off', { status: 503 })))
    renderSection()

    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByText(en.loadError)).toBeTruthy()
  })

  it('refresh re-fetches the apps list, and reports failures', async () => {
    const state = stateWith()
    const fetchMock = stubApi(state)
    renderSection()

    await screen.findByRole('heading', { name: en.accessTitle })
    fireEvent.click(screen.getByRole('button', { name: en.refresh }))

    await vi.waitFor(() => {
      expect(fetchMock.mock.calls.filter(([path]) => path === '/api/agentia/apps')).toHaveLength(2)
    })

    vi.stubGlobal('fetch', vi.fn(async () => new Response('off', { status: 503 })))
    fireEvent.click(screen.getByRole('button', { name: en.refresh }))
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByText(en.loadError)).toBeTruthy()
  })
})

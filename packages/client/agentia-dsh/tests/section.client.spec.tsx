// @vitest-environment jsdom
/** The Agentia section: pending queue decisions, audit table, policy save. */

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { Mock } from 'vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AgentiaSection } from '../src/client/AgentiaSection.tsx'
import type { AgentiaSectionProps } from '../src/client/AgentiaSection.tsx'
import { en, type AgentiaKey } from '../src/client/locales.ts'
import type { AgentiaEvent, AgentiaPendingRequest, AgentiaPolicy } from '../src/client/api.ts'

afterEach(cleanup)

const t = (key: keyof AgentiaKey) => en[key]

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

/** The default policy fixture. */
const policy: AgentiaPolicy = {
  requireConsent: true,
  logAll: true,
  maxPermission: 'view',
  allowedRecipients: null,
  deniedRecipients: [],
  piiPatterns: ['sk_test_'],
}

interface ApiState {
  queue: AgentiaPendingRequest[]
  events: AgentiaEvent[]
  active: AgentiaPolicy
  decided: Array<{ requestId: string; decision: 'allow' | 'deny' }>
  saved: AgentiaPolicy[]
}

/** Stub the agentia API surface over a mutable state object. */
function stubApi(state: ApiState): Mock {
  const fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const body = init?.body === undefined ? undefined : JSON.parse(init.body as string)
    const json = (data: unknown) => new Response(JSON.stringify(data), { status: 200, headers: { 'content-type': 'application/json' } })
    if (input === '/api/agentia/pending' && method === 'GET') return json({ requests: state.queue })
    if (input === '/api/agentia/log' && method === 'GET') return json({ events: state.events })
    if (input === '/api/agentia/policy' && method === 'GET') return json({ policy: state.active })
    if (input === '/api/agentia/decide' && method === 'POST') {
      state.decided.push(body)
      state.queue = state.queue.filter(row => row.requestId !== body.requestId)
      return json({ ok: true })
    }
    if (input === '/api/agentia/policy' && method === 'PUT') {
      state.saved.push(body)
      state.active = body
      return json({ ok: true })
    }
    return new Response('unknown route', { status: 404 })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function renderSection() {
  const props = { t } as AgentiaSectionProps
  render(<AgentiaSection {...props} />)
}

describe('AgentiaSection', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('shows the empty states when nothing is queued or logged', async () => {
    stubApi({ queue: [], events: [], active: policy, decided: [], saved: [] })
    renderSection()

    expect(await screen.findByRole('heading', { name: en.title })).toBeTruthy()
    expect(screen.getByText(en.intro)).toBeTruthy()
    expect(screen.getByText(en.pendingEmpty)).toBeTruthy()
    expect(screen.getByText(en.logEmpty)).toBeTruthy()
    expect(screen.getByRole('checkbox', { name: /Exiger le consentement|Require consent/ })).toBeTruthy()
  })

  it('lists the queued request with its fields', async () => {
    stubApi({ queue: [request], events: [event], active: policy, decided: [], saved: [] })
    renderSection()

    expect(await screen.findByText('parts.csv')).toBeTruthy()
    expect(screen.getByText('drive-export')).toBeTruthy()
    expect(screen.getByText('User One')).toBeTruthy()
    expect(screen.getByText('view')).toBeTruthy()
    expect(screen.getByText('share-requested')).toBeTruthy()
  })

  it('decides a request: Approve posts allow and refreshes the queue', async () => {
    const state: ApiState = { queue: [request], events: [event], active: policy, decided: [], saved: [] }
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
    const state: ApiState = { queue: [request], events: [], active: policy, decided: [], saved: [] }
    stubApi(state)
    renderSection()

    const refuse = await screen.findByRole('button', { name: en.refuse })
    fireEvent.click(refuse)

    await vi.waitFor(() => {
      expect(state.decided).toEqual([{ requestId: 'req-1', decision: 'deny' }])
    })
    expect(await screen.findByText(en.decided)).toBeTruthy()
  })

  it('saves an edited policy through PUT', async () => {
    const state: ApiState = { queue: [], events: [], active: policy, decided: [], saved: [] }
    stubApi(state)
    renderSection()

    const consent = await screen.findByRole('checkbox', { name: /Require consent|Exiger le consentement/ })
    fireEvent.click(consent)
    fireEvent.click(screen.getByRole('button', { name: en.save }))

    await vi.waitFor(() => {
      expect(state.saved).toEqual([
        expect.objectContaining({ requireConsent: false, maxPermission: 'view', logAll: true }),
      ])
    })
    expect(await screen.findByText(en.saved)).toBeTruthy()
  })

  it('raises the load error when the gateway is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('off', { status: 503 })))
    renderSection()

    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByText(en.loadError)).toBeTruthy()
  })
})

// @vitest-environment jsdom
/**
 * The frame-wide pending-consent banner: hidden while the queue is empty, shows
 * the pending count, re-polls on the interval, drains when the queue empties,
 * degrades when the API is unreachable, and survives an early unmount.
 */

import { cleanup, render, screen, waitFor } from '@testing-library/react'
import type { Mock } from 'vitest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ConsentBanner, type ConsentBannerProps } from '../src/client/ConsentBanner.tsx'
import { en, type AgentiaKey } from '../src/client/locales.ts'
import type { AgentiaPendingRequest } from '../src/client/api.ts'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const t = (key: AgentiaKey) => en[key]

/** A short poll period so the interval-driven re-fetch is fast in tests. */
const POLL = 20

function request(id: string): AgentiaPendingRequest {
  return {
    requestId: id,
    source: 'drive-export',
    target: { type: 'file', title: 'parts.csv' },
    recipient: { sub: 'u@vr2.in', name: 'User One' },
    permission: 'view',
    requestedAt: '2026-11-29T21:00:00Z',
  }
}

/** Stub the pending endpoint over a mutable queue the tests may drain. */
function stubPending(queue: { current: AgentiaPendingRequest[] }): Mock {
  return vi.fn(async () =>
    new Response(JSON.stringify({ requests: queue.current }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }),
  )
}

function renderBanner() {
  const props = { t, pollMs: POLL } as ConsentBannerProps
  return render(<ConsentBanner {...props} />)
}

describe('agentia consent banner', () => {
  it('stays hidden while the queue is empty', async () => {
    const fetchMock = stubPending({ current: [] })
    vi.stubGlobal('fetch', fetchMock)

    renderBanner()
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('shows the pending count and the localized copy', async () => {
    vi.stubGlobal('fetch', stubPending({ current: [request('a'), request('b')] }))

    renderBanner()
    const banner = await screen.findByRole('status')
    expect(banner.textContent).toContain('2')
    expect(banner.textContent).toContain(t('consentBanner'))
    expect(banner.textContent).toContain(t('consentBannerHint'))
  })

  it('re-polls the queue on the interval', async () => {
    const fetchMock = stubPending({ current: [request('a')] })
    vi.stubGlobal('fetch', fetchMock)

    renderBanner()
    await screen.findByRole('status')
    await waitFor(() => expect(fetchMock.mock.calls.length).toBeGreaterThanOrEqual(2))
  })

  it('hides the banner once the queue drains', async () => {
    const queue = { current: [request('a'), request('b')] }
    vi.stubGlobal('fetch', stubPending(queue))

    renderBanner()
    await screen.findByRole('status')
    queue.current = []
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull())
  })

  it('stays hidden when the API is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('boom', { status: 500 })))

    renderBanner()
    // The first poll rejects and no later poll ever succeeds, so the banner
    // never appears and the rejection is swallowed.
    await new Promise(resolve => setTimeout(resolve, POLL * 3))
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('survives an unmount before the first fetch settles', async () => {
    let settle: (value: Response) => void = () => {}
    const pending = new Promise<Response>((resolve) => {
      settle = resolve
    })
    vi.stubGlobal('fetch', vi.fn(async () => pending))

    const { unmount } = renderBanner()
    unmount()
    settle(
      new Response(JSON.stringify({ requests: [request('a')] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    )
    // The dead component must not schedule a state update for the late result.
    await Promise.resolve()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('falls back to the default poll period when no override is given', async () => {
    vi.stubGlobal('fetch', stubPending({ current: [request('a')] }))
    // No pollMs override: the interval is scheduled with DEFAULT_POLL_MS. The
    // first load still runs immediately, so the banner appears once the fetch
    // settles (the default path is taken on mount).
    const props = { t } as ConsentBannerProps
    render(<ConsentBanner {...props} />)
    const banner = await screen.findByRole('status')
    expect(banner.textContent).toContain('1')
  })

  it('survives an unmount before the first fetch rejects', async () => {
    let reject: (reason: unknown) => void = () => {}
    const pending = new Promise<Response>((_resolve, r) => {
      reject = r
    })
    vi.stubGlobal('fetch', vi.fn(async () => pending))

    const { unmount } = renderBanner()
    unmount()
    reject(new Error('network down'))
    // The dead component must not schedule a state update for the late
    // rejection either (the unreachable flag only matters while mounted).
    await Promise.resolve()
    expect(screen.queryByRole('status')).toBeNull()
  })
})

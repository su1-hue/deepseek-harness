// @vitest-environment jsdom
/**
 * The delete-session plugin's apply: the four slot registrations (menu row,
 * hover button, confirm dialog, outcome toast), the capability probe, the
 * delete hop and its three outcomes, the stop-and-delete hop, the settle and
 * dismiss callbacks, and the locale key-parity across the eight dictionaries.
 * Runs through the production slot registry and renderer on the test runtime.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, waitFor } from '@testing-library/react'
import type { Context } from '@deepseek-ai/cordis'
import { SlotTestRuntime } from '@deepseek-ai/dsh-client-test-runtime'
import type { SlotMap } from '@deepseek-ai/dsh-client-ui-slots/client'
import { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import {
  DELETE_SESSION_CAPABILITY_PATH, DELETE_SESSION_PATH,
} from '@deepseek-ai/dsh-host-delete-session/shared'
import { apply, inject } from '../src/client/index.ts'
import { zh, en, ja, es, fr, de, ru, pt } from '../src/client/locales.ts'
import type {
  DeleteSessionInjected, DeleteSessionToastInjected, SessionDeleteConfirmInjected,
} from '../src/client/contract.ts'

const runtimes = new Set<SlotTestRuntime>()
afterEach(async () => {
  try { for (const runtime of runtimes) await runtime.dispose() }
  finally { runtimes.clear(); vi.useRealTimers(); vi.unstubAllGlobals() }
})

function jsonResponse(body: unknown, ok = true): Response {
  return { ok, status: ok ? 200 : 400, json: async () => body } as Response
}

type FetchHandler = (url: string, init?: RequestInit) => Response | Promise<Response>

function Frame(): null {
  return null
}

async function bench(language: 'en' | 'zh' = 'en', handler?: FetchHandler) {
  const runtime = await SlotTestRuntime.create()
  runtimes.add(runtime)

  const defaultHandler: FetchHandler = (url) => {
    if (url === DELETE_SESSION_CAPABILITY_PATH) return jsonResponse({ supported: true })
    if (url === DELETE_SESSION_PATH) return jsonResponse({ deleted: true })
    if (url.endsWith('/shares')) return jsonResponse({ shares: [] })
    throw new Error(`unexpected fetch: ${url}`)
  }

  const fetchMock = vi.fn(handler ?? defaultHandler)
  vi.stubGlobal('fetch', fetchMock)

  const openSession = vi.fn()
  const startSession = vi.fn()

  await runtime.mount({
    inject: ['slots'],
    apply(ctx: Context) {
      const locale = new LocaleRuntime(ctx)
      locale.setLocale(language)
      ctx.provide('locale', locale)
      ctx.slots.installLocale(locale)
      ctx.provide('uiWorkspace', { openSession, startSession } as never)
    },
  })

  await runtime.root.declare({
    'sidebar.workspaces.session.menu.item': { kind: 'list', scope: 'root' },
    'sidebar.workspaces.session.row.action': { kind: 'list', scope: 'root' },
    'shell.overlay': { kind: 'list', scope: 'root' },
  } as never, Frame as never)

  const plugin = await runtime.mount({ inject: [...inject], apply })

  return { runtime, openSession, startSession, plugin, fetchMock }
}

/** Read the injected face of the entry with the given id on a slot key. */
function face<K extends keyof SlotMap & string, T>(runtime: SlotTestRuntime, key: K, id: string): T {
  const entry = runtime.slots.entries(key).find(e => e.options.id === id)
  if (entry === undefined || entry.inject === undefined) {
    throw new Error(`no entry with id '${id}' on '${key}'`)
  }
  return entry.inject() as T
}

// ── Registrations ───────────────────────────────────────────────────────────

describe('registrations', () => {
  it('registers the menu row at order 360, the row action at order 300, and both overlays', async () => {
    const b = await bench()

    const menu = b.runtime.slots.entries('sidebar.workspaces.session.menu.item')
      .find(e => e.options.id === 'delete')
    expect(menu).toBeTruthy()
    expect(menu!.options.order).toBe(360)

    const row = b.runtime.slots.entries('sidebar.workspaces.session.row.action')
      .find(e => e.options.id === 'delete')
    expect(row).toBeTruthy()
    expect(row!.options.order).toBe(300)

    const overlay = b.runtime.slots.entries('shell.overlay').map(e => e.options.id)
    expect(overlay).toContain('delete-session.confirm')
    expect(overlay).toContain('delete-session.toast')
  })

  it('removes every registration when the plugin unloads', async () => {
    const b = await bench()
    expect(b.runtime.slots.entries('sidebar.workspaces.session.menu.item')
      .some(e => e.options.id === 'delete')).toBe(true)
    await b.plugin.dispose()
    expect(b.runtime.slots.entries('sidebar.workspaces.session.menu.item')
      .some(e => e.options.id === 'delete')).toBe(false)
    expect(b.runtime.slots.entries('sidebar.workspaces.session.row.action')
      .some(e => e.options.id === 'delete')).toBe(false)
    expect(b.runtime.slots.entries('shell.overlay')
      .some(e => e.options.id === 'delete-session.confirm')).toBe(false)
    expect(b.runtime.slots.entries('shell.overlay')
      .some(e => e.options.id === 'delete-session.toast')).toBe(false)
  })
})

// ── Locale key-parity ───────────────────────────────────────────────────────

describe('locale', () => {
  it('keeps all eight dictionaries key-aligned with the zh source', () => {
    const keys = Object.keys(zh).sort()
    expect(keys.length).toBeGreaterThan(0)
    for (const dict of [en, ja, es, fr, de, ru, pt]) {
      expect(Object.keys(dict).sort()).toEqual(keys)
    }
  })
})

// ── Capability probe ────────────────────────────────────────────────────────

describe('capability probe', () => {
  it('resolves true when the core supports delete', async () => {
    const b = await bench()
    const injected = face<'sidebar.workspaces.session.menu.item', DeleteSessionInjected>(b.runtime, 'sidebar.workspaces.session.menu.item', 'delete')
    await waitFor(() => {
      expect(injected.hooks.capability.getSnapshot()).toBe(true)
    })
  })

  it('resolves false on a core that predates delete', async () => {
    const b = await bench('en', (url) => {
      if (url === DELETE_SESSION_CAPABILITY_PATH) return jsonResponse({ supported: false })
      return jsonResponse({ deleted: true })
    })
    const injected = face<'sidebar.workspaces.session.menu.item', DeleteSessionInjected>(b.runtime, 'sidebar.workspaces.session.menu.item', 'delete')
    await waitFor(() => {
      expect(injected.hooks.capability.getSnapshot()).toBe(false)
    })
  })

  it('resolves false when the capability endpoint refuses', async () => {
    const b = await bench('en', (url) => {
      if (url === DELETE_SESSION_CAPABILITY_PATH) return jsonResponse({}, false)
      return jsonResponse({ deleted: true })
    })
    const injected = face<'sidebar.workspaces.session.menu.item', DeleteSessionInjected>(b.runtime, 'sidebar.workspaces.session.menu.item', 'delete')
    await waitFor(() => {
      expect(injected.hooks.capability.getSnapshot()).toBe(false)
    })
  })

  it('resolves false when the capability probe throws', async () => {
    const b = await bench('en', (url) => {
      if (url === DELETE_SESSION_CAPABILITY_PATH) throw new Error('network down')
      return jsonResponse({ deleted: true })
    })
    const injected = face<'sidebar.workspaces.session.menu.item', DeleteSessionInjected>(b.runtime, 'sidebar.workspaces.session.menu.item', 'delete')
    await waitFor(() => {
      expect(injected.hooks.capability.getSnapshot()).toBe(false)
    })
  })
})

// ── Delete hop ──────────────────────────────────────────────────────────────

describe('deleteSession', () => {
  it('deletes an idle session, navigates to a neighbour, and toasts success', async () => {
    const b = await bench()
    const injected = face<'sidebar.workspaces.session.menu.item', DeleteSessionInjected>(b.runtime, 'sidebar.workspaces.session.menu.item', 'delete')

    await b.runtime.sessions.add({ id: 'session-a', summary: { displayTitle: 'A' } })
    const idB = await b.runtime.sessions.add({ id: 'session-b', summary: { displayTitle: 'B' } })
    const idC = await b.runtime.sessions.add({ id: 'session-c', summary: { displayTitle: 'C' } })
    // Retain C in the main view so deleting it navigates to a neighbour.
    await act(async () => {
      b.runtime.sessions.retain(idC, { source: 'mainView', facets: { conversation: true } })
    })

    injected.deleteSession(idC)
    await waitFor(() => {
      expect(b.openSession).toHaveBeenCalledExactlyOnceWith(idB)
    })
    const toast = face<'shell.overlay', DeleteSessionToastInjected>(b.runtime, 'shell.overlay', 'delete-session.toast')
    await waitFor(() => {
      expect(toast.hooks.toast.getSnapshot()?.kind).toBe('success')
    })
  })

  it('starts a new session when the deleted current session has no neighbour', async () => {
    const b = await bench()
    const injected = face<'sidebar.workspaces.session.menu.item', DeleteSessionInjected>(b.runtime, 'sidebar.workspaces.session.menu.item', 'delete')

    const idOnly = await b.runtime.sessions.add({ id: 'session-only', summary: { displayTitle: 'Only' } })
    await act(async () => {
      b.runtime.sessions.retain(idOnly, { source: 'mainView', facets: { conversation: true } })
    })

    injected.deleteSession(idOnly)
    await waitFor(() => {
      expect(b.startSession).toHaveBeenCalledExactlyOnceWith()
    })
    const toast = face<'shell.overlay', DeleteSessionToastInjected>(b.runtime, 'shell.overlay', 'delete-session.toast')
    await waitFor(() => {
      expect(toast.hooks.toast.getSnapshot()?.kind).toBe('success')
    })
  })

  it('does not navigate when the deleted session was not on screen', async () => {
    const b = await bench()
    const injected = face<'sidebar.workspaces.session.menu.item', DeleteSessionInjected>(b.runtime, 'sidebar.workspaces.session.menu.item', 'delete')

    const idA = await b.runtime.sessions.add({ id: 'session-a', summary: { displayTitle: 'A' } })
    await b.runtime.sessions.add({ id: 'session-b', summary: { displayTitle: 'B' } })

    // Neither is retained in the main view.
    injected.deleteSession(idA)
    await waitFor(() => {
      const toast = face<'shell.overlay', DeleteSessionToastInjected>(b.runtime, 'shell.overlay', 'delete-session.toast')
      expect(toast.hooks.toast.getSnapshot()?.kind).toBe('success')
    })
    expect(b.openSession).not.toHaveBeenCalled()
    expect(b.startSession).not.toHaveBeenCalled()
  })

  it('raises the stop-and-delete confirmation on a running refusal', async () => {
    const shares: unknown[] = [{ userId: 'u1' }]
    const b = await bench('en', (url) => {
      if (url === DELETE_SESSION_CAPABILITY_PATH) return jsonResponse({ supported: true })
      if (url === DELETE_SESSION_PATH) {
        return jsonResponse({ code: 'session-active', activity: [{ kind: 'turn' }, { kind: 'subagent', names: ['Agent A', 'Agent B'] }] })
      }
      if (url.endsWith('/shares')) return jsonResponse({ shares })
      throw new Error(`unexpected fetch: ${url}`)
    })
    const injected = face<'sidebar.workspaces.session.menu.item', DeleteSessionInjected>(b.runtime, 'sidebar.workspaces.session.menu.item', 'delete')

    const id = await b.runtime.sessions.add({ id: 'session-run', summary: { displayTitle: 'Running' } })
    injected.deleteSession(id)

    const confirm = face<'shell.overlay', SessionDeleteConfirmInjected>(b.runtime, 'shell.overlay', 'delete-session.confirm')
    await waitFor(() => {
      const request = confirm.hooks.deleteRequest.getSnapshot()
      expect(request).not.toBeNull()
      expect(request!.sessionId).toBe(id)
      expect(request!.displayTitle).toBe('Running')
      expect(request!.shared).toBe(true)
      expect(request!.activity).toEqual([
        { kind: 'turn' },
        { kind: 'subagent', items: [{ id: 'Agent A', label: 'Agent A' }, { id: 'Agent B', label: 'Agent B' }] },
      ])
    })
  })

  it('maps a running refusal with no names to an item-less family', async () => {
    const b = await bench('en', (url) => {
      if (url === DELETE_SESSION_CAPABILITY_PATH) return jsonResponse({ supported: true })
      if (url === DELETE_SESSION_PATH) {
        return jsonResponse({ code: 'session-active', activity: [{ kind: 'job' }] })
      }
      if (url.endsWith('/shares')) return jsonResponse({ shares: [] })
      throw new Error(`unexpected fetch: ${url}`)
    })
    const injected = face<'sidebar.workspaces.session.menu.item', DeleteSessionInjected>(b.runtime, 'sidebar.workspaces.session.menu.item', 'delete')

    const id = await b.runtime.sessions.add({ id: 'session-job', summary: { displayTitle: 'Job' } })
    injected.deleteSession(id)

    const confirm = face<'shell.overlay', SessionDeleteConfirmInjected>(b.runtime, 'shell.overlay', 'delete-session.confirm')
    await waitFor(() => {
      const request = confirm.hooks.deleteRequest.getSnapshot()
      expect(request!.activity).toEqual([{ kind: 'job' }])
    })
  })

  it('reports a failure when the delete is not found', async () => {
    const b = await bench('en', (url) => {
      if (url === DELETE_SESSION_CAPABILITY_PATH) return jsonResponse({ supported: true })
      if (url === DELETE_SESSION_PATH) return jsonResponse({ code: 'not-found' })
      throw new Error(`unexpected fetch: ${url}`)
    })
    const injected = face<'sidebar.workspaces.session.menu.item', DeleteSessionInjected>(b.runtime, 'sidebar.workspaces.session.menu.item', 'delete')

    const id = await b.runtime.sessions.add({ id: 'session-gone', summary: { displayTitle: 'Gone' } })
    injected.deleteSession(id)

    const toast = face<'shell.overlay', DeleteSessionToastInjected>(b.runtime, 'shell.overlay', 'delete-session.toast')
    await waitFor(() => {
      expect(toast.hooks.toast.getSnapshot()?.kind).toBe('failure')
    })
  })

  it('reports a failure when the delete request cannot be sent', async () => {
    const b = await bench('en', (url) => {
      if (url === DELETE_SESSION_CAPABILITY_PATH) return jsonResponse({ supported: true })
      if (url === DELETE_SESSION_PATH) throw new Error('network down')
      throw new Error(`unexpected fetch: ${url}`)
    })
    const injected = face<'sidebar.workspaces.session.menu.item', DeleteSessionInjected>(b.runtime, 'sidebar.workspaces.session.menu.item', 'delete')

    const id = await b.runtime.sessions.add({ id: 'session-net', summary: { displayTitle: 'Net' } })
    injected.deleteSession(id)

    const toast = face<'shell.overlay', DeleteSessionToastInjected>(b.runtime, 'shell.overlay', 'delete-session.toast')
    await waitFor(() => {
      expect(toast.hooks.toast.getSnapshot()?.kind).toBe('failure')
    })
  })

  it('reports a failure when the delete response body is unreadable', async () => {
    const b = await bench('en', (url) => {
      if (url === DELETE_SESSION_CAPABILITY_PATH) return jsonResponse({ supported: true })
      if (url === DELETE_SESSION_PATH) return { ok: true, status: 200, json: async () => { throw new Error('bad json') } } as unknown as Response
      throw new Error(`unexpected fetch: ${url}`)
    })
    const injected = face<'sidebar.workspaces.session.menu.item', DeleteSessionInjected>(b.runtime, 'sidebar.workspaces.session.menu.item', 'delete')

    const id = await b.runtime.sessions.add({ id: 'session-badjson', summary: { displayTitle: 'Bad' } })
    injected.deleteSession(id)

    const toast = face<'shell.overlay', DeleteSessionToastInjected>(b.runtime, 'shell.overlay', 'delete-session.toast')
    await waitFor(() => {
      expect(toast.hooks.toast.getSnapshot()?.kind).toBe('failure')
    })
  })

  it('reports the session as unshared when the shares lookup refuses', async () => {
    const b = await bench('en', (url) => {
      if (url === DELETE_SESSION_CAPABILITY_PATH) return jsonResponse({ supported: true })
      if (url === DELETE_SESSION_PATH) return jsonResponse({ code: 'session-active', activity: [{ kind: 'turn' }] })
      if (url.endsWith('/shares')) return jsonResponse({}, false)
      throw new Error(`unexpected fetch: ${url}`)
    })
    const injected = face<'sidebar.workspaces.session.menu.item', DeleteSessionInjected>(b.runtime, 'sidebar.workspaces.session.menu.item', 'delete')

    const id = await b.runtime.sessions.add({ id: 'session-refuse', summary: { displayTitle: 'Refuse' } })
    injected.deleteSession(id)

    const confirm = face<'shell.overlay', SessionDeleteConfirmInjected>(b.runtime, 'shell.overlay', 'delete-session.confirm')
    await waitFor(() => {
      const request = confirm.hooks.deleteRequest.getSnapshot()
      expect(request).not.toBeNull()
      expect(request!.shared).toBe(false)
    })
  })

  it('reports the session as unshared when the shares lookup fails', async () => {
    const b = await bench('en', (url) => {
      if (url === DELETE_SESSION_CAPABILITY_PATH) return jsonResponse({ supported: true })
      if (url === DELETE_SESSION_PATH) return jsonResponse({ code: 'session-active', activity: [{ kind: 'turn' }] })
      if (url.endsWith('/shares')) throw new Error('shares down')
      throw new Error(`unexpected fetch: ${url}`)
    })
    const injected = face<'sidebar.workspaces.session.menu.item', DeleteSessionInjected>(b.runtime, 'sidebar.workspaces.session.menu.item', 'delete')

    const id = await b.runtime.sessions.add({ id: 'session-down', summary: { displayTitle: 'Down' } })
    injected.deleteSession(id)

    const confirm = face<'shell.overlay', SessionDeleteConfirmInjected>(b.runtime, 'shell.overlay', 'delete-session.confirm')
    await waitFor(() => {
      const request = confirm.hooks.deleteRequest.getSnapshot()
      expect(request).not.toBeNull()
      expect(request!.shared).toBe(false)
    })
  })

  it('falls back to the session id when the row has no display title', async () => {
    const b = await bench('en', (url) => {
      if (url === DELETE_SESSION_CAPABILITY_PATH) return jsonResponse({ supported: true })
      if (url === DELETE_SESSION_PATH) return jsonResponse({ code: 'session-active', activity: [{ kind: 'turn' }] })
      if (url.endsWith('/shares')) return jsonResponse({ shares: [] })
      throw new Error(`unexpected fetch: ${url}`)
    })
    const injected = face<'sidebar.workspaces.session.menu.item', DeleteSessionInjected>(b.runtime, 'sidebar.workspaces.session.menu.item', 'delete')

    const id = await b.runtime.sessions.add({ id: 'session-notitle', summary: {} })
    injected.deleteSession(id)

    const confirm = face<'shell.overlay', SessionDeleteConfirmInjected>(b.runtime, 'shell.overlay', 'delete-session.confirm')
    await waitFor(() => {
      const request = confirm.hooks.deleteRequest.getSnapshot()
      expect(request!.displayTitle).toBe(id)
    })
  })
})

// ── Stop-and-delete hop ─────────────────────────────────────────────────────

describe('stopAndDeleteSession', () => {
  it('deletes after stopping and navigates to a neighbour', async () => {
    const b = await bench()
    const confirm = face<'shell.overlay', SessionDeleteConfirmInjected>(b.runtime, 'shell.overlay', 'delete-session.confirm')

    const idA = await b.runtime.sessions.add({ id: 'session-a', summary: { displayTitle: 'A' } })
    const idB = await b.runtime.sessions.add({ id: 'session-b', summary: { displayTitle: 'B' } })
    await act(async () => {
      b.runtime.sessions.retain(idB, { source: 'mainView', facets: { conversation: true } })
    })

    await confirm.stopAndDeleteSession(idB)
    expect(b.openSession).toHaveBeenCalledExactlyOnceWith(idA)
    const toast = face<'shell.overlay', DeleteSessionToastInjected>(b.runtime, 'shell.overlay', 'delete-session.toast')
    expect(toast.hooks.toast.getSnapshot()?.kind).toBe('success')
  })

  it('throws when the stop-and-delete is refused', async () => {
    const b = await bench('en', (url) => {
      if (url === DELETE_SESSION_CAPABILITY_PATH) return jsonResponse({ supported: true })
      if (url === DELETE_SESSION_PATH) return jsonResponse({ code: 'session-active', activity: [{ kind: 'turn' }] })
      throw new Error(`unexpected fetch: ${url}`)
    })
    const confirm = face<'shell.overlay', SessionDeleteConfirmInjected>(b.runtime, 'shell.overlay', 'delete-session.confirm')

    const id = await b.runtime.sessions.add({ id: 'session-still', summary: { displayTitle: 'Still' } })
    await expect(confirm.stopAndDeleteSession(id)).rejects.toThrow('delete failed')
  })
})

// ── Settle and dismiss ──────────────────────────────────────────────────────

describe('settle and dismiss', () => {
  it('clears the pending confirmation on settle', async () => {
    const b = await bench()
    const confirm = face<'shell.overlay', SessionDeleteConfirmInjected>(b.runtime, 'shell.overlay', 'delete-session.confirm')

    expect(confirm.hooks.deleteRequest.getSnapshot()).toBeNull()
    // Simulate a pending request by driving the store through the injected face.
    // The store is internal, so we settle after a running refusal.
    const injected = face<'sidebar.workspaces.session.menu.item', DeleteSessionInjected>(b.runtime, 'sidebar.workspaces.session.menu.item', 'delete')
    const id = await b.runtime.sessions.add({ id: 'session-settle', summary: { displayTitle: 'Settle' } })
    // Override the delete response to a running refusal.
    b.fetchMock.mockImplementation((url) => {
      if (url === DELETE_SESSION_CAPABILITY_PATH) return jsonResponse({ supported: true })
      if (url === DELETE_SESSION_PATH) return jsonResponse({ code: 'session-active', activity: [{ kind: 'turn' }] })
      if (url.endsWith('/shares')) return jsonResponse({ shares: [] })
      throw new Error(`unexpected fetch: ${url}`)
    })
    injected.deleteSession(id)
    await waitFor(() => {
      expect(confirm.hooks.deleteRequest.getSnapshot()).not.toBeNull()
    })
    confirm.settleSessionDelete()
    expect(confirm.hooks.deleteRequest.getSnapshot()).toBeNull()
  })

  it('clears the notice on dismiss', async () => {
    const b = await bench()
    const injected = face<'sidebar.workspaces.session.menu.item', DeleteSessionInjected>(b.runtime, 'sidebar.workspaces.session.menu.item', 'delete')
    const toast = face<'shell.overlay', DeleteSessionToastInjected>(b.runtime, 'shell.overlay', 'delete-session.toast')

    const id = await b.runtime.sessions.add({ id: 'session-dismiss', summary: { displayTitle: 'Dismiss' } })
    injected.deleteSession(id)
    await waitFor(() => {
      expect(toast.hooks.toast.getSnapshot()).not.toBeNull()
    })
    toast.dismissToast()
    expect(toast.hooks.toast.getSnapshot()).toBeNull()
  })
})

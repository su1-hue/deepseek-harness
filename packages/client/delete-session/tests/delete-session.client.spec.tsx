// @vitest-environment jsdom
/**
 * The delete action's components: the row-menu entry, the hover button, the
 * stop-and-delete confirmation dialog, and the outcome toast. Each is mounted
 * directly with hand-built props so the capability gate, the access gate, the
 * dialog's in-flight and error paths, every activity-line variant, and the
 * toast's two tones are exercised without the full slot tree.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { makeTranslate } from '@deepseek-ai/dsh-client-test-runtime'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { en } from '../src/client/locales.ts'
import { en as commonEn } from '../../locale/src/locales/index.ts'
import {
  DeleteSessionMenuItem, DeleteSessionRowButton, SessionDeleteConfirmDialog,
} from '../src/client/DeleteSession.tsx'
import { DeleteSessionToast } from '../src/client/DeleteSessionToast.tsx'
import type {
  DeleteSessionInjected, DeleteSessionToastProps, SessionDeleteConfirmProps,
  SessionDeleteConfirmRequest, SessionDeleteMenuItemProps, SessionDeleteRowActionProps,
} from '../src/client/contract.ts'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const ID = 'session-test' as SessionId
const t = makeTranslate(en, commonEn)

// ── Row-menu entry ──────────────────────────────────────────────────────────

function menuItem(overrides: Partial<SessionDeleteMenuItemProps<DeleteSessionInjected>> = {}) {
  const deleteSession = vi.fn()
  const setMenuOpen = vi.fn()
  const props = {
    sessionId: ID,
    displayTitle: 'Test',
    useMenuOpenState: () => [true, setMenuOpen] as const,
    useShortcuts: () => ({}),
    useSessionAccess: () => true,
    useRemoteAccess: () => true,
    useWorkspaceAccess: () => true,
    t,
    useCapability: (sel: (v: boolean | null) => boolean | null) => sel(true),
    deleteSession,
    ...overrides,
  } as SessionDeleteMenuItemProps<DeleteSessionInjected>
  return { view: render(<DeleteSessionMenuItem {...props} />), deleteSession, setMenuOpen }
}

describe('DeleteSessionMenuItem', () => {
  it('renders the row while the core supports delete and access allows it', () => {
    const { view } = menuItem()
    expect(view.getByRole('menuitem', { name: 'Delete session' })).toBeTruthy()
  })

  it('hides the row while the capability probe is in flight', () => {
    const { view } = menuItem({ useCapability: sel => sel(null) })
    expect(view.queryByRole('menuitem')).toBeNull()
  })

  it('hides the row on a core that predates delete', () => {
    const { view } = menuItem({ useCapability: sel => sel(false) })
    expect(view.queryByRole('menuitem')).toBeNull()
  })

  it('hides the row when the session access snapshot refuses', () => {
    const { view } = menuItem({ useSessionAccess: () => false })
    expect(view.queryByRole('menuitem')).toBeNull()
  })

  it('deletes the session and closes the menu on select', () => {
    const { view, deleteSession, setMenuOpen } = menuItem()
    fireEvent.click(view.getByRole('menuitem', { name: 'Delete session' }))
    expect(deleteSession).toHaveBeenCalledExactlyOnceWith(ID)
    expect(setMenuOpen).toHaveBeenCalledExactlyOnceWith(false)
  })
})

// ── Hover button ────────────────────────────────────────────────────────────

function rowButton(overrides: Partial<SessionDeleteRowActionProps<DeleteSessionInjected>> = {}) {
  const deleteSession = vi.fn()
  const props = {
    sessionId: ID,
    displayTitle: 'Test',
    useSessionAccess: () => true,
    useRemoteAccess: () => true,
    useWorkspaceAccess: () => true,
    t,
    useCapability: (sel: (v: boolean | null) => boolean | null) => sel(true),
    deleteSession,
    ...overrides,
  } as SessionDeleteRowActionProps<DeleteSessionInjected>
  return { view: render(<DeleteSessionRowButton {...props} />), deleteSession }
}

describe('DeleteSessionRowButton', () => {
  it('renders the hover button while supported and allowed', () => {
    const { view } = rowButton()
    expect(view.getByRole('button', { name: 'Delete session' })).toBeTruthy()
  })

  it('hides the button while the capability probe is in flight', () => {
    const { view } = rowButton({ useCapability: sel => sel(null) })
    expect(view.queryByRole('button')).toBeNull()
  })

  it('hides the button on a core that predates delete', () => {
    const { view } = rowButton({ useCapability: sel => sel(false) })
    expect(view.queryByRole('button')).toBeNull()
  })

  it('hides the button when the session access snapshot refuses', () => {
    const { view } = rowButton({ useSessionAccess: () => false })
    expect(view.queryByRole('button')).toBeNull()
  })

  it('deletes the session on click', () => {
    const { view, deleteSession } = rowButton()
    fireEvent.click(view.getByRole('button', { name: 'Delete session' }))
    expect(deleteSession).toHaveBeenCalledExactlyOnceWith(ID)
  })
})

// ── Stop-and-delete confirmation dialog ─────────────────────────────────────

function confirm(overrides: Partial<SessionDeleteConfirmProps> = {}) {
  const settleSessionDelete = vi.fn()
  const stopAndDeleteSession = vi.fn().mockResolvedValue(undefined)
  const request: SessionDeleteConfirmRequest = { sessionId: ID, displayTitle: 'Test', activity: [], shared: false }
  const props = {
    useDeleteRequest: (sel: (v: SessionDeleteConfirmRequest | null) => SessionDeleteConfirmRequest | null) => sel(request),
    settleSessionDelete,
    stopAndDeleteSession,
    t,
    ...overrides,
  } as SessionDeleteConfirmProps
  render(<SessionDeleteConfirmDialog {...props} />)
  return { settleSessionDelete, stopAndDeleteSession }
}

describe('SessionDeleteConfirmDialog', () => {
  it('renders nothing while no confirmation is pending', () => {
    confirm({ useDeleteRequest: sel => sel(null) })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('names the session and offers to stop and delete', () => {
    confirm()
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(screen.getByText(/still has work in progress/i)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Stop and delete' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy()
  })

  it('settles on cancel', () => {
    const { settleSessionDelete } = confirm()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(settleSessionDelete).toHaveBeenCalledExactlyOnceWith()
  })

  it('settles on the close button', () => {
    const { settleSessionDelete } = confirm()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(settleSessionDelete).toHaveBeenCalledExactlyOnceWith()
  })

  it('closes on Escape', () => {
    const { settleSessionDelete } = confirm()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(settleSessionDelete).toHaveBeenCalledExactlyOnceWith()
  })

  it('ignores close while the stop-and-delete is in flight', async () => {
    let resolveStop: () => void
    const stopAndDeleteSession = vi.fn(() => new Promise<void>((resolve) => { resolveStop = resolve }))
    const { settleSessionDelete } = confirm({ stopAndDeleteSession })
    fireEvent.click(screen.getByRole('button', { name: 'Stop and delete' }))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(settleSessionDelete).not.toHaveBeenCalled()
    resolveStop!()
    await waitFor(() => { expect(settleSessionDelete).toHaveBeenCalledExactlyOnceWith() })
  })

  it('stops and deletes on confirm, then settles', async () => {
    const { settleSessionDelete, stopAndDeleteSession } = confirm()
    fireEvent.click(screen.getByRole('button', { name: 'Stop and delete' }))
    await waitFor(() => {
      expect(stopAndDeleteSession).toHaveBeenCalledExactlyOnceWith(ID)
      expect(settleSessionDelete).toHaveBeenCalledExactlyOnceWith()
    })
  })

  it('surfaces the error when the stop-and-delete fails', async () => {
    confirm({ stopAndDeleteSession: vi.fn().mockRejectedValue(new Error('boom')) })
    fireEvent.click(screen.getByRole('button', { name: 'Stop and delete' }))
    await waitFor(() => { expect(screen.getByRole('alert').textContent).toBe('boom') })
  })

  it('surfaces a non-Error rejection as its string form', async () => {
    confirm({ stopAndDeleteSession: vi.fn().mockRejectedValue('kaboom') })
    fireEvent.click(screen.getByRole('button', { name: 'Stop and delete' }))
    await waitFor(() => { expect(screen.getByRole('alert').textContent).toBe('kaboom') })
  })

  it('warns when the session is shared', () => {
    confirm({
      useDeleteRequest: sel => sel({ sessionId: ID, displayTitle: 'Test', activity: [], shared: true }),
    })
    expect(screen.getByText(/shared/i)).toBeTruthy()
  })

  it('shows the in-flight status while deleting', async () => {
    let resolveStop: () => void
    const stopAndDeleteSession = vi.fn(() => new Promise<void>((resolve) => { resolveStop = resolve }))
    confirm({ stopAndDeleteSession })
    fireEvent.click(screen.getByRole('button', { name: 'Stop and delete' }))
    expect(screen.getByRole('status')).toBeTruthy()
    resolveStop!()
    await waitFor(() => { expect(screen.queryByRole('status')).toBeNull() })
  })
})

// ── Activity lines ──────────────────────────────────────────────────────────

describe('activityLine', () => {
  function dialogWithActivity(activity: SessionDeleteConfirmRequest['activity']): void {
    confirm({
      useDeleteRequest: sel => sel({ sessionId: ID, displayTitle: 'Test', activity, shared: false }),
    })
  }

  it('renders a turn line', () => {
    dialogWithActivity([{ kind: 'turn' }])
    expect(screen.getByText('The turn in progress')).toBeTruthy()
  })

  it('renders one subagent', () => {
    dialogWithActivity([{ kind: 'subagent', items: [{ id: 'a', label: 'Agent A' }] }])
    expect(screen.getByText('1 running subagent: Agent A')).toBeTruthy()
  })

  it('renders multiple subagents', () => {
    dialogWithActivity([{ kind: 'subagent', items: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }] }])
    expect(screen.getByText('2 running subagents: A, B')).toBeTruthy()
  })

  it('renders one job', () => {
    dialogWithActivity([{ kind: 'job', items: [{ id: 'j', label: 'Job J' }] }])
    expect(screen.getByText('1 background job: Job J')).toBeTruthy()
  })

  it('renders multiple jobs without labels', () => {
    dialogWithActivity([{ kind: 'job', items: [{ id: 'j1' }, { id: 'j2' }] }])
    expect(screen.getByText('2 background jobs: j1, j2')).toBeTruthy()
  })

  it('renders one schedule', () => {
    dialogWithActivity([{ kind: 'schedule', items: [{ id: 's', label: 'Sched S' }] }])
    expect(screen.getByText('1 scheduled reminder: Sched S')).toBeTruthy()
  })

  it('renders multiple schedules', () => {
    dialogWithActivity([{ kind: 'schedule', items: [{ id: 's1' }, { id: 's2' }, { id: 's3' }] }])
    expect(screen.getByText('3 scheduled reminders: s1, s2, s3')).toBeTruthy()
  })

  it('renders one unknown kind', () => {
    dialogWithActivity([{ kind: 'mystery', items: [{ id: 'x' }] }])
    expect(screen.getByText('1 other item of work (mystery)')).toBeTruthy()
  })

  it('renders multiple unknown kinds', () => {
    dialogWithActivity([{ kind: 'mystery', items: [{ id: 'x' }, { id: 'y' }] }])
    expect(screen.getByText('2 other items of work (mystery)')).toBeTruthy()
  })
})

// ── Outcome toast ───────────────────────────────────────────────────────────

function toast(overrides: Partial<DeleteSessionToastProps> = {}) {
  const dismissToast = vi.fn()
  const props = {
    useToast: (sel: (v: { seq: number; kind: 'success' | 'failure' } | null) => { seq: number; kind: 'success' | 'failure' } | null) => sel({ seq: 1, kind: 'success' }),
    dismissToast,
    t,
    ...overrides,
  } as DeleteSessionToastProps
  render(<DeleteSessionToast {...props} />)
  return { dismissToast }
}

describe('DeleteSessionToast', () => {
  it('renders nothing while no notice is pending', () => {
    toast({ useToast: sel => sel(null) })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows the success notice', () => {
    toast()
    expect(screen.getByText('Session deleted')).toBeTruthy()
  })

  it('shows the failure notice', () => {
    toast({ useToast: sel => sel({ seq: 1, kind: 'failure' }) })
    expect(screen.getByText('Delete failed')).toBeTruthy()
  })
})

/**
 * Delete session plugin: a row-menu entry, a hover button, and a stop-and-delete
 * confirmation dialog over the core `workspaceRegistry.deleteSession` remote.
 *
 * The menu row and the hover button share one injected behavior (the capability
 * probe and the delete hop); the dialog carries its own pending-request hook
 * plus the stop-and-delete hop; the toast reports the outcome. A core that
 * predates the delete answers the capability probe `false`, so every entry is
 * hidden rather than shown as a button that fails.
 */
import type { Context } from '@deepseek-ai/cordis'
import type { ISessions } from '@deepseek-ai/dsh-api-session-controller/client'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { UiWorkspace } from '@deepseek-ai/dsh-client-ui-workspace/client'
// Type-only: declares the `mainView` reference source the current-selection check reads.
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
// Type-only: augments `Context` with the renderer-owned `slots` registry the registrations ride.
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import {
  DELETE_SESSION_CAPABILITY_PATH, DELETE_SESSION_PATH, parseDeleteOutcome,
  type DeleteSessionActivityItem, type DeleteSessionRequest,
} from '@deepseek-ai/dsh-host-delete-session/shared'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import {
  DeleteSessionMenuItem, DeleteSessionRowButton, SessionDeleteConfirmDialog,
} from './DeleteSession.tsx'
import { DeleteSessionToast } from './DeleteSessionToast.tsx'
import type {
  DeleteSessionInjected, DeleteSessionToastInjected, DeleteSessionToastState,
  SessionDeleteActivity, SessionDeleteConfirmInjected, SessionDeleteConfirmRequest,
} from './contract.ts'
import { zh, en, ja, es, fr, de, ru, pt } from './locales.ts'

/** The delete-session locale namespace. */
const NS = 'deleteSession'

/** Cordis services this plugin reads. */
export const inject = ['slots', 'sessions', 'locale', 'uiWorkspace']

/** The delete response parsed into a discriminated outcome. */
type DeleteOutcome = ReturnType<typeof parseDeleteOutcome>

/**
 * POST the delete and parse the response.
 * @param body - the session to delete and whether to stop its activity first.
 * @returns the parsed outcome; a network failure rejects.
 */
async function postDelete(body: DeleteSessionRequest): Promise<DeleteOutcome> {
  const response = await fetch(DELETE_SESSION_PATH, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  const parsed = await response.json().catch(() => undefined)
  return parseDeleteOutcome(parsed)
}

/**
 * Map the Host's activity families to the Client's display shape: each family's
 * reported names become per-item ids and labels; a family with no names (a bare
 * `turn`) keeps none.
 * @param entries - the Host's `session-active` activity list.
 * @returns the families in the dialog's display shape.
 */
function mapActivity(entries: readonly DeleteSessionActivityItem[]): readonly SessionDeleteActivity[] {
  return entries.map(entry => ({
    kind: entry.kind,
    ...(entry.names === undefined ? {} : { items: entry.names.map(name => ({ id: name, label: name })) }),
  }))
}

/**
 * Whether the Session is shared (the gateway's `/api/sessions/{id}/shares`), so
 * the dialog can warn that deleting removes it for everyone.
 * @param sessionId - the Session to check.
 * @returns true when at least one grant exists; false when the lookup fails.
 */
async function isShared(sessionId: SessionId): Promise<boolean> {
  try {
    const response = await fetch(`/api/sessions/${sessionId}/shares`, { credentials: 'same-origin' })
    if (!response.ok) return false
    const body = (await response.json()) as { shares?: unknown[] }
    return Array.isArray(body.shares) && body.shares.length > 0
  } catch {
    return false
  }
}

/**
 * Apply the Delete session plugin: register the locale, probe the capability,
 * and install the menu row, the hover button, the confirmation dialog, and the
 * outcome toast. The registrations ride `ctx.slots.inject`, so they go away
 * with the plugin when it is disabled.
 * @param ctx - the Cordis context (slots, sessions, locale, and uiWorkspace injected).
 */
export function apply(ctx: Context): void {
  const sessions = ctx.get('sessions') as ISessions
  const uiWorkspace = ctx.get('uiWorkspace') as UiWorkspace

  ctx.effect(() => ctx.locale.register(NS, { zh, en, ja, es, fr, de, ru, pt }), 'delete-session: dictionaries')

  // Capability probe: a core that predates the delete answers `false`, so the
  // entries hide rather than show a button that fails.
  const capability = createSnapshotStore<boolean | null>(null)
  ctx.effect(() => {
    const controller = new AbortController()
    void (async () => {
      try {
        const response = await fetch(DELETE_SESSION_CAPABILITY_PATH, { credentials: 'same-origin', signal: controller.signal })
        if (!response.ok) { capability.set(false); return }
        const body = (await response.json()) as { supported?: boolean }
        capability.set(body.supported === true)
      } catch {
        capability.set(false)
      }
    })()
    return () => { controller.abort() }
  }, 'delete-session: capability')

  // The stop-and-delete confirmation a running refusal raises.
  const deleteRequest = createSnapshotStore<SessionDeleteConfirmRequest | null>(null)

  // The outcome notice: one at a time; `seq` re-keys the banner so a repeat restarts its cycle.
  const toast = createSnapshotStore<DeleteSessionToastState | null>(null)
  let toastSeq = 0
  const showNotice = (kind: DeleteSessionToastState['kind']): void => {
    toastSeq += 1
    toast.set({ seq: toastSeq, kind })
  }

  // After a durable delete: lead off the deleted Session to a neighbour or New
  // Session when it was on screen (the sidebar drops it through the follow
  // stream), then report the outcome.
  const completeDelete = (sessionId: SessionId, ids: readonly SessionId[], wasCurrent: boolean): void => {
    if (wasCurrent) {
      // `wasCurrent` means this row was in the snapshot, so the index resolves.
      const index = ids.indexOf(sessionId)
      const nextId = ids[index + 1] ?? ids[index - 1]
      if (nextId !== undefined) uiWorkspace.openSession(nextId)
      else uiWorkspace.startSession()
    }
    showNotice('success')
  }

  const deleteSession: DeleteSessionInjected['deleteSession'] = (sessionId) => {
    const snapshot = sessions.list.getSnapshot()
    const ids = snapshot.ids
    const row = snapshot.byId[sessionId]
    const displayTitle = row?.displayTitle ?? sessionId
    const wasCurrent = (row?.retainedBy?.mainView ?? 0) > 0
    void (async () => {
      const outcome = await postDelete({ sessionId, stopActivity: false }).catch(() => undefined)
      if (outcome !== undefined && 'deleted' in outcome) {
        completeDelete(sessionId, ids, wasCurrent)
      } else if (outcome !== undefined && 'code' in outcome && outcome.code === 'session-active') {
        deleteRequest.set({
          sessionId,
          displayTitle,
          activity: mapActivity(outcome.activity),
          shared: await isShared(sessionId),
        })
      } else {
        showNotice('failure')
      }
    })()
  }

  const injected = (): DeleteSessionInjected => ({
    hooks: { capability },
    deleteSession,
  })

  const confirmInjected = (): SessionDeleteConfirmInjected => ({
    hooks: { deleteRequest },
    settleSessionDelete: () => { deleteRequest.set(null) },
    stopAndDeleteSession: async (sessionId) => {
      const snapshot = sessions.list.getSnapshot()
      const ids = snapshot.ids
      const row = snapshot.byId[sessionId]
      const wasCurrent = (row?.retainedBy?.mainView ?? 0) > 0
      const outcome = await postDelete({ sessionId, stopActivity: true })
      if (outcome === undefined || !('deleted' in outcome)) throw new Error('delete failed')
      completeDelete(sessionId, ids, wasCurrent)
    },
  })

  const toastInjected = (): DeleteSessionToastInjected => ({
    hooks: { toast },
    dismissToast: () => { toast.set(null) },
  })

  ctx.slots.inject('sidebar.workspaces.session.menu.item', function* () {
    yield ctx.slots.register({
      name: 'sidebar.workspaces.session.menu.item', id: 'delete', order: 360, locale: NS, inject: injected,
    }, DeleteSessionMenuItem)
  })
  ctx.slots.inject('sidebar.workspaces.session.row.action', function* () {
    yield ctx.slots.register({
      name: 'sidebar.workspaces.session.row.action', id: 'delete', order: 300, locale: NS, inject: injected,
    }, DeleteSessionRowButton)
  })
  ctx.slots.inject('shell.overlay', function* () {
    yield ctx.slots.register({
      name: 'shell.overlay', id: 'delete-session.confirm', locale: NS, inject: confirmInjected,
    }, SessionDeleteConfirmDialog)
    yield ctx.slots.register({
      name: 'shell.overlay', id: 'delete-session.toast', locale: NS, inject: toastInjected,
    }, DeleteSessionToast)
  })
}

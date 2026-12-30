/**
 * delete-session contracts. Three registrations share this package:
 *
 * - A `sidebar.workspaces.session.menu.item` row: the "Delete" entry of a
 *   Session's "..." menu.
 * - A `sidebar.workspaces.session.row.action` button: the hover trash icon at
 *   the row's end.
 * - A `shell.overlay` dialog: the confirmation that names the running work a
 *   Host refusal reported and offers to stop it before deleting.
 *
 * The menu row and the hover button share one injected behavior
 * (`DeleteSessionInjected`); the dialog carries its own pending-request hook
 * plus the stop-and-delete hop (`SessionDeleteConfirmInjected`). Each props
 * type is the slot's runtime share, this plugin's own `deleteSession` locale
 * seat, and the entry's injected face.
 */
import type {
  HostObservable, InjectFace, PropsHooks, PropsLocale, PropsRuntime,
} from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
// Type-only: pulls the SlotMap rows this package's PropsRuntime<> names
// (sidebar.workspaces.* from ui-workspace, shell.overlay from ui-layout) and
// the shared `common` locale namespace (close/cancel) into this compilation.
// A tsconfig reference alone does not load the augmentation.
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'

/**
 * Delete action share: the row only raises the request; the injected callback
 * answers it — the Host call, the confirmation a Host refusal for running work
 * raises, and the diagnostics for any other rejection.
 */
export interface DeleteSessionInjected {
  hooks: {
    /**
     * Whether this core exposes session deletion: `null` while the capability
     * probe is in flight, `false` on a core that predates it (the row is
     * hidden rather than shown as a button that fails).
     */
    capability: HostObservable<boolean | null>
  }
  /**
   * Delete a Session on the Host. Deleting the current session clears the
   * main panel into the New Session view state. A Session with running work
   * is not deleted by this call: the Host's refusal opens the stop-and-delete
   * confirmation instead.
   */
  deleteSession: (sessionId: SessionId) => void
}

/**
 * One in-flight activity family the Host reports on a running refusal, in the
 * Client's display shape: the family key and, for families with per-item
 * identity, the items' ids and labels. A family this dictionary does not know
 * renders its generic line.
 */
export interface SessionDeleteActivity {
  /** The activity family key, e.g. `turn`, `subagent`, `job`, `schedule`. */
  readonly kind: string
  /** The family's items; absent for a family without per-item identity (`turn`). */
  readonly items?: readonly { readonly id: string; readonly label?: string }[]
}

/**
 * A stop-and-delete confirmation the delete action asked for: the Host
 * refused the plain delete because this work still runs.
 */
export interface SessionDeleteConfirmRequest {
  /** Session to stop and delete. */
  sessionId: SessionId
  /** The row's display title, named in the dialog. */
  displayTitle: string
  /** What the Host reported running, in family order. */
  activity: readonly SessionDeleteActivity[]
  /** True when the Session is shared; the dialog warns that deleting removes it for everyone. */
  shared: boolean
}

/**
 * Stop-and-delete dialog share: the pending confirmation, its settlement, and
 * the delete hop that asks the Host to stop the work first.
 */
export interface SessionDeleteConfirmInjected {
  hooks: {
    /** The confirmation asked for, until the dialog consumes or cancels it. */
    deleteRequest: HostObservable<SessionDeleteConfirmRequest | null>
  }
  /** Consume or cancel the pending confirmation. */
  settleSessionDelete: () => void
  /**
   * Delete a Session after the Host stops its running work; resolves once the
   * delete is durable (the stops settle in the background).
   */
  stopAndDeleteSession: (sessionId: SessionId) => Promise<void>
}

/** Props of the "Delete" row-menu entry: owner share + this plugin's locale seat + the entry's own injected share. */
export type SessionDeleteMenuItemProps<Injected extends object = object> =
  PropsRuntime<'sidebar.workspaces.session.menu.item'>
  & PropsLocale<'deleteSession'>
  & InjectFace<Injected>

/** Props of the hover trash button: owner share + this plugin's locale seat + the entry's own injected share. */
export type SessionDeleteRowActionProps<Injected extends object = object> =
  PropsRuntime<'sidebar.workspaces.session.row.action'>
  & PropsLocale<'deleteSession'>
  & InjectFace<Injected>

/** Props of the stop-and-delete dialog entry in `shell.overlay`. */
export type SessionDeleteConfirmProps =
  PropsRuntime<'shell.overlay'>
  & PropsLocale<'deleteSession'>
  & Omit<SessionDeleteConfirmInjected, 'hooks'>
  & PropsHooks<SessionDeleteConfirmInjected['hooks']>

/** The delete toast notice: one at a time; `seq` re-keys the banner so a repeat restarts its cycle. */
export interface DeleteSessionToastState {
  /** Per-show sequence; the banner is keyed by it so an identical repeat re-runs its fade. */
  readonly seq: number
  /** Which copy the banner shows. */
  readonly kind: 'success' | 'failure'
}

/** Toast entry share: the pending notice and its dismissal. */
export interface DeleteSessionToastInjected {
  hooks: {
    /** The notice on display, until the banner fades and the owner dismisses it. */
    toast: HostObservable<DeleteSessionToastState | null>
  }
  /** Dismiss the pending notice. */
  dismissToast: () => void
}

/** Props of the delete toast entry in `shell.overlay`. */
export type DeleteSessionToastProps =
  PropsRuntime<'shell.overlay'>
  & PropsLocale<'deleteSession'>
  & Omit<DeleteSessionToastInjected, 'hooks'>
  & PropsHooks<DeleteSessionToastInjected['hooks']>

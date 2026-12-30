/**
 * The delete action: a `sidebar.workspaces.session.menu.item` row and a
 * `sidebar.workspaces.session.row.action` button over one injected behavior,
 * plus the `shell.overlay` dialog that confirms stopping a Session's running
 * work before deleting it. The diagnostics for Host rejections live in the
 * injected callbacks, not here.
 */
import { useCallback, useState } from 'react'
import {
  Button, IconTrashOutlineRegular, MenuItemButton, Modal, Tooltip,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type {
  DeleteSessionInjected, SessionDeleteActivity, SessionDeleteConfirmInjected, SessionDeleteConfirmProps,
  SessionDeleteConfirmRequest, SessionDeleteMenuItemProps, SessionDeleteRowActionProps,
} from './contract.ts'
import css from './DeleteSession.module.css'

/**
 * Menu row (order 500): delete a Session. Absent while the Session's access
 * snapshot excludes the delete action.
 * @param props - owner share, the delete share, the access Hook, and the menu open state.
 * @returns the row, or nothing when the caller may not delete this Session.
 */
export function DeleteSessionMenuItem({
  sessionId, useMenuOpenState, useSessionAccess, useCapability, deleteSession, t,
}: SessionDeleteMenuItemProps<DeleteSessionInjected>) {
  const [, setMenuOpen] = useMenuOpenState()
  const supported = useCapability(capability => capability)
  const allowed = useSessionAccess(sessionId, 'workspace/deleteSession')
  const select = useCallback(() => {
    setMenuOpen(false)
    deleteSession(sessionId)
  }, [setMenuOpen, deleteSession, sessionId])
  if (supported !== true || !allowed) return null
  return (
    <MenuItemButton
      danger
      icon={<IconTrashOutlineRegular size={14} />}
      onSelect={select}
    >
      {t('menu.deleteSession')}
    </MenuItemButton>
  )
}

/**
 * Hover button (order 300): delete a Session. Absent while the Session's
 * access snapshot excludes the delete action.
 * @param props - owner share, the access Hook, and the delete share.
 * @returns the button, or nothing when the caller may not delete this Session.
 */
export function DeleteSessionRowButton({
  sessionId, useSessionAccess, useCapability, deleteSession, t,
}: SessionDeleteRowActionProps<DeleteSessionInjected>) {
  const supported = useCapability(capability => capability)
  const allowed = useSessionAccess(sessionId, 'workspace/deleteSession')
  if (supported !== true || !allowed) return null
  return (
    <Tooltip label={t('actions.delete')} side="bottom" align="end" delayMs={500} portal>
      <button
        type="button"
        className={css.iconButton}
        aria-label={t('menu.deleteSession')}
        onClick={() => deleteSession(sessionId)}
      >
        <IconTrashOutlineRegular size={14} />
      </button>
    </Tooltip>
  )
}

/**
 * The `shell.overlay` entry: nothing while no confirmation is pending,
 * otherwise one dialog per request (keyed by the Session). Confirming asks
 * the Host to stop the listed work and delete; cancelling leaves the Session
 * running and visible.
 * @param props - the request hook, its settlement, the stop-and-delete hop, and the locale seat.
 * @returns the open dialog, or null.
 */
export function SessionDeleteConfirmDialog({
  useDeleteRequest, settleSessionDelete, stopAndDeleteSession, t,
}: SessionDeleteConfirmProps) {
  const request = useDeleteRequest(pending => pending)
  if (request === null) return null
  return (
    <DeleteConfirmForm
      key={request.sessionId}
      request={request}
      stopAndDeleteSession={stopAndDeleteSession}
      onSettle={settleSessionDelete}
      t={t}
    />
  )
}

/** One request's dialog: in-flight and error state die with it. */
function DeleteConfirmForm({ request, stopAndDeleteSession, onSettle, t }: {
  request: SessionDeleteConfirmRequest
  stopAndDeleteSession: SessionDeleteConfirmInjected['stopAndDeleteSession']
  onSettle: () => void
  t: SessionDeleteConfirmProps['t']
}) {
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const close = useCallback(() => {
    if (deleting) return
    onSettle()
  }, [deleting, onSettle])
  const confirm = useCallback(() => {
    setDeleting(true)
    setError(null)
    stopAndDeleteSession(request.sessionId).then(() => {
      setDeleting(false)
      onSettle()
    }).catch((reason: unknown) => {
      setDeleting(false)
      setError(reason instanceof Error ? reason.message : String(reason))
    })
  }, [stopAndDeleteSession, request.sessionId, onSettle])
  return (
    <Modal
      open
      onClose={close}
      closeLabel={t('close')}
      title={t('delete.confirm.title')}
      description={t('delete.confirm.desc', { title: request.displayTitle })}
      footer={(
        <>
          <Button variant="outline" disabled={deleting} onClick={close} data-modal-autofocus>{t('cancel')}</Button>
          <Button
            variant="outline"
            className={css.deleteAction}
            disabled={deleting}
            onClick={confirm}
          >
            {t('delete.confirm.action')}
          </Button>
        </>
      )}
    >
      <ul className={css.deleteActivity} aria-label={t('delete.confirm.activity')}>
        {request.activity.map((entry, index) => (
          <li key={`${entry.kind}-${String(index)}`}>{activityLine(entry, t)}</li>
        ))}
      </ul>
      {request.shared && <div className={css.deleteSharedWarning}>{t('delete.sharedWarning')}</div>}
      {deleting && <div className={css.deleteStatus} role="status">{t('delete.confirm.pending')}</div>}
      {error !== null && <div className={css.deleteError} role="alert">{error}</div>}
    </Modal>
  )
}

/**
 * One family's line: its count and the items' labels (ids when a family
 * carries no label). A family this dictionary does not know — a provider
 * merged into the kind map — falls through to the generic line.
 */
function activityLine(entry: SessionDeleteActivity, t: SessionDeleteConfirmProps['t']): string {
  const items = entry.items ?? []
  const n = items.length
  const names = items.map(item => item.label ?? item.id).join(t('delete.confirm.listSeparator'))
  const plural = n === 1 ? 'one' : 'other'
  switch (entry.kind) {
    case 'turn': return t('delete.confirm.turn')
    case 'subagent': return t(`delete.confirm.subagents.${plural}`, { n, names })
    case 'job': return t(`delete.confirm.jobs.${plural}`, { n, names })
    case 'schedule': return t(`delete.confirm.schedules.${plural}`, { n, names })
    default: return t(`delete.confirm.other.${plural}`, { kind: entry.kind, n })
  }
}

/**
 * The share action: a `sidebar.workspaces.session.menu.item` row that raises
 * the share dialog, and the `shell.overlay` dialog entry that answers it.
 * Sharing is an SSO-gateway feature: the dialog lists the gateway's signed-in
 * people and grants them live access to the Session's conversation.
 */
import { useCallback, useEffect, useMemo, useState, type MouseEvent as ReactMouseEvent } from 'react'
import { Button, IconPaperPlaneOutlineRegular, MenuItemButton, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type {
  ShareSessionInjected, SessionMenuItemProps, ShareGrant, ShareSessionDialogProps, SessionShareTarget, ShareUser,
} from '../contract/slots.ts'
import css from '../rows/WorkspaceBrowser.module.css'

/** The SSO role the page gateway injected, when this build runs behind one. */
function ssoRole(): string | undefined {
  return typeof window === 'undefined'
    ? undefined
    : (window as Window & { __DSH_SSO__?: { role?: string } }).__DSH_SSO__?.role
}

/**
 * Menu row (order 350): raise the share dialog. The row's own grants hide it
 * for a share recipient (whose instance owns no grant for a foreign
 * Session), so ownership is answered by the `session/rename` grant or by an
 * SSO admin, who sees every Session but owns none of them.
 * @param props - owner share, menu open state, access Hook, and the share request share.
 * @returns the row, or nothing for a Session the caller may not share onward.
 */
export function ShareSessionMenuItem({
  sessionId, displayTitle, useMenuOpenState, useSessionAccess, requestShareSession, t,
}: SessionMenuItemProps<ShareSessionInjected>) {
  const [, setMenuOpen] = useMenuOpenState()
  const mayShare = useSessionAccess(sessionId, 'session/rename') || ssoRole() === 'admin'
  const select = useCallback(() => {
    setMenuOpen(false)
    requestShareSession(sessionId, displayTitle)
  }, [setMenuOpen, requestShareSession, sessionId, displayTitle])
  if (!mayShare) return null
  return (
    <MenuItemButton
      icon={<IconPaperPlaneOutlineRegular />}
      onSelect={select}
    >
      {t('share')}
    </MenuItemButton>
  )
}

/**
 * The `shell.overlay` entry: nothing while no share request is pending,
 * otherwise one dialog per request (keyed by the Session, so a new request
 * starts a fresh load).
 * @param props - the request hook, its settlement, the gateway share hops, and the locale seat.
 * @returns the open dialog, or null.
 */
export function ShareSessionDialog({
  useShareRequest, settleShareSession, listShareUsers, listSessionShares, shareSession, unshareSession, t,
}: ShareSessionDialogProps) {
  const request = useShareRequest(pending => pending)
  if (request === null) return null
  return (
    <ShareForm
      key={request.sessionId}
      request={request}
      settleShareSession={settleShareSession}
      listShareUsers={listShareUsers}
      listSessionShares={listSessionShares}
      shareSession={shareSession}
      unshareSession={unshareSession}
      t={t}
    />
  )
}

/** One request's dialog: people and current grants load on mount; toggles refetch the grants. */
function ShareForm({ request, settleShareSession, listShareUsers, listSessionShares, shareSession, unshareSession, t }: {
  request: SessionShareTarget
  settleShareSession: ShareSessionDialogProps['settleShareSession']
  listShareUsers: ShareSessionDialogProps['listShareUsers']
  listSessionShares: ShareSessionDialogProps['listSessionShares']
  shareSession: ShareSessionDialogProps['shareSession']
  unshareSession: ShareSessionDialogProps['unshareSession']
  t: ShareSessionDialogProps['t']
}) {
  const [users, setUsers] = useState<ShareUser[] | null>(null)
  const [grants, setGrants] = useState<ShareGrant[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState('')
  const [pendingSub, setPendingSub] = useState<string | null>(null)
  useEffect(() => {
    let disposed = false
    const load = async () => {
      try {
        const [people, current] = await Promise.all([listShareUsers(), listSessionShares(request.sessionId)])
        if (disposed) return
        setUsers(people)
        setGrants(current)
      } catch (reason) {
        if (!disposed) setError(reason instanceof Error ? reason.message : String(reason))
      }
    }
    void load()
    return () => { disposed = true }
  }, [request.sessionId, listShareUsers, listSessionShares])
  const visible = useMemo(() => {
    if (users === null) return []
    const needle = filter.trim().toLowerCase()
    return needle === ''
      ? users
      : users.filter(user => user.name.toLowerCase().includes(needle) || user.email.toLowerCase().includes(needle))
  }, [users, filter])
  const granted = (sub: string) => grants !== null && grants.some(grant => grant.sub === sub)
  const busy = pendingSub !== null
  const close = useCallback(() => {
    if (busy) return
    settleShareSession()
  }, [busy, settleShareSession])
  const toggle = useCallback((user: ShareUser) => {
    if (pendingSub !== null) return
    setPendingSub(user.sub)
    setError(null)
    const action = granted(user.sub)
      ? unshareSession(request.sessionId, user.sub)
      : shareSession(request.sessionId, user.sub, 'edit')
    action.then(async () => {
      setGrants(await listSessionShares(request.sessionId))
      setPendingSub(null)
    }).catch((reason: unknown) => {
      setPendingSub(null)
      setError(reason instanceof Error ? reason.message : String(reason))
    })
  }, [pendingSub, grants, unshareSession, shareSession, request.sessionId, listSessionShares])
  const toggleFromEvent = useCallback((event: ReactMouseEvent<HTMLButtonElement>) => {
    const sub = event.currentTarget.dataset.sub
    if (sub === undefined) return
    const user = users?.find(candidate => candidate.sub === sub)
    if (user !== undefined) toggle(user)
  }, [users, toggle])
  return (
    <Modal
      open
      onClose={close}
      closeLabel={t('close')}
      title={t('share.session.title')}
      description={request.displayTitle}
      footer={<Button variant="outline" disabled={busy} onClick={close}>{t('close')}</Button>}
    >
      {error !== null && <div className={css.renameError} role="alert">{error}</div>}
      <input
        className={css.shareSearch}
        value={filter}
        aria-label={t('share.search.aria')}
        data-modal-autofocus
        disabled={users === null}
        placeholder={t('share.search')}
        onChange={(e) => { setFilter(e.target.value); setError(null) }}
      />
      <div className={css.shareList} role="list">
        {users === null && <div className={css.shareStatus}>{t('share.loading')}</div>}
        {users !== null && visible.length === 0 && (
          <div className={css.shareStatus}>{filter.trim() !== '' ? t('share.noMatches') : t('share.noUsers')}</div>
        )}
        {visible.map(user => (
          <div key={user.sub} className={css.shareUserRow} role="listitem">
            <span className={`${css.shareDot} ${user.online ? css.shareOnline : ''}`} aria-hidden="true" />
            <span className={css.shareUserIdentity}>
              <span className={css.shareUserName}>{user.name}</span>
              <span className={css.shareUserEmail}>{user.email}</span>
            </span>
            <Button
              variant={granted(user.sub) ? 'outline' : 'primary'}
              disabled={pendingSub !== null && pendingSub !== user.sub}
              data-sub={user.sub}
              onClick={toggleFromEvent}
            >
              {pendingSub === user.sub
                ? t('share.pending')
                : granted(user.sub) ? t('share.removeAccess') : t('share.share')}
            </Button>
          </div>
        ))}
      </div>
    </Modal>
  )
}

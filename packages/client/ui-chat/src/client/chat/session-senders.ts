// Shared-session sender names, resolved from the SSO gateway's per-session
// sender map (GET /api/sessions/{id}/senders). The gateway records every
// proxied prompt's requestId, and a durable user node's source.rpcId is that
// same requestId, so the map correlates each transcript row to its author.

import { useSyncExternalStore } from 'react'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'

export interface SessionSenderInfo {
  readonly name: string
  readonly email: string
}

interface SessionSendersState {
  readonly sessionId: string | null
  readonly byRpcId: ReadonlyMap<string, SessionSenderInfo>
}

const sendersStore = createSnapshotStore<SessionSendersState>({
  sessionId: null,
  byRpcId: new Map(),
})

/**
 * Publish the gateway's sender map for one session, replacing any previous.
 * @param sessionId - the session the map belongs to.
 * @param byRpcId - durable user rpcId to author.
 */
export function publishSessionSenders(
  sessionId: string,
  byRpcId: ReadonlyMap<string, SessionSenderInfo>,
): void {
  sendersStore.set({ sessionId, byRpcId: new Map(byRpcId) })
}

/** Drop all sender names (session switch, unmount, non-gateway context). */
export function clearSessionSenders(): void {
  sendersStore.set({ sessionId: null, byRpcId: new Map() })
}

/**
 * Resolve the display name of one durable user row's author.
 * The per-row getSnapshot makes a row re-render only when its own entry
 * changes, not when the session's map grows.
 * @param rpcId - the row's source rpcId, when it is a user-rpc source.
 * @returns the author's display name, or undefined for the viewer's own rows.
 */
export function useSessionSenderName(rpcId: string | undefined): string | undefined {
  return useSyncExternalStore(
    sendersStore.subscribe,
    () => rpcId === undefined ? undefined : sendersStore.getSnapshot().byRpcId.get(rpcId)?.name,
  )
}

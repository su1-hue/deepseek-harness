/**
 * Wire contract for the Delete session plugin, shared by the Host route and the
 * Client fetch. The Host is the only writer of session state; the Client is the
 * only caller. Every value here crosses the HTTP boundary, so it is plain JSON.
 */

/** `POST` the delete: the session to remove and whether to stop its activity first. */
export const DELETE_SESSION_PATH = '/api/delete-session/delete'
/** `GET` the capability probe: whether this core exposes `workspaceRegistry.deleteSession`. */
export const DELETE_SESSION_CAPABILITY_PATH = '/api/delete-session/capability'

/** The session-id shape the core enforces; the Host re-checks it at the wire. */
export const DELETE_SESSION_ID_PATTERN =
  /^session-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** `POST /api/delete-session/delete` request body. */
export interface DeleteSessionRequest {
  /** The session to delete. Must match {@link DELETE_SESSION_ID_PATTERN}. */
  sessionId: string
  /** Stop the session's in-flight activity before deleting (the two-phase confirm). */
  stopActivity?: boolean
}

/** `POST /api/delete-session/delete` success body. */
export interface DeleteSessionSuccess {
  deleted: true
}

/** One in-flight activity the core reports on a `session-active` refusal. */
export interface DeleteSessionActivityItem {
  /** The activity kind, e.g. `turn`, `subagent`, `job`, `schedule`. */
  kind: string
  /** Optional human-readable names for the individual in-flight items. */
  names?: string[]
}

/** A `session-active` refusal: the session is running, here is what would stop. */
export interface DeleteSessionActiveRefusal {
  code: 'session-active'
  message: string
  sessionId: string
  /** The in-flight activities the stop-and-delete would cancel. */
  activity: DeleteSessionActivityItem[]
}

/** An invalid session-id refusal (the id does not match the core pattern). */
export interface DeleteSessionIdInvalidRefusal {
  code: 'session-id-invalid'
  message: string
  sessionId: string
}

/** A not-found refusal (the session is unknown to this core). */
export interface DeleteSessionNotFoundRefusal {
  code: 'not-found'
  message: string
  sessionId: string
}

/**
 * Parse a delete response body into a discriminated outcome.
 * @param body - the decoded JSON body of the delete response.
 * @returns the outcome, or `undefined` when the body is not a recognized refusal.
 */
export function parseDeleteOutcome(body: unknown):
  | DeleteSessionSuccess
  | DeleteSessionActiveRefusal
  | DeleteSessionIdInvalidRefusal
  | DeleteSessionNotFoundRefusal
  | undefined {
  if (typeof body !== 'object' || body === null) return undefined
  const record = body as Record<string, unknown>
  if (record.deleted === true) return { deleted: true }
  if (typeof record.code !== 'string') return undefined
  if (record.code === 'session-active') {
    return {
      code: 'session-active',
      message: typeof record.message === 'string' ? record.message : '',
      sessionId: typeof record.sessionId === 'string' ? record.sessionId : '',
      activity: Array.isArray(record.activity)
        ? record.activity
          .filter((entry): entry is DeleteSessionActivityItem =>
            typeof entry === 'object' && entry !== null && 'kind' in entry)
          .map((entry) => {
            const item: DeleteSessionActivityItem = { kind: String((entry as { kind: unknown }).kind) }
            const rawNames = (entry as { names?: unknown }).names
            if (Array.isArray(rawNames)) item.names = rawNames.map(name => String(name))
            return item
          })
        : [],
    }
  }
  if (record.code === 'session-id-invalid') {
    return {
      code: 'session-id-invalid',
      message: typeof record.message === 'string' ? record.message : '',
      sessionId: typeof record.sessionId === 'string' ? record.sessionId : '',
    }
  }
  if (record.code === 'not-found') {
    return {
      code: 'not-found',
      message: typeof record.message === 'string' ? record.message : '',
      sessionId: typeof record.sessionId === 'string' ? record.sessionId : '',
    }
  }
  return undefined
}

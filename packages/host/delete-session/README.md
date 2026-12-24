# @deepseek-ai/dsh-host-delete-session

Host half of the **Delete session** plugin. One `webServer` route wraps the core
`workspaceRegistry.deleteSession` so the browser can ask for a permanent
deletion over the same-origin `/api` space, and a capability probe lets the
Client feature-detect cores that predate the core delete.

## Routes

| Method | Path                              | Purpose                                                                  |
| ------ | --------------------------------- | ------------------------------------------------------------------------ |
| `POST` | `/api/delete-session/delete`      | Delete one session; `stopActivity` stops in-flight work first.            |
| `GET`  | `/api/delete-session/capability`  | `{ supported }` — whether this core exposes `workspaceRegistry.deleteSession`. |

## Security

Every route asks the composition's `connection` service for a rejection first
(`requestRejection`): its Host/Origin fence defeats DNS rebinding and
cross-site calls, and its browser authentication (the login-token cookie) gates
every caller before any deletion is reachable. The delete route re-validates the
session-id shape at the wire (`session-<lowercase-uuid>`) because the id is
untrusted and the registry refuses to interpret a malformed id before any state
or filesystem access.

## Feature detection

Live instances still running the old core answer the capability probe with
`supported: false`, so the Client hides the menu item rather than show a button
that fails. The probe is a belt-and-suspenders complement to the Client's
`useSessionAccess(sessionId, 'workspace/deleteSession')` gate.

## Error mapping

| Core error                        | HTTP | body `code`          |
| --------------------------------- | ---- | -------------------- |
| `WorkspaceSessionIdInvalidError`  | 400  | `session-id-invalid` |
| `WorkspaceUnknownSessionError`    | 404  | `not-found`          |
| `WorkspaceActiveSessionError`     | 409  | `session-active`     |
| anything else                     | 500  | `internal`           |

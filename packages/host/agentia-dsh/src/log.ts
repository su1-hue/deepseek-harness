/**
 * agentiaDSH audit log and pending consent queue. The log is append-only
 * JSONL (one JSON object per line) shared with the SSO gateway's Python
 * module, which appends to the same file. The pending queue is a JSON array
 * of requests awaiting a human decision.
 * @module @agentia/dsh-agentia-host/log
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { appendFile } from 'node:fs/promises'
import type { ShareRequest } from './policy.ts'

/** The audit events the plugin records. */
export type AuditEventName =
  | 'share-requested'
  | 'share-decided'
  | 'share-granted'
  | 'policy-updated'
  | 'app-level-changed'
  | 'app-added'
  | 'app-connect-started'

/** One audit line. `ts` is ISO, `event` names it, the rest is free-form. */
export interface AuditEvent {
  ts: string
  event: AuditEventName
  [key: string]: unknown
}

/**
 * Append one event to the JSONL audit log, creating the home on first use.
 * @param logFile - the audit log path.
 * @param event - the event to append (without `ts` — it is stamped here).
 * @param now - the clock (injectable for tests).
 * @returns the written event (with its timestamp).
 */
export async function appendEvent(
  logFile: string,
  event: Omit<AuditEvent, 'ts'> & { event: AuditEventName },
  now: () => string = () => new Date().toISOString(),
): Promise<AuditEvent> {
  const stamped: AuditEvent = { ts: now(), ...event }
  await mkdir(dirname(logFile), { recursive: true })
  await appendFile(logFile, `${JSON.stringify(stamped)}\n`, 'utf8')
  return stamped
}

/**
 * Read the audit log, oldest first. Corrupt lines are skipped (the file is
 * shared with a Python writer and must survive partial writes).
 * @param logFile - the audit log path.
 * @param limit - when given, keep only the last `limit` events.
 * @returns the parsed events.
 */
export async function readEvents(logFile: string, limit?: number): Promise<AuditEvent[]> {
  let raw: string
  try {
    raw = await readFile(logFile, 'utf8')
  } catch {
    return []
  }
  const events: AuditEvent[] = []
  for (const line of raw.split('\n')) {
    if (line.trim() === '') continue
    try {
      const parsed = JSON.parse(line) as AuditEvent
      if (typeof parsed.ts === 'string' && typeof parsed.event === 'string') events.push(parsed)
    } catch {
      // corrupt line: skip
    }
  }
  return limit === undefined ? events : events.slice(-limit)
}

/**
 * Read the pending consent queue.
 * @param pendingFile - the queue path.
 * @returns the queued requests (empty when absent or empty).
 */
export async function readPending(pendingFile: string): Promise<ShareRequest[]> {
  let raw: string
  try {
    raw = await readFile(pendingFile, 'utf8')
  } catch {
    return []
  }
  if (raw.trim() === '') return []
  const parsed = JSON.parse(raw) as unknown
  return Array.isArray(parsed) ? parsed as ShareRequest[] : []
}

/**
 * Write the pending consent queue (full replace).
 * @param pendingFile - the queue path.
 * @param requests - the complete queue.
 * @returns the requests written.
 */
export async function writePending(pendingFile: string, requests: ShareRequest[]): Promise<ShareRequest[]> {
  await mkdir(dirname(pendingFile), { recursive: true })
  await writeFile(pendingFile, `${JSON.stringify(requests, null, 2)}\n`, 'utf8')
  return requests
}

/**
 * Remove one request from the pending queue and persist the remainder.
 * @param pendingFile - the queue path.
 * @param requestId - the id to remove.
 * @returns the remaining queue.
 */
export async function removePending(pendingFile: string, requestId: string): Promise<ShareRequest[]> {
  const remaining = (await readPending(pendingFile)).filter(r => r.requestId !== requestId)
  await writePending(pendingFile, remaining)
  return remaining
}

/**
 * agentiaDSH per-app access levels — the v2 user-facing control, enforced at
 * the tool boundary. Each application (Gmail, Drive, Docs, Sheets, Slides,
 * Chat, Keep, Apps Script, then any OAuth app) carries one of four levels:
 *
 * - `0` OFF — nothing; the app's tools are hidden.
 * - `1` READ — read-only operations.
 * - `2` DRAFT — draft-class operations only (create drafts, no send).
 * - `3` WRITE/SEND — full operations.
 *
 * The levels are per person (stored in the profile's policy file, never
 * company-wide) and app-agnostic: the same four positions apply to any app.
 * A non-connected app (`status !== 'connected'`) allows nothing, whatever its
 * level. This module is pure and is mirrored 1:1 by
 * `gateway/agentia_policy.py` (see `tests/apps.spec.ts` and the Python mirror
 * tests for the shared table).
 * @module @agentia/dsh-agentia-host/apps
 */

/** The four access levels, in ascending rank. */
export type AppLevel = 0 | 1 | 2 | 3

/** All levels, in ascending rank (the UI's toggle order). */
export const APP_LEVELS: readonly AppLevel[] = [0, 1, 2, 3]

/**
 * The class of a tool operation. Each class unlocks at one minimum level:
 * read at 1, draft at 2, write at 3.
 */
export type ToolClass = 'read' | 'draft' | 'write'

/** The minimum level that unlocks each tool class. */
export const CLASS_MIN_LEVEL: Readonly<Record<ToolClass, AppLevel>> = {
  read: 1,
  draft: 2,
  write: 3,
}

/** The connection state of one app. */
export type AppStatus = 'connected' | 'connecting' | 'off'

/** The connection source: built into the harness, or a standalone OAuth flow. */
export type AppSource = 'harness' | 'oauth'

/** The access state of one application (per person). */
export interface AppState {
  /** Stable app id (`gmail`, `drive`, …, or a custom OAuth id). */
  id: string
  /** Display name, for apps that have no built-in label. */
  name?: string
  /** Connection state. */
  status: AppStatus
  /** How the app connects. */
  source: AppSource
  /** The access level (meaningful only while connected). */
  level: AppLevel
}

/** One entry of the built-in app catalog (no per-person state yet). */
export interface AppCatalogEntry {
  id: string
  source: AppSource
  /** The level granted on first run (conservative). */
  initialLevel: AppLevel
  /** Connected out of the box (harness apps are, OAuth pilots are not). */
  initialStatus: AppStatus
}

/**
 * The built-in catalog: the Google Workspace apps "already connected via the
 * harness" (email, drive, document, sheet, slide, chat, note, script) plus the
 * Salesforce OAuth pilot. First-run levels are conservative: read on Gmail and
 * Drive, OFF on everything else.
 */
export const APP_CATALOG: readonly AppCatalogEntry[] = [
  { id: 'gmail', source: 'harness', initialLevel: 1, initialStatus: 'connected' },
  { id: 'drive', source: 'harness', initialLevel: 1, initialStatus: 'connected' },
  { id: 'docs', source: 'harness', initialLevel: 0, initialStatus: 'connected' },
  { id: 'sheets', source: 'harness', initialLevel: 0, initialStatus: 'connected' },
  { id: 'slides', source: 'harness', initialLevel: 0, initialStatus: 'connected' },
  { id: 'chat', source: 'harness', initialLevel: 0, initialStatus: 'connected' },
  { id: 'keep', source: 'harness', initialLevel: 0, initialStatus: 'connected' },
  { id: 'apps-script', source: 'harness', initialLevel: 0, initialStatus: 'connected' },
  { id: 'salesforce', source: 'oauth', initialLevel: 0, initialStatus: 'off' },
]

/**
 * Fresh per-app state for one person, from the built-in catalog.
 * @returns the app id to its state.
 */
export function defaultApps(): Record<string, AppState> {
  const apps: Record<string, AppState> = {}
  for (const entry of APP_CATALOG) {
    apps[entry.id] = {
      id: entry.id,
      status: entry.initialStatus,
      source: entry.source,
      level: entry.initialLevel,
    }
  }
  return apps
}

/** Whether a value is one of the four app levels. */
export function isAppLevel(value: unknown): value is AppLevel {
  return typeof value === 'number' && (value === 0 || value === 1 || value === 2 || value === 3)
}

/**
 * The tool-boundary gate: may a connected app perform operations of one tool
 * class at its current level? OFF (or not connected) allows nothing.
 * @param app - the app's state.
 * @param cls - the tool class the operation belongs to.
 * @returns true when the level unlocks the class and the app is connected.
 */
export function appAllows(app: AppState, cls: ToolClass): boolean {
  if (app.status !== 'connected') return false
  return app.level >= CLASS_MIN_LEVEL[cls]
}

/** The unlocked tool classes of one app, for the tool boundary and the UI. */
export function appCapabilities(app: AppState): Record<ToolClass, boolean> {
  return {
    read: appAllows(app, 'read'),
    draft: appAllows(app, 'draft'),
    write: appAllows(app, 'write'),
  }
}

/**
 * Merge stored per-app state over the built-in defaults: unknown apps are
 * added (OAuth "add app"), known apps keep their stored state, catalog apps
 * missing from the storage fall back to the catalog defaults.
 * @param stored - the raw `apps` field of a stored policy (may be absent).
 * @returns the normalized per-app state.
 */
export function mergeApps(stored: unknown): Record<string, AppState> {
  const apps = defaultApps()
  if (stored === null || typeof stored !== 'object' || Array.isArray(stored)) return apps
  for (const [id, raw] of Object.entries(stored as Record<string, unknown>)) {
    if (raw === null || typeof raw !== 'object') continue
    const r = raw as Record<string, unknown>
    if (r.status !== 'connected' && r.status !== 'connecting' && r.status !== 'off') continue
    if (!isAppLevel(r.level)) continue
    const source: AppSource = r.source === 'oauth' ? 'oauth' : 'harness'
    const base = apps[id]
    const name = typeof r.name === 'string' && r.name.length > 0 ? r.name : base?.name
    apps[id] = {
      id,
      ...(name !== undefined ? { name } : {}),
      status: r.status,
      source: base?.source ?? source,
      level: r.level,
    }
  }
  return apps
}

import { describe, expect, it } from 'vitest'
import {
  APP_CATALOG,
  APP_LEVELS,
  appAllows,
  appCapabilities,
  defaultApps,
  isAppLevel,
  mergeApps,
  type AppState,
  type ToolClass,
} from '../src/apps.ts'

function app(overrides: Partial<AppState> = {}): AppState {
  return { id: 'x', status: 'connected', source: 'harness', level: 1, ...overrides }
}

describe('defaultApps', () => {
  it('ships the built-in catalog, conservative by default', () => {
    const apps = defaultApps()
    expect(Object.keys(apps).sort()).toEqual(
      APP_CATALOG.map(c => c.id).sort(),
    )
    expect(apps.gmail).toEqual({ id: 'gmail', status: 'connected', source: 'harness', level: 1 })
    expect(apps.drive!.level).toBe(1)
    expect(apps.chat!.level).toBe(0)
    expect(apps['apps-script']!.level).toBe(0)
    expect(apps.salesforce).toEqual({ id: 'salesforce', status: 'off', source: 'oauth', level: 0 })
  })

  it('returns a fresh object on every call', () => {
    const a = defaultApps()
    a.gmail!.level = 3
    expect(defaultApps().gmail!.level).toBe(1)
  })
})

describe('isAppLevel', () => {
  it('accepts the four levels only', () => {
    for (const level of APP_LEVELS) expect(isAppLevel(level)).toBe(true)
    expect(isAppLevel(-1)).toBe(false)
    expect(isAppLevel(4)).toBe(false)
    expect(isAppLevel('2')).toBe(false)
    expect(isAppLevel(undefined)).toBe(false)
  })
})

describe('appAllows — the tool-boundary gate', () => {
  it('unlocks read at 1, draft at 2, write at 3 (shared table with the Python mirror)', () => {
    for (const level of APP_LEVELS) {
      const caps = appCapabilities(app({ level }))
      expect(caps, `level ${level}`).toEqual({
        read: level >= 1,
        draft: level >= 2,
        write: level >= 3,
      })
    }
  })

  it('allows nothing while the app is not connected', () => {
    for (const status of ['off', 'connecting'] as const) {
      const a = app({ status, level: 3 })
      for (const cls of ['read', 'draft', 'write'] as ToolClass[]) {
        expect(appAllows(a, cls), `${status}/${cls}`).toBe(false)
      }
    }
  })
})

describe('mergeApps', () => {
  it('falls back to the catalog when the storage is absent or malformed', () => {
    expect(mergeApps(undefined)).toEqual(defaultApps())
    expect(mergeApps(null)).toEqual(defaultApps())
    expect(mergeApps('junk')).toEqual(defaultApps())
    expect(mergeApps([1, 2])).toEqual(defaultApps())
  })

  it('keeps stored state, adds custom OAuth apps, keeps catalog sources', () => {
    const apps = mergeApps({
      gmail: { status: 'connected', source: 'harness', level: 3 },
      hubspot: { name: 'Hubspot', status: 'off', source: 'oauth', level: 0 },
    })
    expect(apps.gmail!.level).toBe(3)
    expect(apps.gmail!.source).toBe('harness')
    expect(apps.hubspot).toEqual({ id: 'hubspot', name: 'Hubspot', status: 'off', source: 'oauth', level: 0 })
    expect(apps.drive).toEqual({ id: 'drive', status: 'connected', source: 'harness', level: 1 })
  })

  it('skips malformed entries (bad status, bad level, non-object)', () => {
    const apps = mergeApps({
      drive: { status: 'flying', source: 'harness', level: 1 },
      docs: { status: 'connected', source: 'harness', level: 9 },
      sheets: 'nope',
    })
    expect(apps.drive).toEqual({ id: 'drive', status: 'connected', source: 'harness', level: 1 })
    expect(apps.docs!.level).toBe(0)
    expect(apps.sheets).toEqual({ id: 'sheets', status: 'connected', source: 'harness', level: 0 })
  })

  it('lets a stored name win, and keeps the catalog source for a known id', () => {
    const apps = mergeApps({ gmail: { name: 'Mail', status: 'connected', source: 'oauth', level: 0 } })
    expect(apps.gmail!.name).toBe('Mail')
    expect(apps.gmail!.source).toBe('harness')
    expect(apps.gmail!.level).toBe(0)
  })
})

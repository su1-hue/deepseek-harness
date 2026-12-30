/** Agentia access panel (v2) + sharing settings section: consent queue, share audit, policy editor. */

import { useCallback, useEffect, useState, type ReactElement } from 'react'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import {
  agentiaApi,
  type AgentiaApp,
  type AgentiaAppLevel,
  type AgentiaEvent,
  type AgentiaPendingRequest,
  type AgentiaPolicy,
} from './api.ts'
import type { AgentiaKey } from './locales.ts'
import css from './AgentiaSection.module.css'

/** Props the renderer binds for the section. */
export type AgentiaSectionProps = PropsRuntime<'settings.section'> & PropsLocale<'agentia'>

/** The four positions, in display order. */
const LEVELS: readonly AgentiaAppLevel[] = [0, 1, 2, 3]

/** Per-level copy key of the 4-position toggle. */
const LEVEL_WORDS: Record<AgentiaAppLevel, AgentiaKey> = {
  0: 'levelOff',
  1: 'levelRead',
  2: 'levelDraft',
  3: 'levelWrite',
}

/** Per-level summary word of the live line. */
const SUMMARY_WORDS: Record<AgentiaAppLevel, AgentiaKey> = {
  0: 'summaryOff',
  1: 'summaryRead',
  2: 'summaryDraft',
  3: 'summaryWrite',
}

/** Per-level active color of the toggle. */
const LEVEL_CSS: Record<AgentiaAppLevel, string | undefined> = {
  0: css.levelOff,
  1: css.levelRead,
  2: css.levelDraft,
  3: css.levelWrite,
}

/** Catalog app id → locale name key; unknown ids fall back to the stored name or id. */
const APP_NAME_KEYS: Record<string, AgentiaKey> = {
  gmail: 'appGmail',
  drive: 'appDrive',
  docs: 'appDocs',
  sheets: 'appSheets',
  slides: 'appSlides',
  chat: 'appChat',
  keep: 'appKeep',
  'apps-script': 'appAppsScript',
  salesforce: 'appSalesforce',
}

/** Format one ISO timestamp with the runtime locale (no embedded copy). */
function formatTime(value: string | undefined): string {
  if (value === undefined) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

/** The SSO identity injected by the DSH web shell (best effort, no crash without it). */
function ssoUser(): string | undefined {
  const sso = (globalThis as { __DSH_SSO__?: { sub?: string; username?: string } }).__DSH_SSO__
  if (sso === undefined) return undefined
  return sso.username ?? sso.sub
}

/** The display name of one app row (locale catalog, stored name, then id). */
function appName(t: (key: AgentiaKey) => string, app: AgentiaApp): string {
  const key = APP_NAME_KEYS[app.id]
  if (key !== undefined) return t(key)
  return app.name ?? app.id
}

/** One row of the access panel: monogram, name, source, level toggle. */
function AppRow({
  app,
  t,
  busy,
  onLevel,
  onConnect,
}: {
  app: AgentiaApp
  t: (key: AgentiaKey) => string
  busy: boolean
  onLevel: (id: string, level: AgentiaAppLevel) => void
  onConnect: (id: string) => void
}): ReactElement {
  const name = appName(t, app)
  const connected = app.status === 'connected'
  return (
    <li className={css.appRow}>
      <span className={css.monogram} aria-hidden="true">{name.charAt(0).toUpperCase()}</span>
      <div className={css.appMeta}>
        <strong>{name}</strong>
        <span className={css.sourceTag}>{app.source === 'harness' ? t('sourceHarness') : t('sourceOAuth')}</span>
      </div>
      {connected
        ? (
          <div className={css.levelToggle} role="group" aria-label={name}>
            {LEVELS.map(level => (
              <button
                key={level}
                type="button"
                className={level === app.level ? `${LEVEL_CSS[level]} ${css.levelActive}` : css.levelBtn}
                aria-pressed={level === app.level}
                disabled={busy}
                onClick={() => { onLevel(app.id, level) }}
              >
                {level} {t(LEVEL_WORDS[level])}
              </button>
            ))}
          </div>
        )
        : app.status === 'off'
          ? <button type="button" className={css.connectBtn} disabled={busy} onClick={() => { onConnect(app.id) }}>{t('connect')}</button>
          : <span className={css.connectingDot} aria-hidden="true" />}
    </li>
  )
}

/** Render one pending request row with its decision buttons. */
export function AgentiaSection({ t }: AgentiaSectionProps) {
  const [apps, setApps] = useState<Record<string, AgentiaApp> | undefined>()
  const [pending, setPending] = useState<readonly AgentiaPendingRequest[]>([])
  const [events, setEvents] = useState<readonly AgentiaEvent[]>([])
  const [policy, setPolicy] = useState<AgentiaPolicy | undefined>()
  const [error, setError] = useState<string | undefined>()
  const [notice, setNotice] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState(false)
  const [newId, setNewId] = useState('')
  const [newName, setNewName] = useState('')

  useEffect(() => {
    let cancelled = false
    const load = async (): Promise<void> => {
      try {
        const [appsState, queue, audit, active] = await Promise.all([
          agentiaApi.apps(),
          agentiaApi.pending(),
          agentiaApi.log(),
          agentiaApi.policy(),
        ])
        if (cancelled) return
        setApps(appsState.apps)
        setPending(queue.requests)
        setEvents(audit.events)
        setPolicy(active.policy)
        setError(undefined)
      } catch {
        if (!cancelled) setError(t('loadError'))
      }
    }
    void load()
    return () => { cancelled = true }
  }, [t])

  const decide = async (requestId: string, decision: 'allow' | 'deny'): Promise<void> => {
    setBusy(true)
    setNotice(undefined)
    try {
      await agentiaApi.decide(requestId, decision)
      const queue = await agentiaApi.pending()
      setPending(queue.requests)
      setNotice(t('decided'))
    } catch {
      setNotice(t('decideError'))
    } finally {
      setBusy(false)
    }
  }

  const savePolicy = async (next: AgentiaPolicy): Promise<void> => {
    setBusy(true)
    setNotice(undefined)
    try {
      await agentiaApi.savePolicy(next)
      const active = await agentiaApi.policy()
      setPolicy(active.policy)
      setNotice(t('saved'))
    } catch {
      setNotice(t('saveError'))
    } finally {
      setBusy(false)
    }
  }

  const changeLevel = async (id: string, level: AgentiaAppLevel): Promise<void> => {
    setBusy(true)
    setNotice(undefined)
    try {
      const result = await agentiaApi.setAppLevel(id, level)
      setApps(result.apps)
      setNotice(t('levelSaved'))
    } catch {
      setNotice(t('appActionError'))
    } finally {
      setBusy(false)
    }
  }

  const connect = async (id: string): Promise<void> => {
    setBusy(true)
    setNotice(undefined)
    try {
      const result = await agentiaApi.connectApp(id)
      setApps(result.apps)
      setNotice(t('connectStarted'))
    } catch {
      setNotice(t('appActionError'))
    } finally {
      setBusy(false)
    }
  }

  const add = async (): Promise<void> => {
    setBusy(true)
    setNotice(undefined)
    try {
      const result = await agentiaApi.addApp(newId, newName)
      setApps(result.apps)
      setAdding(false)
      setNewId('')
      setNewName('')
      setNotice(t('addedApp'))
    } catch {
      setNotice(t('appActionError'))
    } finally {
      setBusy(false)
    }
  }

  const appList = apps === undefined ? [] : Object.values(apps)
  const connectedApps = appList.filter(app => app.status !== 'off')
  const offApps = appList.filter(app => app.status === 'off')
  const connectingApps = appList.filter(app => app.status === 'connecting')
  const user = ssoUser()
  const summaryParts = appList.map((app) => {
    const name = appName(t, app)
    const word = app.status === 'off'
      ? t('summaryNotConnected')
      : app.status === 'connecting'
        ? t('summaryConnecting')
        : t(SUMMARY_WORDS[app.level])
    return `${name} ${word}`
  })
  const newIdValid = /^[a-z0-9-]+$/.test(newId)
  // Shared wrappers: the level toggle only renders on connected rows and the
  // connect button only on off rows, so each callback is wired once.
  const handleLevel = useCallback((id: string, level: AgentiaAppLevel) => { void changeLevel(id, level) }, [changeLevel])
  const handleConnect = useCallback((id: string) => { void connect(id) }, [connect])

  return (
    <div className={css.section}>
      <h2 className={css.heading}>{t('title')}</h2>
      <p className={css.intro}>{t('intro')}</p>
      {error !== undefined
        ? <p className={css.error} role="alert">{error}</p>
        : undefined}
      {notice !== undefined
        ? <p className={css.notice} role="status">{notice}</p>
        : undefined}

      <section className={css.block}>
        <div className={css.panelHead}>
          <div>
            <h3 className={css.blockHeading}>{t('accessTitle')}</h3>
            <p className={css.panelSub}>{t('accessSubtitle')}</p>
          </div>
          {user !== undefined ? <span className={css.userBadge}>{user}</span> : undefined}
        </div>

        {connectingApps.map(app => (
          <p key={app.id} className={css.connectingStrip} role="status">
            <span className={css.connectingDot} aria-hidden="true" />
            {t('connecting')} <strong>{appName(t, app)}</strong>
          </p>
        ))}

        {appList.length === 0
          ? <p className={css.empty}>{t('appsEmpty')}</p>
          : (
            <ul className={css.appList}>
              {connectedApps.map(app => (
                <AppRow key={app.id} app={app} t={t} busy={busy} onLevel={handleLevel} onConnect={handleConnect} />
              ))}
            </ul>
          )}

        {offApps.length > 0
          ? (
            <div className={css.moreApps}>
              <h4 className={css.blockHeading}>{t('moreApps')}</h4>
              <ul className={css.appList}>
                {offApps.map(app => (
                  <AppRow key={app.id} app={app} t={t} busy={busy} onLevel={handleLevel} onConnect={handleConnect} />
                ))}
              </ul>
            </div>
          )
          : undefined}

        {adding
          ? (
            <div className={css.addAppForm}>
              <input
                className={css.addAppInput}
                value={newId}
                placeholder={t('addAppId')}
                onChange={(event) => { setNewId(event.target.value) }}
              />
              <input
                className={css.addAppInput}
                value={newName}
                placeholder={t('addAppName')}
                onChange={(event) => { setNewName(event.target.value) }}
              />
              <button
                type="button"
                className={css.primary}
                disabled={busy || !newIdValid}
                onClick={() => { void add() }}
              >
                {t('addAppSubmit')}
              </button>
            </div>
          )
          : (
            <button type="button" className={css.ghost} onClick={() => { setAdding(true) }}>
              {t('addApp')}
            </button>
          )}

        <p className={css.summary}>
          <strong>{t('summaryNow')}:</strong>{summaryParts.length > 0 ? ` ${summaryParts.join(' · ')}` : ''}
        </p>
        <ul className={css.legend}>
          {LEVELS.map(level => (
            <li key={level} className={`${css.legendChip} ${LEVEL_CSS[level]}`}>
              {level} {t(LEVEL_WORDS[level])}
            </li>
          ))}
        </ul>
        <p className={css.perPerson}>{t('accessPerPerson')}</p>
      </section>

      <section className={css.block}>
        <h3 className={css.blockHeading}>{t('pending')}</h3>
        {pending.length === 0
          ? <p className={css.empty}>{t('pendingEmpty')}</p>
          : (
            <ul className={css.queue}>
              {pending.map(request => (
                <li key={request.requestId} className={css.request}>
                  <dl className={css.fields}>
                    <div>
                      <dt>{t('requestSource')}</dt>
                      <dd>{request.source ?? ''}</dd>
                    </div>
                    <div>
                      <dt>{t('requestTarget')}</dt>
                      <dd>{request.target?.title ?? request.target?.type ?? ''}</dd>
                    </div>
                    <div>
                      <dt>{t('requestRecipient')}</dt>
                      <dd>{request.recipient?.name ?? request.recipient?.sub ?? ''}</dd>
                    </div>
                    <div>
                      <dt>{t('requestPermission')}</dt>
                      <dd>{request.permission ?? ''}</dd>
                    </div>
                    <div>
                      <dt>{t('requestRequestedAt')}</dt>
                      <dd>{formatTime(request.requestedAt)}</dd>
                    </div>
                  </dl>
                  <div className={css.actions}>
                    <button
                      type="button"
                      className={css.approve}
                      disabled={busy}
                      onClick={() => { void decide(request.requestId, 'allow') }}
                    >
                      {t('validate')}
                    </button>
                    <button
                      type="button"
                      className={css.refuse}
                      disabled={busy}
                      onClick={() => { void decide(request.requestId, 'deny') }}
                    >
                      {t('refuse')}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
      </section>

      <section className={css.block}>
        <h3 className={css.blockHeading}>{t('log')}</h3>
        {events.length === 0
          ? <p className={css.empty}>{t('logEmpty')}</p>
          : (
            <table className={css.table}>
              <thead>
                <tr>
                  <th scope="col">{t('logTime')}</th>
                  <th scope="col">{t('logEvent')}</th>
                  <th scope="col">{t('logDetail')}</th>
                </tr>
              </thead>
              <tbody>
                {events.map((event, index) => (
                  <tr key={`${event.ts}-${index}`}>
                    <td>{formatTime(event.ts)}</td>
                    <td>{event.event}</td>
                    <td>{typeof event.requestId === 'string' ? event.requestId : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </section>

      {policy !== undefined
        ? (
          <section className={css.block}>
            <h3 className={css.blockHeading}>{t('policy')}</h3>
            <label className={css.option}>
              <input
                type="checkbox"
                checked={policy.requireConsent}
                disabled={busy}
                onChange={(event) => {
                  setPolicy({ ...policy, requireConsent: event.target.checked })
                }}
              />
              <span>
                {t('requireConsent')}
                <small>{t('requireConsentHint')}</small>
              </span>
            </label>
            <label className={css.option}>
              <input
                type="checkbox"
                checked={policy.logAll}
                disabled={busy}
                onChange={(event) => {
                  setPolicy({ ...policy, logAll: event.target.checked })
                }}
              />
              <span>
                {t('logAll')}
                <small>{t('logAllHint')}</small>
              </span>
            </label>
            <label className={css.option}>
              <span>
                {t('maxPermission')}
                <small>{t('maxPermissionHint')}</small>
              </span>
              <select
                value={policy.maxPermission}
                disabled={busy}
                onChange={(event) => {
                  setPolicy({ ...policy, maxPermission: event.target.value === 'edit' ? 'edit' : 'view' })
                }}
              >
                <option value="view">{t('permissionView')}</option>
                <option value="edit">{t('permissionEdit')}</option>
              </select>
            </label>
            <div className={css.actions}>
              <button
                type="button"
                className={css.primary}
                disabled={busy}
                onClick={() => { void savePolicy(policy) }}
              >
                {t('save')}
              </button>
            </div>
          </section>
        )
        : undefined}

      <div className={css.actions}>
        <button
          type="button"
          className={css.ghost}
          disabled={busy}
          onClick={() => {
            void agentiaApi.apps().then((state) => { setApps(state.apps) }, () => { setError(t('loadError')) })
            void agentiaApi.pending().then((queue) => { setPending(queue.requests) }, () => { setError(t('loadError')) })
            void agentiaApi.log().then((audit) => { setEvents(audit.events) }, () => undefined)
            void agentiaApi.policy().then((active) => { setPolicy(active.policy) }, () => undefined)
          }}
        >
          {t('refresh')}
        </button>
      </div>
    </div>
  )
}

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** Agentia sharing section and launcher row copy. */
    'agentia': AgentiaKey
  }
}

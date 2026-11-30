/** Agentia sharing settings section: consent queue, share audit, policy editor. */

import { useEffect, useState } from 'react'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { agentiaApi, type AgentiaEvent, type AgentiaPendingRequest, type AgentiaPolicy } from './api.ts'
import type { AgentiaKey } from './locales.ts'
import css from './AgentiaSection.module.css'

/** Props the renderer binds for the section. */
export type AgentiaSectionProps = PropsRuntime<'settings.section'> & PropsLocale<'agentia'>

/** Format one ISO timestamp with the runtime locale (no embedded copy). */
function formatTime(value: string | undefined): string {
  if (value === undefined) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

/** Render one pending request row with its decision buttons. */
export function AgentiaSection({ t }: AgentiaSectionProps) {
  const [pending, setPending] = useState<readonly AgentiaPendingRequest[]>([])
  const [events, setEvents] = useState<readonly AgentiaEvent[]>([])
  const [policy, setPolicy] = useState<AgentiaPolicy | undefined>()
  const [error, setError] = useState<string | undefined>()
  const [notice, setNotice] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    const load = async (): Promise<void> => {
      try {
        const [queue, audit, active] = await Promise.all([
          agentiaApi.pending(),
          agentiaApi.log(),
          agentiaApi.policy(),
        ])
        if (cancelled) return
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

  const savePolicy = async (): Promise<void> => {
    if (policy === undefined) return
    setBusy(true)
    setNotice(undefined)
    try {
      await agentiaApi.savePolicy(policy)
      const active = await agentiaApi.policy()
      setPolicy(active.policy)
      setNotice(t('saved'))
    } catch {
      setNotice(t('saveError'))
    } finally {
      setBusy(false)
    }
  }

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
                    <td>{event.requestId !== undefined ? String(event.requestId) : ''}</td>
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
                onClick={() => { void savePolicy() }}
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

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    /** Agentia sharing section and launcher row copy. */
    'agentia': AgentiaKey
  }
}

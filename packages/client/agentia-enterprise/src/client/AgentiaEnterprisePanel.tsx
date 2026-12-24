/**
 * Agentia Enterprise left-sidebar panel: the deployment licence (machine
 * serial, key activation, online verification, monthly/yearly extension) and
 * the acting user's Google credentials (per-user OAuth capture: open the
 * sign-in link, copy the localhost callback URL back, finish).
 * @module @agentia/dsh-agentia-enterprise-client/client/AgentiaEnterprisePanel
 */
import { useCallback, useEffect, useState, type ReactElement } from 'react'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { Button, Input, StateDot, type StateDotState } from '@deepseek-ai/dsh-client-ui-primitives'
import {
  enterpriseApi,
  type EnterpriseCredentialLevel,
  type EnterpriseLicense,
  type EnterpriseStatus,
} from './api.ts'
import css from './AgentiaEnterprisePanel.module.css'

/** Props the renderer binds for the panel. */
export type AgentiaEnterprisePanelProps = PropsRuntime<'main'> & PropsLocale<'agentia-enterprise'>

/** The panel's translate seat. */
type T = PropsLocale<'agentia-enterprise'>['t']

/** Mask a licence key, keeping the prefix and the first two chars of each group. */
function maskedKey(key: string): string {
  const parts = key.split('-')
  if (parts.length !== 5) return key
  return parts.map((group, index) => index === 0 ? group : group.slice(0, 2) + '*'.repeat(Math.max(0, group.length - 2))).join('-')
}

/** One status line of a definition list row. */
function Row({ label, value, mono }: { label: string; value: ReactElement | string; mono?: boolean }): ReactElement {
  return (
    <div className={css.row}>
      <span className={css.rowLabel}>{label}</span>
      <span className={mono ? `${css.rowValue} ${css.mono}` : css.rowValue}>{value}</span>
    </div>
  )
}

/** The licence card: serial, status, key, plan, seats, expiry, actions. */
function LicenseCard({ status, busy, t, onActivate, onVerify, onExtend, onSetServer }: {
  status: EnterpriseStatus
  busy: boolean
  t: T
  onActivate: (key: string) => void
  onVerify: () => void
  onExtend: (plan: 'monthly' | 'yearly') => void
  onSetServer: (url: string) => void
}): ReactElement {
  const [keyInput, setKeyInput] = useState('')
  const [serverInput, setServerInput] = useState(status.license.server)
  const license: EnterpriseLicense = status.license
  const statusWord =
    license.status === 'valid' ? t('statusValid')
      : license.status === 'grace' ? t('statusGrace')
        : license.status === 'expired' ? t('statusExpired')
          : t('statusUnactivated')
  const dot: StateDotState =
    license.status === 'valid' ? 'done'
      : license.status === 'grace' ? 'warning'
        : license.status === 'expired' ? 'error'
          : 'idle'

  return (
    <section className={css.card}>
      <h2 className={css.cardTitle}>{t('licenseHeading')}</h2>
      <div className={css.rows}>
        <Row label={t('serial')} value={status.machine.serial} mono />
        <div className={css.row}>
          <span className={css.rowLabel}>{t('status')}</span>
          <span className={css.rowValue}>
            <span className={css.statusValue}>
              <StateDot state={dot} />
              <span>{statusWord}</span>
            </span>
          </span>
        </div>
        <Row label={t('licenseKey')} value={license.key !== null ? maskedKey(license.key) : t('planNone')} mono />
        <Row label={t('plan')} value={license.plan === 'monthly' ? t('planMonthly') : license.plan === 'yearly' ? t('planYearly') : t('planNone')} />
        <Row label={t('seats')} value={license.seats !== null && license.seatsUsed !== null ? `${license.seatsUsed} / ${license.seats}` : t('planNone')} />
        <Row label={t('expires')} value={license.expiresAt !== null ? new Date(license.expiresAt).toLocaleDateString() : t('planNone')} />
        <Row label={t('lastVerified')} value={license.lastVerifiedAt !== null ? new Date(license.lastVerifiedAt).toLocaleDateString() : t('planNone')} />
      </div>

      {license.status === 'grace' && <p className={css.note}>{t('graceNote')}</p>}
      {license.status === 'expired' && <p className={`${css.note} ${css.noteWarn}`}>{t('expiredNote')}</p>}

      <div className={css.divider} />
      <div className={css.fieldGroup}>
        <div className={css.actions}>
          <Input
            className={css.fieldInput as string}
            value={keyInput}
            onChange={e => setKeyInput(e.target.value)}
            placeholder={t('keyPlaceholder')}
            spellCheck={false}
            disabled={busy}
          />
          <Button
            variant="primary"
            size="sm"
            disabled={busy || keyInput.trim() === ''}
            onClick={() => { onActivate(keyInput.trim()); setKeyInput('') }}
          >
            {t('activateBtn')}
          </Button>
        </div>
        <div className={css.hint}>{t('activateHint')}</div>
      </div>

      <div className={css.actions}>
        <Button size="sm" variant="outline" disabled={busy || license.status === 'unactivated'} onClick={onVerify}>
          {t('verifyBtn')}
        </Button>
        <Button size="sm" variant="outline" disabled={busy || license.status === 'unactivated'} onClick={() => onExtend('monthly')}>
          {t('extend1m')}
        </Button>
        <Button size="sm" variant="outline" disabled={busy || license.status === 'unactivated'} onClick={() => onExtend('yearly')}>
          {t('extend1y')}
        </Button>
      </div>

      <div className={css.fieldGroup}>
        <div className={css.actions}>
          <Input
            className={css.fieldInput as string}
            value={serverInput}
            onChange={e => setServerInput(e.target.value)}
            spellCheck={false}
            disabled={busy}
          />
          <Button
            size="sm"
            variant="outline"
            disabled={busy || serverInput.trim() === '' || serverInput === license.server}
            onClick={() => onSetServer(serverInput.trim())}
          >
            {t('serverSave')}
          </Button>
        </div>
        <div className={css.hint}>{t('serverHint')}</div>
      </div>
    </section>
  )
}

/** The credentials card: OAuth app config, per-user connect flow, level, disconnect. */
function CredsCard({ status, busy, authUrl, t, onConfigure, onConnect, onFinish, onLevel }: {
  status: EnterpriseStatus
  busy: boolean
  authUrl: string | null
  t: T
  onConfigure: (clientId: string, clientSecret: string) => void
  onConnect: () => void
  onFinish: (callbackUrl: string) => void
  onLevel: (level: 'none' | EnterpriseCredentialLevel) => void
}): ReactElement {
  const [pasteUrl, setPasteUrl] = useState('')
  const [clientId, setClientId] = useState('')
  const [clientSecret, setClientSecret] = useState('')
  const creds = status.credentials

  return (
    <section className={css.card}>
      <h2 className={css.cardTitle}>{t('credsHeading')}</h2>
      {!status.oauthConfigured ? (
        <div className={css.fieldGroup}>
          <div className={css.hint}>{t('oauthHint')}</div>
          <div className={css.actions}>
            <Input
              className={css.fieldInput as string}
              value={clientId}
              onChange={e => setClientId(e.target.value)}
              placeholder={t('oauthClientId')}
              spellCheck={false}
              disabled={busy}
            />
            <Input
              className={css.fieldInput as string}
              value={clientSecret}
              onChange={e => setClientSecret(e.target.value)}
              placeholder={t('oauthClientSecret')}
              spellCheck={false}
              disabled={busy}
            />
            <Button
              size="sm"
              variant="outline"
              disabled={busy || clientId.trim() === '' || clientSecret.trim() === ''}
              onClick={() => onConfigure(clientId.trim(), clientSecret.trim())}
            >
              {t('oauthSave')}
            </Button>
          </div>
        </div>
      ) : creds === null ? (
        <>
          <div className={css.muted}>{t('credsNone')}</div>
          <Button variant="primary" size="sm" disabled={busy} onClick={onConnect}>
            {t('connectBtn')}
          </Button>
        </>
      ) : (
        <>
          <div className={css.rows}>
            <Row label={t('connectedAs')} value={creds.email !== '' ? creds.email : creds.username} mono />
            <Row label={t('level')} value={creds.level === 'read' ? t('levelRead') : creds.level === 'draft' ? t('levelDraft') : t('levelWrite')} />
          </div>
          {!creds.tokenUsable && <p className={`${css.note} ${css.noteWarn}`}>{t('tokenExpired')}</p>}
          <div className={css.fieldGroup}>
            <div className={css.hint}>{t('levelHint')}</div>
            <div className={css.actions}>
              <Button size="sm" disabled={busy} onClick={() => onLevel('read')}>{t('levelRead')}</Button>
              <Button size="sm" disabled={busy} onClick={() => onLevel('draft')}>{t('levelDraft')}</Button>
              <Button size="sm" disabled={busy} onClick={() => onLevel('write')}>{t('levelWrite')}</Button>
              <Button size="sm" disabled={busy} onClick={() => onLevel('none')}>{t('disconnectBtn')}</Button>
            </div>
          </div>
        </>
      )}

      {authUrl !== null && (
        <div className={css.connectBox}>
          <div className={css.step}>{t('step1')}</div>
          <div className={css.stepLink}>
            <a href={authUrl} target="_blank" rel="noreferrer">{authUrl}</a>
          </div>
          <div className={css.step}>{t('step2')}</div>
          <div className={css.step}>{t('step3')}</div>
          <div className={css.actions}>
            <Input
              className={css.fieldInput as string}
              value={pasteUrl}
              onChange={e => setPasteUrl(e.target.value)}
              placeholder={t('pasteLabel')}
              spellCheck={false}
              disabled={busy}
            />
            <Button variant="primary" size="sm" disabled={busy || pasteUrl.trim() === ''} onClick={() => onFinish(pasteUrl.trim())}>
              {t('finishBtn')}
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}

/**
 * The Enterprise panel body.
 * @param props - main-panel runtime props plus the bound `t` seat.
 * @returns the licence and credentials cards.
 */
export function AgentiaEnterprisePanel({ t }: AgentiaEnterprisePanelProps): ReactElement {
  const [status, setStatus] = useState<EnterpriseStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [authUrl, setAuthUrl] = useState<string | null>(null)

  const refresh = useCallback(async (): Promise<void> => {
    try {
      setStatus(await enterpriseApi.status())
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const run = useCallback(async (action: () => Promise<unknown>): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      await action()
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }, [refresh])

  return (
    <div className={css.page}>
      <div className={css.pageScroll}>
        <div className={css.pageContent}>
          <div className={css.pageHeading}>
            <h1>{t('title')}</h1>
            <div className={css.headActions}>
              <Button size="sm" disabled={busy || status === null} onClick={() => void refresh()}>
                {t('refresh')}
              </Button>
            </div>
          </div>
          {error !== null && <p className={css.error}>{error}</p>}
          {status === null ? (
            <div className={css.muted}>{t('busy')}</div>
          ) : (
            <>
              <LicenseCard
                status={status}
                busy={busy}
                t={t}
                onActivate={key => void run(() => enterpriseApi.activate(key))}
                onVerify={() => void run(() => enterpriseApi.verify())}
                onExtend={plan => void run(async () => {
                  const result = await enterpriseApi.extend(plan)
                  if (result.paymentUrl !== '') window.open(result.paymentUrl, '_blank', 'noopener')
                })}
                onSetServer={url => void run(() => enterpriseApi.setServer(url))}
              />
              <CredsCard
                status={status}
                busy={busy}
                authUrl={authUrl}
                t={t}
                onConfigure={(clientId, clientSecret) => void run(() => enterpriseApi.configureOAuth(clientId, clientSecret))}
                onConnect={() => void run(async () => {
                  const result = await enterpriseApi.connect()
                  setAuthUrl(result.authUrl)
                })}
                onFinish={callbackUrl => void run(async () => {
                  await enterpriseApi.finish(callbackUrl)
                  setAuthUrl(null)
                })}
                onLevel={level => void run(async () => {
                  const result = await enterpriseApi.setLevel(level)
                  if (result.authUrl !== undefined) setAuthUrl(result.authUrl)
                })}
              />
            </>
          )}
        </div>
      </div>
    </div>
  )
}

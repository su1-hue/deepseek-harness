/**
 * Frame-wide pending-consent banner. Registered into the additive `shell.overlay`
 * slot so a queued consent request surfaces globally, not only buried in the
 * Agentia settings section. It polls the pending queue and stays hidden while
 * the queue is empty or the API is unreachable.
 */
import { useEffect, useState, type ReactElement } from 'react'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
// Type-only: pulls the layout shell's SlotMap merge (the 'shell.overlay'
// entry this banner registers into).
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import { agentiaApi } from './api.ts'
import css from './ConsentBanner.module.css'

/** Default poll period for the pending queue, in milliseconds. */
const DEFAULT_POLL_MS = 30_000

export type ConsentBannerProps = PropsRuntime<'shell.overlay'> &
  PropsLocale<'agentia'> & {
    /** Poll period override, mainly exercised by tests. */
    readonly pollMs?: number
  }

/**
 * Persistent frame-wide notice for queued consent requests.
 * @param props - the framework-bound locale seat and an optional poll period.
 * @returns the banner while the queue is non-empty; nothing otherwise.
 */
export function ConsentBanner({ t, pollMs }: ConsentBannerProps): ReactElement | null {
  const [count, setCount] = useState(0)
  const [unreachable, setUnreachable] = useState(false)

  useEffect(() => {
    let alive = true
    const load = (): void => {
      agentiaApi
        .pending()
        .then((result) => {
          if (alive) {
            setCount(result.requests.length)
            setUnreachable(false)
          }
        })
        .catch(() => {
          if (alive) setUnreachable(true)
        })
    }
    load()
    const id = setInterval(load, pollMs ?? DEFAULT_POLL_MS)
    return () => {
      alive = false
      clearInterval(id)
    }
  }, [pollMs])

  if (unreachable || count === 0) return null
  return (
    <div className={css.banner} role="status">
      <span className={css.count}>
        {count} {t('consentBanner')}
      </span>
      <span className={css.hint}>{t('consentBannerHint')}</span>
    </div>
  )
}

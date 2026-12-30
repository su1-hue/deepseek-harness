/**
 * The `shell.overlay` delete notice: nothing while no outcome is pending,
 * otherwise one banner keyed by its show sequence so an identical repeat
 * restarts its fade. A success carries the design's check glyph; a failure
 * keeps the warning tint and names that the delete did not land.
 */
import { IconWarningOutlineRegular, Toast } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { DeleteSessionToastProps } from './contract.ts'

/**
 * Render the pending delete notice, or nothing.
 * @param props - the notice hook, its dismissal, and the locale seat.
 * @returns the banner, or null while no notice is on display.
 */
export function DeleteSessionToast({ useToast, dismissToast, t }: DeleteSessionToastProps) {
  const notice = useToast(current => current)
  if (notice === null) return null
  const success = notice.kind === 'success'
  return (
    <Toast
      key={notice.seq}
      text={success ? t('delete.toast.success') : t('delete.toast.failure')}
      icon={success ? undefined : <IconWarningOutlineRegular />}
      {...(success ? { tone: 'success' as const } : {})}
      onDone={dismissToast}
    />
  )
}

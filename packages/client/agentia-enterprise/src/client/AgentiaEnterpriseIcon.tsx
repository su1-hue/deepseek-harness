/**
 * The Agentia Enterprise left-sidebar icon.
 * @module @agentia/dsh-agentia-enterprise-client/client/AgentiaEnterpriseIcon
 */
import { IconShieldOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
// Type-only: pulls the sidebar's SlotMap merge so 'sidebar.panellist' and its
// icon props (row size) type-check in this file.
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'

/**
 * Render the panel icon at the sidebar's row size.
 * @param _props - the runtime props the slot passes (row size).
 * @returns the shield outline icon.
 */
export function AgentiaEnterpriseIcon({ size }: PropsRuntime<'sidebar.panellist'>) {
  return <IconShieldOutlineRegular size={size} />
}

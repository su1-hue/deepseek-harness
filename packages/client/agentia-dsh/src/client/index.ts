/**
 * agentiaDSH surface, browser half: the Agentia settings section (consent
 * queue, share audit, policy editor) and the account launcher menu row that
 * deep-links to it. The share-request API routes live in the companion host
 * package @agentia/dsh-agentia-host.
 */

// Type-only: pulls the locale plugin's Context merge (ctx.locale).
import type {} from '@deepseek-ai/dsh-client-locale/client'
// Type-only: pulls the renderer's Context merge (ctx.slots).
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
// Type-only: the settings shell's SlotMap merge (the 'settings.section'
// entry). Cross-plugin collaboration goes through slots, never a value import
// (client bundle purity gate).
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import { AgentiaSection } from './AgentiaSection.tsx'
import { de, en, es, fr, ja, pt, ru, zh, type AgentiaKey } from './locales.ts'

/** Dictionary namespace owned by this plugin. */
const NS = 'agentia'

/** Required services (cordis fiber inject). */
export const inject = ['slots', 'locale']

/**
 * Placeholder row for `settings.launcher.menu.item`: the launcher projects
 * the row through its injected `menuItems` hook, so the registered component
 * renders nothing itself.
 */
function AgentiaLauncherRow(): null {
  return null
}

/**
 * Mount the Agentia settings section and, when the launcher declares the
 * menu-item slot, the row that deep-links to the section. The menu-item
 * registration rides `ctx.slots.inject`, so a core without the slot patch
 * simply never runs it — the section keeps working standalone.
 * @param ctx - the browser plugin context.
 */
export function apply(ctx: ClientContext): void {
  const t = ctx.locale.bind(NS)
  // The single-locale untyped form (the documented path for language-pack
  // contributions) registers each dictionary on its own. This plugin ships
  // all eight locales DSH supports, so the section renders in every language
  // the UI offers.
  ctx.effect(() => {
    const dictionaries: Array<[string, Record<AgentiaKey, string>]> = [
      ['en', en], ['fr', fr], ['zh', zh], ['ja', ja],
      ['es', es], ['de', de], ['ru', ru], ['pt', pt],
    ]
    const disposes = dictionaries.map(([locale, dict]) => ctx.locale.register(NS, locale, dict))
    return () => { for (const dispose of disposes) dispose() }
  }, 'agentia-dsh: section dictionaries')

  ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section',
    id: 'agentia',
    order: 90,
    label: () => t('nav'),
    locale: NS,
  }, AgentiaSection))

  // The account launcher declares this slot in its children table (core patch);
  // without the patch the callback never runs and the row stays absent.
  ctx.slots.inject('settings.launcher.menu.item', () => ctx.slots.register({
    name: 'settings.launcher.menu.item',
    id: 'agentia',
    order: 20,
    label: () => t('menu'),
    locale: NS,
  }, AgentiaLauncherRow))
}

/**
 * Agentia Enterprise, browser half: the left-sidebar panel (machine licence
 * management + the acting user's Google credentials) and its sidebar icon.
 * The API routes live in the companion host package
 * @agentia/dsh-agentia-enterprise-host.
 */

// Type-only: pulls the locale plugin's Context merge (ctx.locale).
import type {} from '@deepseek-ai/dsh-client-locale/client'
// Type-only: pulls the renderer's Context merge (ctx.slots).
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
// Type-only: pulls the sidebar's SlotMap merge so 'sidebar.panellist'
// registrations type-check below.
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import { AgentiaEnterpriseIcon } from './AgentiaEnterpriseIcon.tsx'
import { AgentiaEnterprisePanel } from './AgentiaEnterprisePanel.tsx'
import { de, en, es, fr, ja, pt, ru, zh, type AgentiaEnterpriseKey } from './locales.ts'

/** Dictionary namespace owned by this plugin. */
const NS = 'agentia-enterprise'

/** This panel's identity in the main-panel system: the key its body registers under. */
const PANEL_ID = 'agentia-enterprise' as MainPanelId

/**
 * Register this plugin's dictionary namespace on the slot system's type
 * surface so `PropsLocale<'agentia-enterprise'>` and the slot `locale:`
 * options below type-check against the shipped dictionaries.
 */
declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    /** Enterprise panel and sidebar-row copy. */
    'agentia-enterprise': AgentiaEnterpriseKey
  }
}

/**
 * The six locales beyond the built-in zh/en baseline, as `[id, endonym]` pairs.
 * Declared through `locale.addLanguage` so the shared language menu offers
 * them; the built-in two are never re-declared (an occupied id would throw).
 */
const EXTRA_LOCALES: Array<[string, string]> = [
  ['fr', 'Français'], ['es', 'Español'], ['de', 'Deutsch'],
  ['ru', 'Русский'], ['pt', 'Português'], ['ja', '日本語'],
]

/** Required services (cordis fiber inject). */
export const inject = ['slots', 'locale']

/**
 * Mount the Enterprise left-sidebar panel and its icon row. The panel body
 * registers into the keyed `main` slot under PANEL_ID; the icon row registers
 * into the root `sidebar.panellist` list with the same id, which is what the
 * Sidebar renders and what selecting a row activates.
 * @param ctx - the browser plugin context.
 */
export function apply(ctx: ClientContext): void {
  const t = ctx.locale.bind(NS)
  // The single-locale untyped form registers each dictionary on its own; this
  // plugin ships all eight locales DSH supports, so the panel renders in every
  // language the UI offers.
  ctx.effect(() => {
    const dictionaries: Array<[string, Record<AgentiaEnterpriseKey, string>]> = [
      ['en', en], ['fr', fr], ['zh', zh], ['ja', ja],
      ['es', es], ['de', de], ['ru', ru], ['pt', pt],
    ]
    const disposes = dictionaries.map(([locale, dict]) => ctx.locale.register(NS, locale, dict))
    return () => { for (const dispose of disposes) dispose() }
  }, 'agentia-enterprise: panel dictionaries')

  // The built-in catalog is zh/en only, so the six extra dictionaries above are
  // unreachable in the language menu unless their locale is declared.
  ctx.effect(() => {
    const known = new Set(ctx.locale.getLocale().locales.map(locale => locale.id.toLowerCase()))
    const disposes = EXTRA_LOCALES
      .filter(([id]) => !known.has(id))
      .map(([id, label]) => ctx.locale.addLanguage({ id, label, fallback: 'en' }))
    return () => { for (const dispose of disposes) dispose() }
  }, 'agentia-enterprise: selectable languages')

  // The panel body: the keyed main-slot seat the layout renders when the
  // selected panel id matches PANEL_ID.
  ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main',
    key: PANEL_ID,
    locale: NS,
  }, AgentiaEnterprisePanel))

  // The left-sidebar icon row: same id as the panel key, so a click selects
  // the panel above.
  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist',
    id: PANEL_ID,
    order: 20,
    locale: NS,
    label: () => t('panel'),
  }, AgentiaEnterpriseIcon))
}

/** What the browser half registers, and that it degrades without the core menu-item slot. */

import { Context } from '@deepseek-ai/cordis'
import { describe, expect, it } from 'vitest'
import { resolveSlotLabel } from '@deepseek-ai/dsh-client-ui-slots/client'
import { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import { apply, inject } from '../src/client/index.ts'
import { apply as hostApply } from '../src/index.ts'
import { de, en, es, fr, ja, pt, ru, zh } from '../src/client/locales.ts'

// The lane has no jsdom `window`, so browser-language detection never runs and
// a fresh LocaleRuntime opens on FALLBACK_LOCALE (en).

async function bench() {
  const ctx = new Context()
  await ctx.plugin(SlotRegistry).await()
  const locale = new LocaleRuntime(ctx)
  ctx.provide('locale', locale)
  return { ctx, slots: ctx.get('slots') as SlotRegistry, locale }
}

/** The Settings shell's root entry, declaring the section and launcher slots. */
function declareSectionSlot(slots: SlotRegistry): () => void {
  return slots.register({
    name: 'root',
    children: {
      'settings.section': { kind: 'list', scope: 'root' },
      'settings.launcher': { kind: 'single', scope: 'root' },
    },
  } as never, () => null)
}

/** The account launcher entry, declaring the menu-item slot (core patch). */
function declareLauncherSlot(slots: SlotRegistry): () => void {
  return slots.register({
    name: 'settings.launcher',
    children: { 'settings.launcher.menu.item': { kind: 'list', scope: 'root' } },
  } as never, () => null)
}

/** The shell overlay entry, declaring the frame-wide overlay list slot. */
function declareOverlaySlot(slots: SlotRegistry): () => void {
  return slots.register({
    name: 'root',
    children: { 'shell.overlay': { kind: 'list', scope: 'root' } },
  } as never, () => null)
}

describe('agentia-dsh apply', () => {
  it('keeps the host Loader entry inert', () => {
    expect(hostApply).not.toThrow()
  })

  it('declares the services it uses', () => {
    expect(inject).toEqual(['slots', 'locale'])
  })

  it('registers the Agentia section into the settings section slot', async () => {
    const { ctx, slots } = await bench()
    declareSectionSlot(slots)

    await ctx.plugin({ inject: [...inject], apply }).await()

    const section = slots.entries('settings.section')[0]!
    expect(section.options).toMatchObject({ id: 'agentia', order: 90 })
    // The nav label is a locale-following thunk; owners resolve it at read time.
    expect(resolveSlotLabel(section.options.label)).toBe('Agentia')
  })

  it('applies cleanly when the launcher slot is never declared', async () => {
    const { ctx, slots } = await bench()
    declareSectionSlot(slots)

    // A core without the patch never declares settings.launcher.menu.item; the
    // apply must not throw and the section still registers.
    await ctx.plugin({ inject: [...inject], apply }).await()
    expect(slots.entries('settings.section')).toHaveLength(1)
  })

  it('registers the launcher row when the core declares the slot after apply', async () => {
    const { ctx, slots } = await bench()
    declareSectionSlot(slots)

    await ctx.plugin({ inject: [...inject], apply }).await()
    expect(() => slots.entries('settings.launcher.menu.item')).not.toThrow()

    declareLauncherSlot(slots)
    const row = slots.entries('settings.launcher.menu.item')[0]!
    expect(row.options).toMatchObject({ id: 'agentia', order: 20 })
    expect(resolveSlotLabel(row.options.label)).toBe('Agentia sharing')
  })

  it('follows the active locale for both the nav and the row label', async () => {
    const { ctx, slots, locale } = await bench()
    declareSectionSlot(slots)
    declareLauncherSlot(slots)

    await ctx.plugin({ inject: [...inject], apply }).await()

    // French is declared by apply itself (the built-in catalog is zh/en only).
    locale.setLocale('fr')
    expect(resolveSlotLabel(slots.entries('settings.section')[0]!.options.label)).toBe('Agentia')
    expect(resolveSlotLabel(slots.entries('settings.launcher.menu.item')[0]!.options.label)).toBe('Partage Agentia')

    locale.setLocale('en')
    expect(resolveSlotLabel(slots.entries('settings.launcher.menu.item')[0]!.options.label)).toBe('Agentia sharing')
  })

  it('releases the dictionaries when the plugin is disposed', async () => {
    const { ctx, slots, locale } = await bench()
    declareSectionSlot(slots)

    const fiber = await ctx.plugin({ inject: [...inject], apply }).await()
    expect(resolveSlotLabel(slots.entries('settings.section')[0]!.options.label)).toBe('Agentia')

    await fiber.dispose()
    // The effect cleanup unregisters all eight dictionaries; t falls back to the key.
    expect(locale.bind('agentia')('nav')).toBe('nav')
  })

  it('keeps every dictionary key-parity with the English baseline', () => {
    // A missing or extra key in any language would break the typed `t` seat
    // for that locale; the baseline key set is the contract.
    const baseline = Object.keys(en).slice().sort()
    for (const dict of [fr, zh, ja, es, de, ru, pt]) {
      expect(Object.keys(dict).slice().sort()).toEqual(baseline)
    }
  })

  it('registers a dictionary for every locale the UI offers', async () => {
    const { ctx, slots, locale } = await bench()
    declareSectionSlot(slots)
    declareLauncherSlot(slots)

    await ctx.plugin({ inject: [...inject], apply }).await()
    const rowLabel = () => resolveSlotLabel(slots.entries('settings.launcher.menu.item')[0]!.options.label)

    // apply declares the six non-built-in locales itself, so every id is
    // selectable straight away (setLocale throws on an unregistered id).
    const cases: Array<[string, string]> = [
      ['en', 'Agentia sharing'],
      ['zh', 'Agentia 共享'],
      ['ja', 'Agentia シェア'],
      ['es', 'Compartir Agentia'],
      ['fr', 'Partage Agentia'],
      ['de', 'Agentia-Freigabe'],
      ['ru', 'Шаринг Agentia'],
      ['pt', 'Partilha Agentia'],
    ]
    for (const [id, expected] of cases) {
      locale.setLocale(id)
      expect(rowLabel()).toBe(expected)
    }
  })

  it('declares the six non-built-in locales through the shared catalog', async () => {
    const { ctx, locale } = await bench()
    await ctx.plugin({ inject: [...inject], apply }).await()

    // Built-in zh/en plus the six apply declares; the menu now offers all eight.
    const ids = locale.getLocale().locales.map(locale => locale.id).sort()
    expect(ids).toEqual(['de', 'en', 'es', 'fr', 'ja', 'pt', 'ru', 'zh'])
  })

  it('does not re-declare a locale another pack already registered', async () => {
    const { ctx, locale } = await bench()
    // A competing pack owns 'fr' first; apply must skip it (a second addLanguage
    // for the occupied id would throw) and leave the pre-added label untouched.
    locale.addLanguage({ id: 'fr', label: 'Français (pack)', fallback: 'en' })
    await expect(ctx.plugin({ inject: [...inject], apply })).resolves.toBeDefined()
    expect(locale.getLocale().locales.find(l => l.id === 'fr')?.label).toBe('Français (pack)')
  })

  it('registers the frame-wide consent banner into the overlay slot', async () => {
    const { ctx, slots } = await bench()
    declareOverlaySlot(slots)

    await ctx.plugin({ inject: [...inject], apply }).await()

    // The banner rides the additive shell.overlay list slot (a queued consent
    // request must surface frame-wide, not only in the Agentia section).
    const overlays = slots.entries('shell.overlay')
    const banner = overlays.find(entry => entry.options.id === 'agentia.consent-banner')
    expect(banner).toBeTruthy()
    expect(banner!.options).toMatchObject({ order: 10 })
  })

  it('skips the consent banner when the core never declares the overlay slot', async () => {
    const { ctx, slots } = await bench()
    declareSectionSlot(slots)

    // A core without the overlay declaration: the banner inject never runs, but
    // the section still registers and apply does not throw.
    await ctx.plugin({ inject: [...inject], apply }).await()
    expect(slots.entries('shell.overlay')).toHaveLength(0)
    expect(slots.entries('settings.section')).toHaveLength(1)
  })
})

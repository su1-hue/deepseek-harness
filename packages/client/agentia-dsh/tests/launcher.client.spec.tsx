// @vitest-environment jsdom
/** The launcher row registers in the menu-item slot and renders as a placeholder. */

import { cleanup, render } from '@testing-library/react'
import { createElement, type ComponentType } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import { apply, inject } from '../src/client/index.ts'

afterEach(() => {
  cleanup()
})

async function bench() {
  const ctx = new Context()
  await ctx.plugin(SlotRegistry).await()
  const locale = new LocaleRuntime(ctx)
  ctx.provide('locale', locale)
  return { ctx, slots: ctx.get('slots') as SlotRegistry }
}

/** Root and launcher entries declaring the menu-item slot. */
function declareLauncherSlot(slots: SlotRegistry): () => void {
  slots.register({
    name: 'root',
    children: { 'settings.launcher': { kind: 'single', scope: 'root' } },
  } as never, () => null)
  return slots.register({
    name: 'settings.launcher',
    children: { 'settings.launcher.menu.item': { kind: 'list', scope: 'root' } },
  } as never, () => null)
}

describe('agentia launcher row', () => {
  it('renders as a placeholder when the launcher projects it', async () => {
    const { ctx, slots } = await bench()
    declareLauncherSlot(slots)

    await ctx.plugin({ inject: [...inject], apply }).await()

    const row = slots.entries('settings.launcher.menu.item')[0]!
    expect(row.options).toMatchObject({ id: 'agentia', order: 20 })
    const view = render(createElement(row.component as ComponentType))
    expect(view.container.firstChild).toBeNull()
  })
})

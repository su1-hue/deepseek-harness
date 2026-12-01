---
description: "Browser half of Agentia: the settings section with per-app access levels, the consent queue, the audit table, and the launcher menu row."
kind: "package-reference"
---

# @agentia/dsh-agentia-client

English | [中文](README.zh.md)

## Summary

This package is the browser half of Agentia. It registers the Agentia settings section — a per-app access panel with four-level toggles, a pending consent queue, an audit table, and the policy form — plus a launcher menu row next to Settings. Every label comes from the `agentia` locale namespace in English and French. The panel consumes the host routes over same-origin fetch, and the launcher row renders nothing until the settings section opens.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

Mount the package in a DSH profile that also composes the host half. It registers the `settings.section` entry `agentia` (order 90) and the `settings.launcher.menu.item` row (order 20) through the slots plugin, and registers the `agentia` locale namespace through the locale runtime. The section panel reads `/api/agentia/apps`, `/api/agentia/pending`, and `/api/agentia/log`, and writes levels, apps, and the policy back over the same routes.

```yaml
- id: agentia
  name: '@agentia/dsh-agentia-client'
```

The launcher row renders no content; the settings section is the only visible surface. Every visible string resolves through the bound namespace, so the panel is fully localizable without touching the component.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

`apply` injects the slots and locale plugins. It registers two slot entries: a `settings.section` list entry whose component is `AgentiaSection`, and a `settings.launcher.menu.item` entry whose component renders null until the section opens. It registers the English and French dictionaries with the locale runtime and returns a disposer that unregisters both, so an unmounting profile loses the `agentia` namespace. `AgentiaSection` builds one fetch client from the page origin and drives four UI states: the app rows with one four-level select per app, the pending queue with allow and deny buttons, the audit table, and the policy form covering `requireConsent`, `logAll`, and `maxPermission`.

| File | Role |
|---|---|
| [`src/client/api.ts`](src/client/api.ts) | Typed fetch client for the host routes |
| [`src/client/locales.ts`](src/client/locales.ts) | English and French dictionaries for the `agentia` namespace |
| [`src/client/AgentiaSection.tsx`](src/client/AgentiaSection.tsx) | Settings panel: app levels, queue, audit table, policy form |
| [`src/client/AgentiaSection.module.css`](src/client/AgentiaSection.module.css) | Panel styles |
| [`src/client/index.ts`](src/client/index.ts) | Plugin registration, slot entries, and locale lifecycle |

</details>

The panel is a pure consumer of the host API; it never writes policy state itself, only the routes the host half exposes.

-----

<a id="further-exploration"></a>
## Further Exploration

- [Agentia host](../../host/agentia-dsh/README.md) — the routes and policy engine this panel consumes.
- [Slots](../ui-slots/README.md) — the slot registry these entries register into.
- [Locale](../locale/README.md) — the locale runtime the dictionaries plug into.

-----

<a id="model-experience"></a>
## Model Experience

None, as this package renders settings UI and contributes no model input.

#### KV Cache effect

None; this package neither assembles nor sends a provider request.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

These limits apply to the browser surface itself.

- **Levels are display-only** — the panel shows and edits levels, but enforcement happens at the tool boundary on the host; a stale browser can display a level the host no longer grants.
- **Two locales** — only English and French dictionaries ship; other locales fall back to the key.
- **The launcher row is a stub** — it renders null; navigation to the section relies on the settings section itself.
- **No optimistic updates** — every level change awaits the host response before the UI updates, so a slow gateway makes the panel feel slow.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>

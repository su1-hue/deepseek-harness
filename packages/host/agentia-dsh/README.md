---
description: "Per-app access levels for connected services, the sharing consent queue, and the audit log, served as HTTP routes on the DSH web server."
kind: "package-reference"
---

# @agentia/dsh-agentia-host

English | [中文](README.zh.md)

## Summary

This package installs the Agentia host half: one policy engine, one append-only audit log, and one pending consent queue, served through eight HTTP routes under `/api/agentia/` on the DSH web server. Every connected service — Gmail, Drive, Docs, Sheets, Slides, Chat, Keep, Apps Script, and custom OAuth apps — carries one of four access levels (0 OFF, 1 READ, 2 DRAFT, 3 WRITE/SEND); levels are stored per person in `~/.dsh-agentia` and enforced at the tool boundary. A Python mirror of the policy engine ships for the gateway.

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

Mount the plugin in a DSH profile through the `agentia.overlay.yml` composition. It registers eight routes on the DSH web server: `GET|PUT /api/agentia/policy`, `GET /api/agentia/pending`, `GET /api/agentia/log`, `GET /api/agentia/apps`, `POST /api/agentia/request`, `POST /api/agentia/decide`, `POST /api/agentia/apps/add`, and `POST /api/agentia/apps/connect`. State lives in `~/.dsh-agentia` (override with `AGENTIA_HOME`): `policy.json`, `shares.jsonl`, and `pending.json`.

```yaml
- id: agentia
  name: '@agentia/dsh-agentia-host'
```

Level changes audit as `app-level-changed`, new OAuth apps audit as `app-added`, and connection starts audit as `app-connect-started`. A consent decision audits as `share-decided` with the actor taken from the request body, falling back to the first `x-agentia-actor` header value.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

`apply` registers the eight route handlers as web-server effects; each handler validates its body with a Zod schema, answers JSON, and appends audit lines to `shares.jsonl`. The policy is one JSON document holding `requireConsent`, `maxPermission`, `logAll`, and the per-app access state. `defaultApps()` seeds the nine-app catalog: Gmail and Drive start connected at READ, the other harness apps start OFF, and Salesforce starts OFF as an OAuth app. `mergeApps` keeps stored state for known apps and drops unknown ids. The Python mirror `gateway/agentia_policy.py` re-implements `evaluatePolicy` with the stdlib only, so the gateway can pre-check requests without a Node process.

| File | Role |
|---|---|
| [`src/apps.ts`](src/apps.ts) | App catalog, four-level model, and the `appAllows` gate |
| [`src/policy.ts`](src/policy.ts) | Policy schema, defaults, and `evaluatePolicy` |
| [`src/log.ts`](src/log.ts) | Append-only JSONL audit and pending-queue writers |
| [`src/paths.ts`](src/paths.ts) | `~/.dsh-agentia` home resolution |
| [`src/index.ts`](src/index.ts) | Eight route handlers, Zod schemas, and `apply` |
| [`gateway/agentia_policy.py`](gateway/agentia_policy.py) | Stdlib-only Python mirror of the policy engine |

</details>

Levels are per person: the policy file never leaves the home directory, and the routes never accept a target user id.

-----

<a id="further-exploration"></a>
## Further Exploration

- [Agentia client](../../client/agentia-dsh/README.md) — the settings section and launcher row that consume these routes.
- [Slots](../../client/ui-slots/README.md) — the slot registry the client half registers into.
- [Locale](../../client/locale/README.md) — the locale runtime the client dictionaries plug into.

-----

<a id="model-experience"></a>
## Model Experience

None, as this package stores policy state and contributes no model input.

#### KV Cache effect

None; this package neither assembles nor sends a provider request.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

These limits apply to the storage and consent operation itself.

- **State is per host** — `~/.dsh-agentia` is local; two hosts do not sync policies or audit lines.
- **OAuth apps are stubs** — `apps/connect` marks an app `connecting` and audits the start, but no OAuth flow completes the connection.
- **Audit lines are append-only** — there is no rotation, pruning, or export route.
- **The Python mirror is a mirror** — it is tested against the same fixtures, but the two implementations can drift without a CI gate.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>

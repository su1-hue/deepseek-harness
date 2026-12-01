---
description: "已连接服务的按应用访问级别、共享同意队列与审计日志，作为 DSH web server 上的 HTTP 路由提供。"
kind: "package-reference"
---

# @agentia/dsh-agentia-host

[English](README.md) | 中文

## 概述

本包安装 Agentia 的宿主一半：一个策略引擎、一个只追加的审计日志和一个待同意队列，通过 DSH web server 上 `/api/agentia/` 下的八个 HTTP 路由提供。每个已连接的服务 —— Gmail、Drive、Docs、Sheets、Slides、Chat、Keep、Apps Script 和自定义 OAuth 应用 —— 都携带四个访问级别之一（0 OFF、1 READ、2 DRAFT、3 WRITE/SEND）；级别按人存储在 `~/.dsh-agentia` 中，并在工具边界执行。为网关附带一个策略引擎的 Python 镜像。

## 目录

- [使用本包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [进一步探索](#further-exploration)
- [模型体验](#model-experience)
- [已知限制与延期工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用本包

通过 `agentia.overlay.yml` 组合把插件挂载到 DSH profile 中。它在 DSH web server 上注册八个路由：`GET|PUT /api/agentia/policy`、`GET /api/agentia/pending`、`GET /api/agentia/log`、`GET /api/agentia/apps`、`POST /api/agentia/request`、`POST /api/agentia/decide`、`POST /api/agentia/apps/add` 和 `POST /api/agentia/apps/connect`。状态位于 `~/.dsh-agentia`（可用 `AGENTIA_HOME` 覆盖）：`policy.json`、`shares.jsonl` 和 `pending.json`。

```yaml
- id: agentia
  name: '@agentia/dsh-agentia-host'
```

级别变更审计为 `app-level-changed`，新增 OAuth 应用审计为 `app-added`，连接启动审计为 `app-connect-started`。同意决定审计为 `share-decided`，actor 取自请求体，回退到第一个 `x-agentia-actor` 请求头值。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现细节——点击展开</summary>

`apply` 把八个路由处理器注册为 web-server effect；每个处理器用 Zod schema 校验请求体、以 JSON 应答，并向 `shares.jsonl` 追加审计行。策略是一个 JSON 文档，保存 `requireConsent`、`maxPermission`、`logAll` 和按应用的访问状态。`defaultApps()` 初始化九个应用的目录：Gmail 和 Drive 以 READ 级别开始连接，其他 harness 应用以 OFF 开始，Salesforce 作为 OAuth 应用以 OFF 开始。`mergeApps` 保留已知应用的已存状态并丢弃未知 id。Python 镜像 `gateway/agentia_policy.py` 仅用标准库重新实现 `evaluatePolicy`，让网关无需 Node 进程即可预检请求。

| 文件 | 职责 |
|---|---|
| [`src/apps.ts`](src/apps.ts) | 应用目录、四级模型与 `appAllows` 门 |
| [`src/policy.ts`](src/policy.ts) | 策略 schema、默认值与 `evaluatePolicy` |
| [`src/log.ts`](src/log.ts) | 只追加的 JSONL 审计与待处理队列写入 |
| [`src/paths.ts`](src/paths.ts) | `~/.dsh-agentia` 主目录解析 |
| [`src/index.ts`](src/index.ts) | 八个路由处理器、Zod schema 与 `apply` |
| [`gateway/agentia_policy.py`](gateway/agentia_policy.py) | 仅标准库的策略引擎 Python 镜像 |

</details>

级别按人保存：策略文件永不离开主目录，路由也不接受目标用户 id。

-----

<a id="further-exploration"></a>
## 进一步探索

- [Agentia 客户端](../../client/agentia-dsh/README.zh.md)——消费这些路由的设置区与 launcher 行。
- [Slots](../../client/ui-slots/README.zh.md)——客户端一半注册进其中的 slot 注册表。
- [Locale](../../client/locale/README.zh.md)——客户端词典插入其中的 locale 运行时。

-----

<a id="model-experience"></a>
## 模型体验

无。本包只存储策略状态，不提供模型输入。

#### KV Cache 影响

无；本包既不组装也不发送提供方请求。

## 已知限制与延期工作

<a id="known-limitations-and-deferred-work"></a>

以下限制适用于存储与同意操作本身。

- **状态按宿主保存**——`~/.dsh-agentia` 是本地的；两个宿主不同步策略或审计行。
- **OAuth 应用是桩**——`apps/connect` 把应用标记为 `connecting` 并审计启动，但没有 OAuth 流程完成连接。
- **审计行只追加**——没有轮换、清理或导出路由。
- **Python 镜像是镜像**——它用相同夹具测试，但两个实现可能在没有 CI 门的情况下漂移。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者工作上下文——点击展开</summary>

无。

</details>

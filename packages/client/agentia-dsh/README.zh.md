---
description: "Agentia 的浏览器一半：带按应用访问级别的设置区、同意队列、审计表与 launcher 菜单行。"
kind: "package-reference"
---

# @agentia/dsh-agentia-client

[English](README.md) | 中文

## 概述

本包是 Agentia 的浏览器一半。它注册 Agentia 设置区 —— 带四级开关的按应用访问面板、待同意队列、审计表和策略表单 —— 以及 Settings 旁边的 launcher 菜单行。所有标签来自 `agentia` locale 命名空间的英文和法文词典。面板通过同源 fetch 消费宿主路由，launcher 行在设置区打开前不渲染任何内容。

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

把本包挂载到同时组合了宿主一半的 DSH profile 中。它通过 slots 插件注册 `settings.section` 条目 `agentia`（order 90）和 `settings.launcher.menu.item` 行（order 20），并通过 locale 运行时注册 `agentia` locale 命名空间。设置区面板读取 `/api/agentia/apps`、`/api/agentia/pending` 和 `/api/agentia/log`，并通过相同路由写回级别、应用和策略。

```yaml
- id: agentia
  name: '@agentia/dsh-agentia-client'
```

launcher 行不渲染任何内容；设置区是唯一可见表面。所有可见字符串都通过绑定的命名空间解析，因此无需改动组件即可完全本地化。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现细节——点击展开</summary>

`apply` 注入 slots 和 locale 插件。它注册两个 slot 条目：一个 `settings.section` 列表条目，其组件为 `AgentiaSection`；一个 `settings.launcher.menu.item` 条目，其组件在设置区打开前渲染 null。它向 locale 运行时注册英文和法文词典，并返回一个取消注册两者的 disposer，因此卸载的 profile 会失去 `agentia` 命名空间。`AgentiaSection` 从页面 origin 构建一个 fetch 客户端，并驱动四个 UI 状态：每个应用带一个四级 select 的应用行、带允许和拒绝按钮的待处理队列、审计表，以及覆盖 `requireConsent`、`logAll` 和 `maxPermission` 的策略表单。

| 文件 | 职责 |
|---|---|
| [`src/client/api.ts`](src/client/api.ts) | 宿主路由的类型化 fetch 客户端 |
| [`src/client/locales.ts`](src/client/locales.ts) | `agentia` 命名空间的英文和法文词典 |
| [`src/client/AgentiaSection.tsx`](src/client/AgentiaSection.tsx) | 设置面板：应用级别、队列、审计表、策略表单 |
| [`src/client/AgentiaSection.module.css`](src/client/AgentiaSection.module.css) | 面板样式 |
| [`src/client/index.ts`](src/client/index.ts) | 插件注册、slot 条目与 locale 生命周期 |

</details>

面板是宿主 API 的纯消费者；它本身从不写策略状态，只使用宿主一半暴露的路由。

-----

<a id="further-exploration"></a>
## 进一步探索

- [Agentia 宿主](../../host/agentia-dsh/README.zh.md)——本包消费的路由与策略引擎。
- [Slots](../ui-slots/README.zh.md)——这些条目注册进其中的 slot 注册表。
- [Locale](../locale/README.zh.md)——词典插入其中的 locale 运行时。

-----

<a id="model-experience"></a>
## 模型体验

无。本包只渲染设置 UI，不提供模型输入。

#### KV Cache 影响

无；本包既不组装也不发送提供方请求。

## 已知限制与延期工作

<a id="known-limitations-and-deferred-work"></a>

以下限制适用于浏览器表面本身。

- **级别只是展示**——面板显示和编辑级别，但执行发生在宿主的工具边界；过期的浏览器可能显示宿主已不再授予的级别。
- **只有两种 locale**——只附带英文和法文词典；其他 locale 回退到键名。
- **launcher 行是桩**——它渲染 null；进入设置区的导航依赖设置区本身。
- **没有乐观更新**——每次级别变更都等待宿主响应后才更新 UI，因此慢速网关会让面板显得迟缓。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者工作上下文——点击展开</summary>

无。

</details>

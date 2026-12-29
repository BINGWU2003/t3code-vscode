# T3 Web 与 VS Code 适配

[返回中文首页](../README.zh-CN.md) · [开发与发布指南](maintenance.md) · [版本记录](../.t3code-release.json)

当前上游正式版基线以 [.t3code-release.json](../.t3code-release.json) 为准（记录发布标签、完整提交和发布时间）。扩展和上游分别维护锁文件。

## 构建与适配流水线

1. [setup-upstream.mjs](../scripts/setup-upstream.mjs) 校验上游版本、两份 README 徽章和许可证，使用 Corepack 在子模块安装构建依赖。
2. [build-web.mjs](../scripts/build-web.mjs) 加载上游 `apps/web/vite.config.ts`，将浏览器 HTML 入口替换为 `web/bridge.ts`，固定主脚本名称，使用相对资源路径和宿主动态提供的服务地址。
3. [adapt.mjs](../scripts/adapt.mjs) 将 `~` 指向上游 Web 源码，`@vscode` 指向本地适配层。桥接和测试共用上游工作区的依赖解析规则。[补丁审计](../scripts/patches/audit.mjs) 在内存中按顺序应用替换，检查名称、目标文件、匹配次数与构建中的模块加载记录。
4. TanStack Router 会再次请求带 `?tsr-split=` 或 `?tsr-shared=` 的路由源码。补丁加载器为这些请求复用原文件的补丁，保留 Vite 对 `?raw` 和 `?url` 的处理。升级时检查路由查询参数和分包名称，[VSIX 校验](../scripts/check-vsix.mjs) 会检查首页分包的工作区线程选择和配对分包的宿主重载逻辑。
5. 上游插件生成第三方许可证清单。扩展额外收集 Ghostty、Nerd Fonts 和 Pierre Words 许可及声明，并生成 `dist/web/upstream.json`。

## 上游补丁清单

下列文件均位于上游 `apps/web/src/`。

| 功能分组 | 上游主要文件 | 适配要点 |
| --- | --- | --- |
| 路由与主题 | `appInit.tsx`、`hooks/useTheme.ts` | 固定使用 Hash 路由，监听 `body` 的 VS Code 主题类 |
| 鉴权、配对与环境管理 | `environments/primary/{auth,desktopAuth,httpLayer}.ts`、`routes/pair.tsx`、`components/auth/PairingRouteSurface.tsx`、`hostedPairing.ts`、`components/settings/ConnectionsSettings.logic.ts`、`components/settings/AddEnvironmentDialog.tsx` | 通过 `window.t3Host` 提供 Bearer 鉴权、配对与宿主重载；配对输入框改为密码类型；禁用完整配对 URL 自动填充，要求分开输入地址与一次性 Token |
| 工作区同步、侧栏与首页 | `hooks/useOpenLocalWorkspace.ts`、`components/desktop/DesktopAppActivationCoordinator.tsx`、`components/Sidebar.tsx`、`routes/_chat.index.tsx` | `workspaceNavigation` 在项目创建完成后再次检查草稿与路由，避免过期的自动操作切走会话。首次启动由 FirstRunGate 从首页跳到 `/welcome` 时保留添加请求。接入 `window.t3Host.appActivation` 并挂载 `useWorkspaceSync`；按 VS Code 工作区计算侧栏项目筛选；首页通过 `useWorkspaceLanding` 优先恢复未结束顶层会话 |
| Git 原生比较 | `components/DiffPanel.tsx` | `gitDiffHeader` 仅处理文件名点击。复用 currentLoadDiffFiles 验证补丁与完整内容，交由 nativeDiff.ts 发起 openDiff。加载失败、远程、内容不完整或超限时回退原操作，折叠与审批保持原样 |
| 文件、网页与 PR 链接 | `editorPreferences.ts`、`components/ChatMarkdown.tsx`、`localApi.ts`、`lib/openPullRequestLink.ts` | 首选编辑器为 VS Code 且本机环境时直接在当前窗口打开文件；聊天文件链接（不含目录）交由 `openChatFile` 按 `t3code.fileOpenMode` 处理，目录链接继续在 T3 右侧面板打开；外部网页与 Webview 中修饰键/中键 PR 点击交给宿主打开 |
| 输入框引用与片段跳转 | `components/chat/ChatComposer.tsx`、`components/composerContextPresentation.tsx`、`components/contextChipParts.tsx` | `composerInsert` 把上游草稿标识及是否有内容交给 `useVscodeComposerInsert`，切换草稿后拒绝旧引用；本机扩展插入的 `vscode-*` 卡片点击触发 `openQuote` 跳转并在失败时回退 Popover 预览 |
| 关于页构建信息 | `components/settings/AboutVersionTitle.tsx`、`components/settings/SettingsPanels.tsx` | 展示 Extension 版本、T3 Web 版本、短提交哈希与 `Stable` 通道，点击复制完整版本详情 |

## 链接与引用行为规则

- **聊天文件链接**：默认在 VS Code 打开工作区内文件，目录保留在 T3 面板。宿主仅对文件链接依据 `t3code.fileOpenMode`（`preview` / `auto` / `vscode`）尝试打开本机文件并返回结果，目录链接、远程文件或打开失败时保留 T3 原生预览。按住 `Ctrl`（macOS 上为 `Cmd`）单击时，沿用 T3 首选编辑器打开。
- **PR 与外部网页链接**：PR 链接优先遵循 `pullRequestLinksOpenInApp` 设置，未被详情面板接管的链接按 `browserLinkTarget` 和预览可用性处理；Webview 中带修饰键或中键的 PR 点击沿用外部打开流程，避免依赖浏览器原生新标签页。
- **本机代码片段跳转**：沿用上游原生卡片，仅由扩展插入且以 `vscode-` 为 ID 前缀的本机引用向宿主请求跳转。宿主在 VS Code `workspaceState` 中保留最近 256 条定位记录（包含 ID、原始路径、选区与内容摘要），打开前先核对原范围，失配时只接受与摘要一致且唯一的卡片原文，否则回退 T3 预览。

## 独立适配模块与测试覆盖

### Web 适配外壳（`web/`）

- [channel.ts](../web/channel.ts) 获取页面通道和 VS Code API，复用共享协议发送事件，页面隐藏时销毁 RPC 客户端。
- [bridge.ts](../web/bridge.ts) 与 [editing.ts](../web/editing.ts)：注入 `window.t3Host` 宿主桥接，并在 Webview 输入框内维持复制、粘贴、剪切、全选与撤销/重做等编辑快捷键兼容。
- [useWorkspaceSync.ts](../web/useWorkspaceSync.ts) 与 [workspaceMatch.ts](../web/workspaceMatch.ts)：等待本机项目快照就绪，处理未匹配目录与重复匹配，并在工作区变化时重算侧栏筛选（分别匹配工作树路径与项目根目录）。
- [useWorkspaceLanding.ts](../web/useWorkspaceLanding.ts)：保留上游首页等待状态与默认项目，匹配工作区后优先恢复未结束顶层会话，无可恢复会话时沿用上游新建流程。
- [useVscodeComposerInsert.ts](../web/useVscodeComposerInsert.ts)：注册与注销宿主插入监听，解析相对路径并写入文件链接或代码片段。
- [viewRequests.ts](../web/viewRequests.ts) 处理宿主请求。[runtime.ts](../web/runtime.ts) 管理页面内的输入目标和自动导航保护。[nativeDiff.ts](../web/nativeDiff.ts) 协调原生比较与上游回退。[connectionView.ts](../web/connectionView.ts) 展示连接状态。

### 扩展宿主（`src/`）

- [view.ts](../src/view.ts) 管理视图与通道，[referenceCommand.ts](../src/referenceCommand.ts) 发送引用，[workspaceController.ts](../src/workspaceController.ts) 管理项目选择、去重和重试。
- [settings.ts](../src/settings.ts) 规范化配置，[statusBar.ts](../src/statusBar.ts) 和 [diagnostics.ts](../src/diagnostics.ts) 提供连接状态和诊断。

- **协议与视图调度**：[protocol.ts](../shared/protocol.ts)（配合 [rpc.ts](../shared/rpc.ts) 校验双向请求、响应与事件，每次重建页面轮换通道）、[index.ts](../src/index.ts)、[router.ts](../src/router.ts)、[connectPage.ts](../src/connectPage.ts)。
- **服务发现与连接**：[server.ts](../src/server.ts)、[connection.ts](../src/connection.ts)。
- **编辑器、外链与工作区**：[editor.ts](../src/editor.ts)、[editorReference.ts](../src/editorReference.ts)、[insertTarget.ts](../src/insertTarget.ts)、[externalLink.ts](../src/externalLink.ts)、[workspace.ts](../src/workspace.ts)、[workspaceDecision.ts](../src/workspaceDecision.ts)。

### 回归测试（`test/`）

- **Web 与桥接**：[webHooks.test.js](../test/webHooks.test.js)、[editing.test.ts](../test/editing.test.ts)、[editorNavigation.test.js](../test/editorNavigation.test.js)、[externalBridge.test.js](../test/externalBridge.test.js)、[linkNavigation.test.js](../test/linkNavigation.test.js)、[workspaceMatch.test.ts](../test/workspaceMatch.test.ts)。
- **宿主逻辑**：[protocol.test.ts](../test/protocol.test.ts)、[server.test.ts](../test/server.test.ts)、[reconnect.test.ts](../test/reconnect.test.ts)、[editorReference.test.ts](../test/editorReference.test.ts)、[externalLink.test.ts](../test/externalLink.test.ts)、[insertTarget.test.ts](../test/insertTarget.test.ts)、[workspaceDecision.test.ts](../test/workspaceDecision.test.ts)。

## 升级必查不变量

- [check-web.mjs](../scripts/check-web.mjs) 对构建补丁和本地 Hook 共同做类型检查。升级时核对输入框标识、主环境连接状态和工作区激活参数，验证旧目标不会收到新引用。

- **`review-comment` 卡片机制**：[scripts/adapt.mjs](../scripts/adapt.mjs) 会强校验 `components/contextPresentationRegistry.ts` 中 `review-comment` 的 `details` 能力仍为 `popover`。升级上游后需确认普通引用与已发送消息的行为未被破坏。
- **引用定位缓存约定**：`workspaceState` 中的 256 条定位记录和 `vscode-` 前缀约定由 [src/editor.ts](../src/editor.ts) 与 `composerContextPresentation.tsx` 共同维护，变更时需保持两侧一致。
- **Ghostty 终端资源与样式**：沿用上游 `index.css` 的 `@source` 和终端包资源导入，VSIX 校验覆盖两个 WASM 文件、符号字体和许可。
- **上游升级与回滚**：完整命令与兼容性检查流程见 [开发与发布指南 — 同步上游](maintenance.md#同步上游)。

# T3 Web 与 VS Code 适配

[返回中文首页](../README.zh-CN.md) · [开发与发布指南](maintenance.md) · [版本记录](../.t3code-release.json)

当前上游正式版基线以 [.t3code-release.json](../.t3code-release.json) 为准（记录发布标签、完整提交和发布时间）。主仓库同时跟踪子模块提交、Web 和内部 SDK 清单、翻译配置、许可文件和 `pnpm-lock.yaml`。

## 生成与校验流水线

1. **同步与备份**（[scripts/sync.mjs](../scripts/sync.mjs)、[scripts/upstream.mjs](../scripts/upstream.mjs)）— 核对 `.t3code-release.json`、子模块提交与 tag 状态；通过 `replaceOutputs` 备份旧产物并整目录替换 `t3-web/.cache`、`t3-web/gt.config.json`、`t3-web/LICENSE.t3code` 以及 `packages/t3-sdk` 清单，排除 `*.test.*`、`*.bench.*`、`*.stories.*`，并随公共资源复制 Ghostty 和 Nerd Fonts 许可证。整目录替换会自动清理上游已删除的文件。
2. **依赖与导入重写**（[scripts/sync.mjs](../scripts/sync.mjs)、[scripts/prepare-web.mjs](../scripts/prepare-web.mjs)）— 展开上游 pnpm workspace `catalog:` 依赖版本，以锁定发布标签作为 `t3-web/package.json` 的版本号，并将 `@t3tools/*` 和 `@pierre/words/*` 导入统一改写为 `t3-sdk/*` 和 `t3-sdk/pierre-words/*`，通过 `workspace:*` 引用本地 SDK。
3. **补丁应用与回滚**（[scripts/adapt.mjs](../scripts/adapt.mjs)）— 在生成副本 `t3-web/.cache/src` 上按精确锚点应用补丁。若找不到目标片段，脚本立即报错并指出文件名；在 `pnpm sync` 流程中由 `replaceOutputs` 自动恢复旧副本（直接单独运行 `adapt.mjs` 不会自动回滚）。页面接入点按职责放在 [补丁目录](../scripts/patches)，替换前校验名称和匹配次数，缓存键包含这些模块，切勿直接手改 `t3-web/.cache/src`，否则会在下次同步时丢失。
4. **构建与一致性校验**（[t3-web/check-sdk.mjs](../t3-web/check-sdk.mjs)、[scripts/check-generated.mjs](../scripts/check-generated.mjs)）— 构建 Web 前核对已安装 `t3-sdk` 的解析路径、版本、产物和上游提交；CI 会在重新运行 `pnpm sync` 后校验 `packages/t3-sdk/package.json`、`t3-web`、`upstream/t3code` 与 Git 索引无差异，同时校验 [README.md](../README.md) 的上游版本徽章。

`t3-web/.cache/src` 和 `t3-web/.cache/public` 由构建和测试按需生成，Git 忽略整个缓存目录。缓存键包含上游提交、生成脚本和适配脚本。手写桥接与 Hook 仍在 `t3-web/` 下，直接参与构建。

## 生成目录补丁清单

以下均为 [scripts/adapt.mjs](../scripts/adapt.mjs) 在 `t3-web/.cache/src/` 下打补丁的文件：

| 功能分组 | 生成目录中的主要文件 | 适配要点 |
| --- | --- | --- |
| 翻译配置 | `i18n/locales.ts` | 从缓存目录引用 `t3-web/gt.config.json`，保持上游语言列表 |
| 路由、图标、主题与样式 | `appInit.tsx`、`components/T3AppIcon.tsx`、`hooks/useTheme.ts`、`index.css` | 固定使用 Hash 路由；改用本地 `public` 图标；监听 `body` 的 VS Code 主题类；显式扫描缓存中的样式类和本地 SDK 终端源码 |
| 鉴权、配对与环境管理 | `environments/primary/{auth,desktopAuth,httpLayer}.ts`、`routes/pair.tsx`、`components/auth/PairingRouteSurface.tsx`、`hostedPairing.ts`、`components/settings/ConnectionsSettings.logic.ts`、`components/settings/AddEnvironmentDialog.tsx` | 通过 `window.t3Host` 提供 Bearer 鉴权、配对与宿主重载；配对输入框改为密码类型；禁用完整配对 URL 自动填充，要求分开输入地址与一次性 Token |
| 工作区同步、侧栏与首页 | `components/desktop/DesktopAppActivationCoordinator.tsx`、`components/Sidebar.tsx`、`routes/_chat.index.tsx` | 接入 `window.t3Host.appActivation` 并挂载 `useWorkspaceSync`；按 VS Code 工作区计算侧栏项目筛选；首页通过 `useWorkspaceLanding` 优先恢复未结束顶层会话 |
| Git 原生比较 | `components/DiffPanel.tsx` | `gitDiffHeader` 仅处理文件名点击。复用 currentLoadDiffFiles 验证补丁与完整内容，交由 nativeDiff.js 发起 openDiff。加载失败、远程、内容不完整或超限时回退原操作，折叠与审批保持原样 |
| 文件、网页与 PR 链接 | `editorPreferences.ts`、`components/ChatMarkdown.tsx`、`localApi.ts`、`lib/openPullRequestLink.ts` | 首选编辑器为 VS Code 且本机环境时直接在当前窗口打开文件；聊天文件链接（不含目录）交由 `openChatFile` 按 `t3code.fileOpenMode` 处理，目录链接继续在 T3 右侧面板打开；外部网页与 Webview 中修饰键/中键 PR 点击交给宿主打开 |
| 输入框引用与片段跳转 | `components/chat/ChatComposer.tsx`、`components/composerContextPresentation.tsx`、`components/contextChipParts.tsx` | 挂载 `useVscodeComposerInsert` 接收宿主插入；本机扩展插入的 `vscode-*` 卡片点击触发 `openQuote` 跳转并在失败时回退 Popover 预览 |
| 关于页构建信息 | `components/settings/AboutVersionTitle.tsx`、`components/settings/SettingsPanels.tsx` | 展示 Extension 版本、T3 Web 版本、短提交哈希与 `Stable` 通道，点击复制完整版本详情 |

## 链接与引用行为规则

- **聊天文件链接**：默认在 VS Code 打开工作区内文件，目录保留在 T3 面板。宿主仅对文件链接依据 `t3code.fileOpenMode`（`preview` / `auto` / `vscode`）尝试打开本机文件并返回结果，目录链接、远程文件或打开失败时保留 T3 原生预览。按住 `Ctrl`（macOS 上为 `Cmd`）单击时，沿用 T3 首选编辑器打开。
- **PR 与外部网页链接**：PR 链接优先遵循 `pullRequestLinksOpenInApp` 设置，未被详情面板接管的链接按 `browserLinkTarget` 和预览可用性处理；Webview 中带修饰键或中键的 PR 点击沿用外部打开流程，避免依赖浏览器原生新标签页。
- **本机代码片段跳转**：沿用上游原生卡片，仅由扩展插入且以 `vscode-` 为 ID 前缀的本机引用向宿主请求跳转。宿主在 VS Code `workspaceState` 中保留最近 256 条定位记录（包含 ID、原始路径、选区与内容摘要），打开前先核对原范围，失配时只接受与摘要一致且唯一的卡片原文，否则回退 T3 预览。

## 独立适配模块与测试覆盖

### Web 适配外壳（`t3-web/` 非生成文件）

- [bridge.js](../t3-web/bridge.js) 与 [editing.ts](../t3-web/editing.ts)：注入 `window.t3Host` 宿主桥接，并在 Webview 输入框内维持复制、粘贴、剪切、全选与撤销/重做等编辑快捷键兼容。
- [useWorkspaceSync.ts](../t3-web/useWorkspaceSync.ts) 与 [workspaceMatch.js](../t3-web/workspaceMatch.js)（类型见 [workspaceMatch.d.ts](../t3-web/workspaceMatch.d.ts)）：等待本机项目快照就绪，处理未匹配目录与重复匹配，并在工作区变化时重算侧栏筛选（分别匹配工作树路径与项目根目录）。
- [useWorkspaceLanding.ts](../t3-web/useWorkspaceLanding.ts)：保留上游首页等待状态与默认项目，匹配工作区后优先恢复未结束顶层会话，无可恢复会话时沿用上游新建流程。
- [useVscodeComposerInsert.ts](../t3-web/useVscodeComposerInsert.ts)：注册与注销宿主插入监听，解析相对路径并写入文件链接或代码片段。
- [hostSdk.ts](../t3-web/hostSdk.ts)（导出供 Hook 使用的 SDK 函数）、[index.html](../t3-web/index.html)、[vite.config.mjs](../t3-web/vite.config.mjs)。

### 扩展宿主（`src/`）

- **协议与视图调度**：[protocol.ts](../shared/protocol.ts)（配合 [rpc.ts](../shared/rpc.ts) 校验双向请求、响应与事件，每次重建页面轮换通道）、[index.ts](../src/index.ts)、[router.ts](../src/router.ts)、[connectPage.ts](../src/connectPage.ts)。
- **服务发现与连接**：[server.ts](../src/server.ts)、[connection.ts](../src/connection.ts)。
- **编辑器、外链与工作区**：[editor.ts](../src/editor.ts)、[editorReference.ts](../src/editorReference.ts)、[insertTarget.ts](../src/insertTarget.ts)、[externalLink.ts](../src/externalLink.ts)、[workspace.ts](../src/workspace.ts)、[workspaceDecision.ts](../src/workspaceDecision.ts)。

### 回归测试（`test/`）

- **Web 与桥接**：[webHooks.test.js](../test/webHooks.test.js)、[editing.test.ts](../test/editing.test.ts)、[editorNavigation.test.js](../test/editorNavigation.test.js)、[externalBridge.test.js](../test/externalBridge.test.js)、[linkNavigation.test.js](../test/linkNavigation.test.js)、[workspaceMatch.test.ts](../test/workspaceMatch.test.ts)。
- **宿主逻辑**：[protocol.test.ts](../test/protocol.test.ts)、[server.test.ts](../test/server.test.ts)、[reconnect.test.ts](../test/reconnect.test.ts)、[editorReference.test.ts](../test/editorReference.test.ts)、[externalLink.test.ts](../test/externalLink.test.ts)、[insertTarget.test.ts](../test/insertTarget.test.ts)、[workspaceDecision.test.ts](../test/workspaceDecision.test.ts)。

## 升级必查不变量

- **`review-comment` 卡片机制**：[scripts/adapt.mjs](../scripts/adapt.mjs) 会强校验 `components/contextPresentationRegistry.ts` 中 `review-comment` 的 `details` 能力仍为 `popover`。升级上游后需确认普通引用与已发送消息的行为未被破坏。
- **引用定位缓存约定**：`workspaceState` 中的 256 条定位记录和 `vscode-` 前缀约定由 [src/editor.ts](../src/editor.ts) 与 `composerContextPresentation.tsx` 共同维护，变更时需保持两侧一致。
- **Ghostty 终端资源与样式**：`packages/t3-sdk` 构建需将 Ghostty 的两个 WASM 文件和符号字体复制到编译后的模块旁供 Vite 解析资源 URL，且 `t3-web/.cache/src/index.css` 的 Tailwind `@source` 必须继续扫描本地 SDK 的终端源码。
- **上游升级与回滚**：完整命令与兼容性检查流程见 [开发与发布指南 — 同步上游](maintenance.md#同步上游)。

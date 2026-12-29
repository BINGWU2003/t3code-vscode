# T3 Code VS Code 架构

## 设计边界

扩展只连接已有 T3 服务，不启动、安装或管理 Agent。宿主（`src/`）负责 VS Code 能力，共享协议（`shared/`）独立于 VS Code API；会话、草稿、审批与项目状态由上游维护，原生能力不可用时安全回退上游。扩展/视图/命令 ID、快捷键、设置旧值与 SecretStorage 键保持向后兼容。

## 连接与视图

- `src/connection.ts` 发现本机或配置服务，按环境 ID 与来源在 SecretStorage 顺序读写令牌，每个异步步骤后核对当前连接。双视图共享探测；切换配置、开始配对或关闭全部视图会取消过期任务。
- 探测周期：主环境确认在线 60s，未确认 6s，离线按 2/4/8/16/30s 退避。服务地址、身份与凭据均未变时保留页面，由上游恢复 WebSocket。
- `src/view.ts` 管理侧栏与编辑器独立页面并分配单页通道；网络不可用时 `web/connectionView.ts` 显示引导；远程文件始终留在上游预览。
- `src/statusBar.ts` 与 `src/diagnostics.ts` 复用探测流程，按发现、环境、凭据与会话阶段反馈状态，只复制允许字段，不输出原始凭据或配对链接。

## 双向协议与交互

- `shared/protocol.ts` 与 `shared/rpc.ts` 通过通道、方法与随机请求 ID 校验双向请求与结果；发送失败、超时与页面销毁会清理等待项，每次重建页面轮换通道。配置与就绪状态使用单向事件。
- 页面向宿主请求配对、选项目、打开文件或外链；`src/router.ts` 独立核对本机服务与目录，不把 Webview 输入当成授权。
- **代码引用与定位**：`src/referenceCommand.ts` 捕获选区，`src/insertTarget.ts` 等待视图就绪；`web/runtime.ts` 为当前草稿注册临时目标 ID（切换草稿即更换），收发均校验目标。扩展插入的本机片段以 `vscode-` 为 ID 前缀，宿主在 `workspaceState` 保留最近 256 条定位记录（路径、选区与摘要）；点击先校验原选区，失配时仅接受摘要一致且唯一的卡片原文，否则回退 T3 Popover 预览。
- **工作区与项目**：`src/workspaceController.ts` 共享双视图项目选择，自动添加失败后允许重试；添加项目沿用上游 `appActivation`（`complete` 返回后才回复宿主）；`autoOpenWorkspace` 控制未匹配目录的添加策略。
- **文件、外链与 Git 差异**：`fileOpenMode` 默认 `auto`（工作区内文件在 VS Code 打开，目录与远程文件留 T3 预览，`vscode` 允许确认后打开工作区外本机文件）。`src/fileAccess.ts` 核对工作区与实际路径（Git 删除文件回溯到最近存在父目录）。`src/diff.ts` 仅比较上游快照（不读工作树代替历史版本，不执行审批），上限 2,000,000 UTF-16 代码单元、最多 32 份虚拟文档，关闭即释放。PR 与外部网页链接交由宿主打开，避免 Webview 依赖原生新标签页。

## Web 构建与升级不变量

- [build-web.mjs](../scripts/build-web.mjs) 从锁定的 `upstream/t3code/apps/web` 加载上游 Vite+ 配置，将入口替换为 `web/bridge.ts`，输出相对资源与 `dist/web/upstream.json`。宿主生成的 Webview HTML 只加载 `assets/main.js` 和主样式表。
- [adapt.mjs](../scripts/adapt.mjs) 将 `~` 指向上游源码、`@vscode` 指向本地 `web/`，并通过 [audit.mjs](../scripts/patches/audit.mjs) 在内存中按顺序应用 [scripts/patches/](../scripts/patches/) 补丁（登记文件、唯一名称与匹配次数，失配或未进入构建即失败，用途见各补丁模块注释）。TanStack Router 对 `?tsr-split=` / `?tsr-shared=` 的二次请求复用原文件补丁，保留 Vite 对 `?raw` 与 `?url` 的处理。
- 升级上游时需保持以下不变量：
  - `upstream/t3code` 保持干净，版本基线以 [.t3code-release.json](../.t3code-release.json) 为准；
  - [composer.mjs](../scripts/patches/composer.mjs) 强校验 `contextPresentationRegistry.ts` 中 `review-comment` 的 `details` 能力仍为 `popover`；
  - `vscode-` 前缀与 `workspaceState` 256 条定位记录由 `src/editor.ts` 与卡片补丁两侧共同维护；
  - [check-vsix.mjs](../scripts/check-vsix.mjs) 强校验入口、懒加载路由分包（`_chat.index` 与 `pair`）、两个 Ghostty WASM、Nerd Fonts 符号字体及第三方许可。
- 升级与回滚流程见 [开发与发布指南](maintenance.md#同步上游)。

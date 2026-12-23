# T3 Web 与 VS Code 适配

当前基线为 [T3 Code v0.1.17](https://github.com/pingdotgg/t3code/releases/tag/v0.1.17)。[版本记录](../.t3code-release.json) 保存正式版标签、完整提交和发布时间。主仓库同时记录子模块提交、生成的 Web 源码、内部 SDK 清单和 pnpm 工作区锁文件。

## 生成过程

1. [同步脚本](../scripts/sync.mjs) 在本地核对标签、提交和子模块状态。从 `upstream/t3code/apps/web` 生成 `t3-web/src`、`public` 和 `gt.config.json`，复制上游许可证。当前基线排除测试、基准和 Storybook 文件后有 1,659 个源文件及 9 个上游公共资源，另附 Ghostty 和 Nerd Fonts 的许可证。整目录替换会清理上游已删除的文件。
2. 从上游工作区展开依赖版本。正式版的 Web 清单仍写着 `0.1.16`，生成时采用发布标签中的 `0.1.17`。内部包和 Pierre Words 的导入统一改为 `t3-sdk` 子路径。
3. [适配脚本](../scripts/adapt.mjs) 在生成副本上应用补丁。若找不到目标代码，脚本报出文件名并恢复旧副本。页面接入点在脚本中维护，工作区和输入框逻辑在生成目录外维护，直接修改生成目录的内容会在下次同步时丢失。
4. [构建校验](../t3-web/check-sdk.mjs) 核对已安装的 SDK 版本及其上游提交。CI 从子模块重新生成，并检查是否存在遗漏、额外文件或差异。

SDK 将 Ghostty 终端的两个 WASM 文件和符号字体复制到编译后的模块旁，供 Vite 解析资源 URL。Tailwind 从本地 SDK 的终端源码扫描样式。

## 适配范围

| 功能 | 生成目录中的主要文件 |
| --- | --- |
| Hash 路由、图标和 VS Code 主题 | `appInit.tsx`、`components/T3AppIcon.tsx`、`hooks/useTheme.ts` |
| Bearer 鉴权、配对与重载 | `environments/primary/{auth,desktopAuth,httpLayer}.ts`、`routes/pair.tsx`、`components/auth/PairingRouteSurface.tsx` |
| 侧栏筛选、首页匹配工作区和最近会话 | `components/Sidebar.tsx`、`routes/_chat.index.tsx` |
| 首选编辑器为 VS Code 时在当前窗口打开本机文件 | `editorPreferences.ts` |
| 将上游判定为外部打开的网页和 PR 链接交给 VS Code | `localApi.ts`、`lib/openPullRequestLink.ts`、`components/ChatMarkdown.tsx` |
| 插入代码引用与文件链接 | `components/chat/ChatComposer.tsx` |
| 输入框中的 VS Code 片段跳转与预览回退 | `components/composerContextPresentation.tsx`、`components/contextChipParts.tsx` |

聊天中的文件链接默认在 T3 面板预览。用户可通过 `t3code.fileOpenMode` 选择本机文件的打开方式，宿主返回打开结果，失败后仍可在原面板查看。按住 Ctrl（macOS 上为 Cmd）单击时，T3 按首选编辑器打开文件。PR 链接优先遵循 `pullRequestLinksOpenInApp` 设置，未被详情面板接管的链接按 `browserLinkTarget` 和预览可用性处理。Webview 中带修饰键或中键的 PR 点击沿用按钮的外部打开流程，避免依赖浏览器原生新标签页。

本机引用沿用原生卡片，通过引用 ID 向宿主请求跳转。VS Code 工作区状态保留最近 256 条定位记录，包含 ID、原始路径、选区和内容摘要。宿主核对选区内容后再打开文件。未命中记录或打开失败时，卡片显示原生预览。升级时需确认输入框的 `review-comment` 仍使用 `popover`，并验证普通引用和已发送消息的行为不变。

## 独立适配模块

- [工作区同步](../t3-web/useWorkspaceSync.ts) 等待本机项目快照就绪，再处理未匹配目录和重复匹配。工作区变化时重新计算侧栏筛选，单个会话的工作树路径和项目根目录分别匹配。
- [宿主协议](../src/protocol.ts) 统一请求、响应和事件。每次重新生成页面都会更换通道。连接、消息分发、编辑器操作分别由 [connection.ts](../src/connection.ts)、[router.ts](../src/router.ts)、[editor.ts](../src/editor.ts) 处理。
- [首页工作区选择](../t3-web/useWorkspaceLanding.ts) 保留上游首页的等待状态和默认项目。匹配工作区后优先恢复未结束的顶层会话，没有可恢复会话时沿用上游新建流程。
- [输入框引用](../t3-web/useVscodeComposerInsert.ts) 负责注册和注销宿主监听、解析相对路径、插入文件链接和代码片段。两个 Hook 使用的 SDK 函数由 [hostSdk.ts](../t3-web/hostSdk.ts) 导出。
- [回归测试](../test/webHooks.test.js) 覆盖启动等待、会话筛选、输入框状态和引用内容。

独立维护 [宿主桥接](../t3-web/bridge.js)、[工作区匹配](../t3-web/workspaceMatch.js) 及其类型声明、[入口](../t3-web/index.html) 和 [Vite 配置](../t3-web/vite.config.mjs)。升级命令和 SDK 选择见 [开发说明](maintenance.md#同步上游)。

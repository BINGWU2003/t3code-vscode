# T3 Code for VS Code (Unofficial)

[![T3 Code v0.1.16 Stable](https://img.shields.io/badge/T3_Code-v0.1.16_Stable-27864a)](https://github.com/pingdotgg/t3code/releases/tag/v0.1.16)

在 VS Code 侧边栏或编辑器中与 T3 Code 的编程助手对话。用 `Ctrl+Alt+L` 引用当前文件或选区，点击对话中的代码片段即可跳回本机源文件。

这是面向 Windows 的非官方客户端，需要 VS Code 1.97 或更高版本、可信工作区，以及已运行的 T3 Code 桌面端或可访问的 T3 Server。插件与桌面端共享同一服务器上的项目和正式会话，草稿、当前页面和本地偏好各自独立。

## 安装与配对

如果已安装旧版 `local-starter.t3code-vscode`，请先禁用或卸载旧版，避免命令冲突。VS Code 会将新版识别为独立扩展，需要重新配对。服务器上的项目和正式会话不受影响。

1. 在 VS Code 扩展面板搜索 `@id:BINGWU2003.t3code-vscode` 并安装。也可从 [GitHub Releases](https://github.com/BINGWU2003/t3code-vscode/releases/latest) 下载 `.vsix`，在扩展菜单选择「从 VSIX 安装」。
2. 点击活动栏的 T3 Code，或通过命令面板运行 T3 Code: Open in Editor。可将活动栏图标拖到右侧辅助侧边栏。
3. 点击「配对服务器」，选「使用本机 T3 CLI 配对」。插件调用用户目录下的官方 t3.cmd pair，使用默认客户端权限，包含文件读写、终端和 Agent 操作。无需开启局域网访问。也可在终端执行 t3 pair，手动粘贴一次性链接。只输入所选服务器生成的链接。
4. 令牌保存在 VS Code SecretStorage。Forget Pairing 清除当前服务的本地令牌，服务端撤销请在 T3 的 Sharing & access 内操作。桌面端退出后等待服务恢复即可，若凭据失效请重新配对。

默认读取 T3CODE_HOME 或 ~/.t3 下的 userdata/server-runtime.json。自定义地址在用户设置 t3code.serverUrl 填 HTTPS 源地址或本机 HTTP 地址，不带路径和凭据。远端文件不会直接作为本地文件打开。

## 使用

- Open Sidebar 和 Open in Editor 分别打开窄屏和独立编辑器。两者可查看不同会话。窄屏用左上角菜单打开项目列表。
- 首次进入首页优先匹配当前工作区已有项目，没匹配时可手动添加。
- 连接本机服务后，点击侧边栏标题最左侧的文件夹加号（Add Project），选择任意本机项目目录即可添加或打开项目，不会切换 VS Code 工作区。远程服务请使用 T3 页面内的「添加项目」。
- 在代码编辑器使用 `Ctrl+Alt+L` 或右键菜单 Reference File or Selection 引用文件或选区。插件优先使用可见的 T3 会话。如果没有可见的 T3 面板，会自动展开侧边栏，等待会话输入框就绪后插入引用。发送前请确认内容。文件链接通过 VSCode 打开，工作区外的文件需要确认。
- 连接本机服务时，点击输入框中从 VS Code 引用的代码片段，会打开原文件并选中原始范围。如果原位置的内容已变化、文件无法打开或定位记录已过期，仍可查看 T3 原生预览。
- 正式会话使用 T3 的 WebSocket 订阅。需要 T3 主机已配置对应的 Agent。Electron 专属的升级、窗口、系统托盘及云登录能力不在此包内。

## 查看内置版本

打开插件内的「设置 → 关于」，可查看扩展、T3 Web 与内置 SDK 共用的版本、上游提交和发布渠道。点击版本可复制完整信息。将 VSIX 作为 ZIP 打开，查看 `extension/dist/web/upstream.json` 可核对完整提交和上游发布时间。服务器版本由所连接的 T3 Server 决定。

## 开发

使用 Node.js 24 和 pnpm 10.27.0。扩展、Web 和内部包 `packages/t3-sdk` 共用一个 pnpm workspace 和锁文件。Web 通过 `workspace:*` 引用本地 SDK。二者从同一个上游子模块生成，版本跟随正式版标签。

```powershell
git submodule update --init --recursive
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
pnpm ext:package
```

`pnpm build` 会生成并编译 SDK、检查导出，再构建宿主和 Web。`pnpm ext:package` 自动执行构建并生成 VSIX。按 F5 启动扩展开发宿主。

### 同步上游

使用稀疏检出的旧工作区需执行 `git -C upstream/t3code sparse-checkout add packages`。`pnpm sync` 从锁定的子模块同步 SDK 清单和 Web 源码。SDK 的源码、编译产物和 WASM 在构建时生成，请在 `packages/t3-sdk/patches` 中维护补丁。

| 命令 | 用途 |
| --- | --- |
| `pnpm update:upstream --check` | 只读查询当前版本和最近 20 个正式版本，允许工作区有改动 |
| `pnpm update:upstream` | 交互选择升级或回滚目标，确认后执行。取消或选择当前版本直接退出 |
| `pnpm update:upstream --tag v0.1.16` | 非交互指定正式版，省略二次确认。可加 `--check` 仅校验目标 |

更新前请提交或 stash 修改。脚本校验 GitHub Release、远端 tag 和本地锁定记录，拒绝草稿、预发布、非标准标签以及无法与 tag 提交核对的 `target_commitish`。手动升级需要能访问 GitHub 和 npm，可设置 `GITHUB_TOKEN` 提高 API 限额。

脚本自动同步 SDK 和 Web、安装依赖、构建并测试。失败时恢复子模块、版本记录、工作区依赖和生成目录。成功后请一起审查并提交子模块、版本记录、SDK 清单、Web 和 pnpm 锁文件的变化。

适配集中在 `scripts/adapt.mjs`、`t3-web/bridge.js`、`vite.config.mjs` 和 `src/`。详见 [Web 差异说明](docs/web-diff-summary.md)。

## 自动发布到 GitHub Releases、Open VSX 和 VS Code Marketplace

首次发布前，允许 GitHub Actions 创建和批准拉取请求。两个市场分别配置发布权限，只有 Open VSX 需要在[仓库 Actions Secrets](https://github.com/BINGWU2003/t3code-vscode/settings/secrets/actions) 中保存令牌。

- **Open VSX**：登录 [Open VSX](https://open-vsx.org/)，按提示关联 Eclipse 账号并签署发布者协议，在 [Access Tokens](https://open-vsx.org/user-settings/tokens) 创建令牌，保存为 `OVSX_PAT`。首次发布时工作流会尝试创建 `BINGWU2003` 命名空间。如果已存在，令牌所属账号需要有该命名空间的发布权限。
- **VS Code Marketplace**：在[发布者管理页](https://marketplace.visualstudio.com/manage)选择 `BINGWU2003`，打开 Trusted Publishing，创建 GitHub Actions 策略。Repository owner 填 `BINGWU2003`，Repository 填 `t3code-vscode`，Workflow 填 `release.yml`，Environment 留空。仅 `marketplace` 任务具备 `id-token: write` 权限，使用 `vsce publish --oidc` 获取短期凭据。

1. 运行 `pnpm changeset`，选择 `t3code-vscode` 和版本级别，写下用户可读的更新说明。将生成的 `.changeset/*.md` 和改动一起提交。
2. 推送到 `main` 后，Changesets 自动创建或更新版本 PR。检查 PR 中的版本号和 `CHANGELOG.md`，确认后合并。无需手动改版本号或推送标签。
3. 工作流检测到根包版本变化后，运行类型检查、测试和打包，创建指向该提交的 `vX.Y.Z` 标签，并将 VSIX 和本版更新说明发布到 GitHub Releases。
4. 两个市场的发布任务独立运行，各自下载该版本的 VSIX，核对 SHA-256 后发布。已发布的版本会跳过。未配置 `OVSX_PAT` 时跳过 Open VSX 发布。

如果市场发布失败，GitHub Release 会保留。修复凭据或策略后，在该次 Actions 运行中选择 **Re-run failed jobs**，无需重新打包或修改版本号。

## 手动发布到 VS Code Marketplace

1. 在 [Marketplace 管理页](https://marketplace.visualstudio.com/manage) 核对发布者 ID 与根目录 `package.json` 的 `publisher` 一致。每个版本号只能发布一次。
2. 运行 `pnpm ext:package`，在 VS Code 中从生成的 VSIX 安装并完成下方验收。
3. 在管理页上传已验收的 VSIX，或按[官方发布指南](https://code.visualstudio.com/api/working-with-extensions/publishing-extension)配置凭据后，在 PowerShell 中运行以下命令发布同一个文件。

```powershell
$manifest = Get-Content -Raw package.json | ConvertFrom-Json
pnpm ext:publish "./$($manifest.name)-$($manifest.version).vsix"
```

## 验收

在测试用 T3 服务中添加空项目。先从插件发送一条无工具调用的消息，再用 t3 thread list 与 t3 thread show 核对。通过 t3 thread send 发回另一条消息，确认插件无需刷新即可看到。测试服务使用单独的 --base-dir，确保 CLI 和插件目标一致。最后关闭服务再恢复，检查离线提示和重新连接。

T3 源码许可见 t3-web/LICENSE.t3code。本项目未获官方背书。

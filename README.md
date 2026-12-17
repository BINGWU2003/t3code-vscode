# T3 Code for VSCode

[![T3 Code v0.1.16 Stable](https://img.shields.io/badge/T3_Code-v0.1.16_Stable-27864a)](https://github.com/pingdotgg/t3code/releases/tag/v0.1.16) [![T3 SDK 0.2.2](https://img.shields.io/badge/T3_SDK-0.2.2-2563eb)](https://www.npmjs.com/package/t3-sdk/v/0.2.2)

非官方 Windows 客户端。插件只连接已有服务，项目和正式会话由同一个 T3 Server 管理。草稿、当前页面和本地偏好各自独立。

## 安装与配对

1. 从 [GitHub Releases](https://github.com/BINGWU2003/t3code-vscode/releases/latest) 下载最新的 `t3code-vscode-<版本号>.vsix`，在 VS Code 1.97 或更高版本的扩展菜单选择「从 VSIX 安装」。打开可信工作区和 T3 Code 桌面端。
2. 点击活动栏的 T3 Code，或通过命令面板运行 T3 Code: Open in Editor。可将活动栏图标拖到右侧辅助侧边栏。
3. 点击「配对服务器」，选「使用本机 T3 CLI 配对」。插件调用用户目录下的官方 t3.cmd pair，使用默认客户端权限，包含文件读写、终端和 Agent 操作。无需开启局域网访问。也可在终端执行 t3 pair，手动粘贴一次性链接。只输入所选服务器生成的链接。
4. 令牌保存在 VSCode SecretStorage。Forget Pairing 清除当前服务的本地令牌，服务端撤销请在 T3 的 Sharing & access 内操作。桌面端退出后等待服务恢复即可，若凭据失效请重新配对。

默认读取 T3CODE_HOME 或 ~/.t3 下的 userdata/server-runtime.json。自定义地址在用户设置 t3code.serverUrl 填 HTTPS 源地址或本机 HTTP 地址，不带路径和凭据。远端文件不会直接作为本地文件打开。

## 使用

- Open Sidebar 和 Open in Editor 分别打开窄屏和独立编辑器。两者可查看不同会话。窄屏用左上角菜单打开项目列表。
- 首次进入首页优先匹配当前工作区已有项目，没匹配时可手动添加。
- 在代码编辑器使用 `Ctrl+Alt+L` 引用文件或选区，也可使用右键菜单 Reference File or Selection，向已打开的输入框插入文件路径和所选内容。发送前请确认内容。文件链接通过 VSCode 打开，工作区外的文件需要确认。
- 连接本机服务时，点击输入框中从 VS Code 引用的代码片段，会打开原文件并选中原始范围。如果原位置的内容已变化、文件无法打开或定位记录已过期，仍可查看 T3 原生预览。
- 正式会话使用 T3 的 WebSocket 订阅。需要 T3 主机已配置对应的 Agent。Electron 专属的升级、窗口、系统托盘及云登录能力不在此包内。

## 查看内置版本

打开插件内的「设置 → 关于」，可查看扩展、T3 Web、SDK 版本、上游提交和发布渠道。点击版本可复制完整信息。将 VSIX 作为 ZIP 打开，查看 `extension/dist/web/upstream.json` 可核对完整提交和上游发布时间。服务器版本由所连接的 T3 Server 决定。

## 开发

在仓库根目录使用 Node.js 24、npm 和 pnpm 10.27.0。上游 T3 Code 通过 `upstream/t3code` Git Submodule 固定到 `.t3code-release.json` 中的正式 Release。Web 依赖固定为 npm 的精确 `t3-sdk` 版本，并与上游提交校验一致。

```powershell
pnpm install --frozen-lockfile
npm --prefix t3-web ci --legacy-peer-deps
pnpm lint
pnpm typecheck
pnpm test
pnpm ext:package
```

宿主和 Web 客户端分别由 pnpm 和 npm 管理。若 Vite 报找不到 `@generaltranslation/compiler`，请先执行上面的 npm 安装命令。`pnpm build` 构建宿主和 Web，`pnpm ext:package` 会自动构建并在根目录生成 VSIX。按 F5 启动扩展开发宿主。

### 同步上游

首次获取源码时执行 `git submodule update --init --recursive`。`pnpm sync` 只从当前锁定的稳定版 Submodule 生成 Web UI，适合 CI 和离线构建。

| 命令 | 用途 |
| --- | --- |
| `pnpm update:upstream --check` | 只读查询当前版本和最近 20 个正式版本，允许工作区有改动 |
| `pnpm update:upstream` | 交互选择升级或回滚目标，确认后执行。取消或选择当前版本直接退出 |
| `pnpm update:upstream --tag v0.1.16 --sdk 0.2.2` | 非交互指定正式版与 SDK，省略二次确认。可加 `--check` 仅校验目标 |

更新前请提交或 stash 修改。脚本校验 GitHub Release、远端 tag 和本地锁定记录，拒绝草稿、预发布、非标准标签以及无法与 tag 提交核对的 `target_commitish`。手动升级需要能访问 GitHub 和 npm，可设置 `GITHUB_TOKEN` 提高 API 限额。

SDK 必须与目标版本来自同一个上游提交。可用 `--sdk` 指定精确版本，未指定时先查本仓库版本历史，再尝试 npm 的 `latest`。如缺少对应 SDK，请先在 SDK 仓库发布。同步、安装 Web 依赖或构建失败时会恢复子模块检出、生成文件、版本记录、依赖和构建目录。成功后请一起审查并提交 `upstream/t3code`、`.t3code-release.json` 和 `t3-web/` 的变化。

适配集中在 `scripts/adapt.mjs`、`t3-web/bridge.js`、`vite.config.mjs` 和 `src/`。详见 [Web 差异说明](docs/web-diff-summary.md)。

## 发布到 GitHub Releases

1. 运行 `pnpm changeset`，选择 `t3code-vscode` 和版本级别，写下用户可读的更新说明。将生成的 `.changeset/*.md` 和改动一起提交。
2. 推送到 `main` 后，Changesets 自动创建或更新版本 PR。检查 PR 中的版本号和 `CHANGELOG.md`，确认后合并。无需手动改版本号或推送标签。
3. 工作流检测到根包版本变化后，运行类型检查、测试和打包，创建指向该提交的 `vX.Y.Z` 标签，并将 VSIX 和本版更新说明发布到 GitHub Releases。下载附件后可按上面的安装步骤验证。

仓库需允许 GitHub Actions 创建和批准拉取请求。工作流使用内置的 `GITHUB_TOKEN` 创建 PR，由维护者合并。当前仅发布到 GitHub Releases，未启用 Marketplace、Open VSX 或 npm 发布。

## 验收

在测试用 T3 服务中添加空项目。先从插件发送一条无工具调用的消息，再用 t3 thread list 与 t3 thread show 核对。通过 t3 thread send 发回另一条消息，确认插件无需刷新即可看到。测试服务使用单独的 --base-dir，确保 CLI 和插件目标一致。最后关闭服务再恢复，检查离线提示和重新连接。

T3 源码许可见 t3-web/LICENSE.t3code。本项目未获官方背书。

# 开发与发布指南

[返回中文首页](../README.zh-CN.md) · [Web 差异说明](web-diff-summary.md)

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
| `pnpm update:upstream --tag v0.1.17` | 非交互指定正式版，省略二次确认。可加 `--check` 仅校验目标 |

更新前请提交或 stash 修改。脚本校验 GitHub Release、远端 tag 和本地锁定记录，拒绝草稿、预发布、非标准标签以及无法与 tag 提交核对的 `target_commitish`。手动升级需要能访问 GitHub 和 npm，可设置 `GITHUB_TOKEN` 提高 API 限额。

脚本自动同步 SDK 和 Web、安装依赖、构建并测试。失败时恢复子模块、版本记录、工作区依赖和生成目录。成功后请一起审查并提交子模块、版本记录、SDK 清单、Web 和 pnpm 锁文件的变化。

适配集中在 `scripts/adapt.mjs`、`t3-web/bridge.js`、`vite.config.mjs` 和 `src/`。详见 [Web 差异说明](web-diff-summary.md)。

### 上游兼容性检查

[Upstream compatibility](../.github/workflows/upstream.yml) 每天 UTC 06:23 查询 GitHub 标记的最新正式版，也可以从 Actions 手动运行。版本与锁定记录相同时，升级脚本校验版本后退出。版本不同时，脚本在临时运行器上校验标签和提交、同步 Web 与 SDK、安装依赖、构建并运行测试。工作流只有读取权限，不提交或发布升级结果。

检查失败时，先查看日志中首个报错的文件。Web 补丁失配时对照上游变更调整 [适配脚本](../scripts/adapt.mjs)，SDK 补丁失配时检查 [补丁目录](../packages/t3-sdk/patches)。通过检查后仍需在 VS Code 中验证工作区切换、会话恢复和文件引用。

## 自动发布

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

## VS Code 集成测试

运行 `pnpm build` 后执行 `pnpm test:integration`。测试使用临时 T3 数据目录、工作区、配对码和独立 VS Code 配置。它会启动本机服务及扩展开发窗口，验证配对、自动添加项目、编辑操作、文件和选区引用以及文件跳转，不发送助手消息。

可将 `VSCODE_TEST_EXE` 指向本机 VS Code 可执行文件，未设置时测试工具会下载 VS Code。Windows 默认尝试桌面端内置的 T3 CLI，其他环境使用 PATH 中的 `t3`。也可设置 `T3_TEST_CLI` 指向与锁定版本匹配的可执行文件。测试需要图形环境。

## 验收

在测试用 T3 服务中添加空项目。先从插件发送一条无工具调用的消息，再用 `t3 thread list` 与 `t3 thread show` 核对。通过 `t3 thread send` 发回另一条消息，确认插件无需刷新即可看到。测试服务使用单独的 `--base-dir`，确保 CLI 和插件目标一致。最后关闭服务再恢复，检查离线提示和重新连接。

# 开发与发布指南

[English README](../README.md) · [中文首页](../README.zh-CN.md) · [Web 差异说明](web-diff-summary.md) · [更新日志](../CHANGELOG.md)

## 仓库结构与常用脚本

| 路径 | 职责 |
| --- | --- |
| `src/` | VS Code 扩展宿主源码（服务发现、配对鉴权、Webview 通信、编辑器与工作区操作） |
| `shared/` | 双端消息协议、运行时校验与请求生命周期 |
| `t3-web/` | 独立 Web 适配外壳（`bridge.js`、Hook、`vite.config.mjs`），上游源码和静态资源仅在本地 `t3-web/.cache/` 生成 |
| `packages/t3-sdk/` | 从上游子模块构建的内部 SDK；手工维护的补丁位于 `packages/t3-sdk/patches/` |
| `scripts/` | 上游同步、源码适配、生成一致性校验与集成测试脚本 |
| `test/` | 宿主逻辑、桥接与 Web Hook 单元测试 |
| `upstream/t3code` | 锁定的上游 T3 Code Git 子模块 |
| `.t3code-release.json` | 当前锁定的上游正式版标签、完整提交与发布时间 |

| 命令 | 用途 |
| --- | --- |
| `pnpm build` | 构建 `t3-sdk`、打包扩展宿主（`tsdown`）、校验 SDK 并构建 `t3-web` |
| `pnpm build:extension` | 单独编译宿主。tsdown 会清空 dist，随后需要构建 Web |
| `pnpm build:web` | 复用已构建的 SDK，校验并构建页面，兼容命令为 `pnpm dev:web` |
| `pnpm check:vsix` | 校验本地包的清单、上游记录、静态文件、许可证及打包范围 |
| `pnpm dev` | 执行完整构建后开启扩展宿主 watch 模式 |
| `pnpm lint` | 运行 ESLint 检查（`pnpm format` 可自动修复） |
| `pnpm typecheck` | 运行 TypeScript 类型检查（`tsc --noEmit`） |
| `pnpm test` | 运行 `test/` 单元测试、上游脚本测试与 `t3-sdk` 测试 |
| `pnpm test:integration` | 运行真实 VS Code 与本地 T3 服务的端到端集成测试 |
| `pnpm sync` | 更新 SDK 和 Web 清单、配置及许可，并强制重建 Web 缓存和适配补丁 |
| `pnpm update:upstream` | 查询、校验并交互式升级或回滚上游正式版基线 |
| `pnpm ext:package` | 自动执行 `pnpm build` 并打包 VSIX（`--no-dependencies --githubBranch main`） |
| `pnpm changeset` | 生成待发布的 `.changeset/*.md` 变更说明 |

## 本地开发与构建

使用 Node.js 24 和 pnpm 10.27.0。扩展、Web 和内部包 `packages/t3-sdk` 共用一个 pnpm workspace 和锁文件，`t3-web` 通过 `workspace:*` 引用本地 SDK。SDK 与 Web 从同一个上游子模块生成，版本跟随正式版标签。

```powershell
git submodule update --init --recursive
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
pnpm ext:package
```

`pnpm test` 和 Web 构建会自动准备 `t3-web/.cache/`。锁定提交、生成脚本或适配脚本变化时自动重建。若缓存被手动修改或损坏，运行 `pnpm sync` 重新生成。

`pnpm build` 会先生成并编译 `t3-sdk`、校验导出，再构建扩展宿主与 Web。`pnpm ext:package` 自动执行构建并输出 VSIX。在 VS Code 中按 `F5` 可启动扩展开发宿主调试。

## 测试与验收

### CI 检查

[CI](../.github/workflows/ci.yml) 在 `ubuntu-latest`、`windows-latest` 和 `macos-latest` 上执行 `pnpm install --frozen-lockfile`、`pnpm sync`、`node scripts/check-generated.mjs`、`pnpm typecheck`、`pnpm test`、`pnpm build`（并在 Linux 上额外执行 `pnpm lint`）。

其中 [check-generated.mjs](../scripts/check-generated.mjs) 会核对 `packages/t3-sdk/package.json`、`t3-web` 和 `upstream/t3code` 与 Git 索引一致，并禁止跟踪 `t3-web/src`、`t3-web/public` 和 `t3-web/.cache`，同时校验 [README.md](../README.md) 中的上游版本徽章与 [.t3code-release.json](../.t3code-release.json) 一致。

### VS Code 集成测试

运行 `pnpm build` 后执行 `pnpm test:integration`。测试会创建临时 T3 数据目录、工作区、配对码和独立 VS Code 配置，启动本机服务与扩展开发窗口，验证配对、自动添加项目、编辑快捷键、文件和选区引用以及代码片段跳转（不发送助手消息）。

- 可将 `VSCODE_TEST_EXE` 指向本机 VS Code 可执行文件；未设置时自动下载测试版 VS Code。
- Windows 默认尝试使用桌面端内置的 T3 CLI，其他环境使用 `PATH` 中的 `t3`；也可通过 `T3_TEST_CLI` 指定与锁定版本匹配的可执行文件。
- 测试需要图形界面环境。

### 手工验收

在测试用 T3 服务中添加空项目（测试服务建议使用单独的 `--base-dir`，确保 CLI 与插件指向同一实例）：

1. 从插件发送一条无工具调用的消息，再用 `t3 thread list` 和 `t3 thread show` 核对服务端记录。
2. 通过 `t3 thread send` 发回一条消息，确认插件无需手动刷新即可看到。
3. 关闭测试服务后再恢复，检查离线提示与自动重连。

## 同步上游

使用稀疏检出的旧工作区需先执行 `git -C upstream/t3code sparse-checkout add packages`。`pnpm sync` 会从锁定的子模块同步 SDK 清单和 Web 源码；SDK 的源码、编译产物和 WASM 均在构建时生成，请在 [packages/t3-sdk/patches](../packages/t3-sdk/patches) 中维护 SDK 补丁。

| 命令 | 用途 |
| --- | --- |
| `pnpm update:upstream --check` | 只读查询当前版本和最近 20 个正式版本，允许工作区有改动 |
| `pnpm update:upstream` | 交互选择升级或回滚目标，确认后执行；取消或选择当前版本直接退出 |
| `pnpm update:upstream --tag v0.1.17` | 非交互指定正式版，省略二次确认；可加 `--check` 仅校验目标 |

更新前请先提交或 stash 本地修改。脚本会校验 GitHub Release、远端 tag 和本地锁定记录，拒绝草稿、预发布、非标准标签以及无法与 tag 提交核对的 `target_commitish`。手动升级需要可访问 GitHub 与 npm，可设置 `GITHUB_TOKEN` 提高 API 限额。

脚本会自动同步 SDK 和 Web、更新 [README.md](../README.md) 的上游版本徽章（经由 [build-info.mjs](../scripts/build-info.mjs)）、安装依赖、构建并测试；失败时恢复子模块、版本记录、`README.md`、工作区依赖和生成目录。成功后请一起审查并提交子模块、`.t3code-release.json`、`README.md`、SDK 和 Web 清单、翻译配置、许可证与 `pnpm-lock.yaml` 的变化。

主要适配逻辑集中在 [scripts/adapt.mjs](../scripts/adapt.mjs)、[t3-web/bridge.js](../t3-web/bridge.js)、[t3-web/vite.config.mjs](../t3-web/vite.config.mjs) 和 `src/`，详见 [Web 差异说明](web-diff-summary.md)。

### 上游兼容性检查

[Upstream compatibility](../.github/workflows/upstream.yml) 每天 UTC 06:23 查询 GitHub 标记的最新正式版，也可从 Actions 手动触发。版本与锁定记录相同时校验后退出；有新正式版时在临时运行器上校验标签与提交、同步 Web 与 SDK、安装依赖、构建并测试。该工作流仅具备只读权限（`contents: read`），不提交或发布升级结果。

检查失败时优先查看日志中首个报错的文件：Web 补丁失配时对照上游变更调整 [补丁模块](../scripts/patches)，SDK 补丁失配时检查 [packages/t3-sdk/patches](../packages/t3-sdk/patches)。通过检查后仍需在 VS Code 中验证工作区切换、会话恢复和文件引用。

## 自动发布

发布工作流定义在 [release.yml](../.github/workflows/release.yml)。首次发布前，请在仓库设置中允许 GitHub Actions 创建和批准拉取请求，并分别配置两个扩展市场的发布权限（只有 Open VSX 需要在 [仓库 Actions Secrets](https://github.com/BINGWU2003/t3code-vscode/settings/secrets/actions) 保存令牌）：

- **Open VSX**：登录 [Open VSX](https://open-vsx.org/)，关联 Eclipse 账号并签署发布者协议，在 [Access Tokens](https://open-vsx.org/user-settings/tokens) 创建令牌并保存为 `OVSX_PAT`。首次发布时工作流会自动尝试创建 `BINGWU2003` 命名空间；若命名空间已存在，令牌所属账号需具备该命名空间的发布权限。
- **VS Code Marketplace**：在 [发布者管理页](https://marketplace.visualstudio.com/manage) 选择 `BINGWU2003`，打开 Trusted Publishing 并创建 GitHub Actions 策略（Repository owner 填 `BINGWU2003`，Repository 填 `t3code-vscode`，Workflow 填 `release.yml`，Environment 留空）。仅 `marketplace` 任务具备 `id-token: write` 权限，通过 `pnpm ext:publish "$VSIX" --oidc --skip-duplicate` 获取短期凭据。

常规发版流程：

1. 运行 `pnpm changeset`，选择 `t3code-vscode` 和版本级别，写下用户可读的更新说明，并将生成的 `.changeset/*.md` 与代码改动一起提交。
2. 推送到 `main` 后，Changesets 自动创建或更新版本 PR；检查 PR 中的版本号和 `CHANGELOG.md`，确认后合并（无需手动改版本号或推送标签）。
3. `release` 任务检测到根包版本变化后，执行 `pnpm sync`、`node scripts/check-generated.mjs`、`pnpm typecheck`、`pnpm test` 和 `pnpm ext:package`，校验 VSIX 内的 `extension/dist/web/upstream.json`（匹配当前版本号与 `stable` 通道），随后创建 `vX.Y.Z` 标签并将 VSIX 与本版更新说明发布到 GitHub Releases。
4. `marketplace` 与 `open-vsx` 任务独立运行，分别从 GitHub Release 下载同一份 VSIX、校验 SHA-256 后使用 `--skip-duplicate` 发布。已发布版本会自动跳过；未配置 `OVSX_PAT` 时跳过 Open VSX 发布。

如果某个市场发布失败，GitHub Release 会保留。修复凭据或策略后，在该次 Actions 运行中选择 **Re-run failed jobs**，无需重新打包或修改版本号。

## 手动发布

1. 在 [VS Code Marketplace 管理页](https://marketplace.visualstudio.com/manage)（以及 Open VSX）核对发布者 ID 与根目录 `package.json` 的 `publisher` 一致。每个版本号只能发布一次。
2. 运行 `pnpm ext:package`，在本地 VS Code 从生成的 VSIX 安装并完成上方手工验收。
3. 发布已验收的同一份 VSIX：在 Marketplace 管理页手动上传，或按 [官方发布指南](https://code.visualstudio.com/api/working-with-extensions/publishing-extension) 配置凭据后在 PowerShell 中执行以下命令（如需同时手动发布到 Open VSX，可追加 `ovsx publish`）：

```powershell
$manifest = Get-Content -Raw package.json | ConvertFrom-Json
$vsix = "./$($manifest.name)-$($manifest.version).vsix"
pnpm ext:publish $vsix
# 可选：手动发布到 Open VSX（需先设置 $env:OVSX_PAT）
# npx ovsx publish $vsix -p $env:OVSX_PAT
```

## 升级与发版文档核对项

- **升级上游版本后**：[README.md](../README.md) 的上游基线徽章由 `pnpm update:upstream` 自动更新并受 CI 校验，但 [README.zh-CN.md](../README.zh-CN.md) 顶部的同款徽章需手动同步。
- **修改 Web 补丁或适配模块后**：同步更新 [Web 差异说明](web-diff-summary.md) 中的补丁清单、模块列表与升级不变量。
- **增删命令、快捷键或设置项后**：同步更新 [README.md](../README.md) 与 [README.zh-CN.md](../README.zh-CN.md) 的对应表格与说明。

# 开发与发布指南

[English README](../README.md) · [中文首页](../README.zh-CN.md) · [架构说明](architecture.md) · [更新日志](../CHANGELOG.md)

## 本地开发与检查

环境要求：Node.js 24、pnpm 10.27.0、Corepack，以及完整检出的 `upstream/t3code` 子模块（上游独立使用自己的 pnpm 与锁文件，Node 引擎版本提示可忽略；若此前使用稀疏检出，先运行 `git -C upstream/t3code sparse-checkout disable`）。

```powershell
git submodule update --init --recursive
pnpm install --frozen-lockfile
pnpm setup:upstream
pnpm lint
pnpm typecheck
pnpm test
pnpm ext:package
```

- 首次检出或切换上游后运行 `pnpm setup:upstream`；日常开发按 F5 启动扩展开发宿主（`pnpm dev`）。注意 `pnpm build:extension` 会清空 `dist`，之后需再运行 `pnpm build:web`。
- `pnpm typecheck` 通过 [web/tsconfig.json](../web/tsconfig.json) 与 [check-web.mjs](../scripts/check-web.mjs) 同时检查扩展适配层与打补丁后的上游目标文件；升级上游时需核对路径映射与导出。
- 改动协议时需覆盖旧页面、超时、返回值与销毁场景；结构调整、功能变更与上游升级分开验证。交付前验证实际 VSIX（`pnpm ext:package` 自动执行 `pnpm check:vsix`）。

## 集成测试与手工验收

### 端到端集成测试

`pnpm build` 后执行 `pnpm test:integration`（需要图形界面，验证配对、项目添加、编辑快捷键、引用与代码片段跳转，不发送助手消息）：

- `VSCODE_TEST_EXE`：指向本机 VS Code 可执行文件（未设置时自动下载测试版）；
- `T3_TEST_CLI`：指向与锁定版本匹配的 `t3` CLI（Windows 默认尝试桌面端内置 CLI，其他平台取 `PATH`）；
- `T3_TEST_EXTENSION_PATH`：指向从 VSIX 解压的 `extension` 目录以验收成品包；
- `T3_TEST_EDITOR_FIRST`：`1`（默认）先开编辑器，`0` 先开侧栏，用于验证双视图复用配对。

### 真实桌面手工验收

发布或升级前，使用带独立 `--base-dir` 的测试 T3 服务添加一个空项目并验证：

1. 在插件发送一条无工具调用消息，用 `t3 thread list` / `t3 thread show` 核对服务端记录；
2. 通过 `t3 thread send` 发回消息，确认插件无需手动刷新即可看到；
3. 关闭并重启测试服务，检查离线提示与自动重连。

## 同步上游

| 命令 | 用途 |
| --- | --- |
| `pnpm upstream:check` | 只读查询当前版本与最近 20 个正式版（允许工作区有改动） |
| `pnpm upstream:update` | 交互选择升级或回滚目标（需干净工作区） |
| `pnpm upstream:update --tag vX.Y.Z` | 非交互指定正式版（可加 `--check` 仅校验） |

- 脚本校验 GitHub Release/tag 与锁定记录，自动切换子模块、更新两份 README 徽章与 `LICENSE.t3code`，并执行安装、构建和测试；失败时自动还原。可设 `GITHUB_TOKEN` 提高 API 限额。
- 适配失配时对照 [架构说明 — Web 构建与升级不变量](architecture.md#web-构建与升级不变量) 检查上游 Vite+ 配置、路由分包与 [scripts/patches/](../scripts/patches/)。
- 升级后一起核对并提交子模块指针、`.t3code-release.json`、两份 README 与 `LICENSE.t3code`，与发布提交分开。回滚已提交升级使用同一命令选回原正式版并重新验证。
- [upstream.yml](../.github/workflows/upstream.yml) 每日先核对 gitlink、锁文件、远端 tag 解引用后的提交、正式 Release 的目标和发布时间。锁定记录漂移时直接失败。最新稳定版未变时跳过子模块、依赖与构建。手动可指定 `tag`，勾选 `force` 可重检锁定版。兼容性任务运行类型检查、单测、lint 和 VSIX 打包校验，通过后上传成品包。检查只读访问远端，变更仅在临时运行器内生效。

打包时，`pnpm ext:package` 执行一次 `vscode:prepublish`，再按 `package.json` 的 `files` 清单复制到临时目录，移除开发依赖和脚本后交给 VSCE。可用 `--out <路径>` 指定输出文件，打包后自动检查该文件。

## 持续集成

[ci.yml](../.github/workflows/ci.yml) 响应面向 main 的 PR 和手动检查。main 推送由发布流程调用一次。只有同一 PR 的旧运行会被取消。日常门禁覆盖 Ubuntu、Windows 和 macos-15-intel，每周另在 macos-15 ARM64 上检查锁定版。浅检出保留完整子模块文件，按需取锁定 tag。Corepack 按上游锁定的 pnpm 版本过滤安装，保留许可与徽章检查。

Windows 和 macOS 运行 `pnpm verify:host`，检查宿主类型、独立单测、维护脚本和宿主构建，无需安装上游工作区。Linux 运行 `pnpm verify`，覆盖完整 Web 类型检查、上游适配测试和 lint，首次只打一次 VSIX。记录 SHA-256 后解压，用锁定的 T3 CLI 依次跑编辑器优先、侧栏优先两轮桌测。再次核对摘要后按运行和尝试编号上传。工作流只传递产物 ID 和 VSIX 文件摘要。普通 CI 和上游检查的 VSIX 产物保留 7 天。外部 Actions 固定到提交 SHA，Dependabot 每周分组检查更新。可在本地执行 `actionlint` 和 `pnpm test` 检查 YAML 与发布脚本的回归用例。

## 发布

### 一次性凭据配置

发布流水线见 [release.yml](../.github/workflows/release.yml)，首次发布前需确认：

- 仓库设置允许 GitHub Actions 创建与批准拉取请求；
- **VS Code Marketplace**：在发布者 `BINGWU2003` 开启 Trusted Publishing（Owner `BINGWU2003`、Repo `t3code-vscode`、Workflow `release.yml`、Environment 留空）；
- **Open VSX**：创建令牌并保存为仓库 Actions Secret `OVSX_PAT`（未配置时自动跳过 Open VSX 发布）。

### 常规发版

发布检查递归读取合并提交的 `.changeset`，以 NUL 分隔路径，含中文或换行符的文件名也参与检查。

1. 运行 `pnpm changeset`，提交生成的 `.changeset/*.md`。三平台 CI 通过后，Changesets 在更新版本 PR 前再次确认 main 仍指向本次推送。
2. 合并同仓 `changeset-release/main` 到 main。[release.mjs](../scripts/release.mjs) 核对合并提交、稳定版本严格递增、无遗留 changeset、更新日志首节和上游锁定信息。
3. 三平台通过后，发布任务按版本串行，按产物 ID 下载已桌测的包，复核 SHA-256、扩展清单和完整的 `dist/web/upstream.json`。GitHub Release 指向原提交，说明中记录 `SHA256`。两个市场并行下载并复核原包，跳过已发布版本。仅 Marketplace 获得 OIDC 权限。Open VSX 未配置令牌时提示跳过，命名空间仅在查询返回 404 时创建。

### 失败重试与手动补发

- 市场失败后修复凭据或服务问题，在原运行选择 **Re-run failed jobs**。失败的市场会重新核对标签、Release、原提交和摘要。
- 已有正式 Release 时，也可在 main 上手动运行 `release.yml`，在 `commit` 填写原版本 PR 的完整 40 位合并 SHA。流程再次验证 PR 和版本，按原提交跑三平台检查，Linux 对原 Release 包校验并桌测，不重打包。
- 首次发布尚未创建 Release 时，重试原推送流程。标签冲突、草稿、预发布、缺失或无效的正式发布时间、缺包、缺少原始摘要或摘要不一致均会阻止补发。不要移动标签、覆盖资产或用本地新包补发。旧版 Release 缺少摘要时需走新的版本 PR。

## 文档同步项

- 升级上游版本时，两份 README 的版本徽章由 `pnpm upstream:update` 自动同步并由 CI 校验。
- 增删命令、快捷键或设置项后，同步更新 [README.md](../README.md) 与 [README.zh-CN.md](../README.zh-CN.md)。

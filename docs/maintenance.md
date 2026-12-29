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
| `pnpm update:upstream --check` | 只读查询当前版本与最近 20 个正式版（允许工作区有改动） |
| `pnpm update:upstream` | 交互选择升级或回滚目标（需干净工作区） |
| `pnpm update:upstream --tag vX.Y.Z` | 非交互指定正式版（可加 `--check` 仅校验） |

- 脚本校验 GitHub Release/tag 与锁定记录，自动切换子模块、更新两份 README 徽章与 `LICENSE.t3code`，并执行安装、构建和测试；失败时自动还原。可设 `GITHUB_TOKEN` 提高 API 限额。
- 适配失配时对照 [架构说明 — Web 构建与升级不变量](architecture.md#web-构建与升级不变量) 检查上游 Vite+ 配置、路由分包与 [scripts/patches/](../scripts/patches/)。
- 升级后一起核对并提交子模块指针、`.t3code-release.json`、两份 README 与 `LICENSE.t3code`，与发布提交分开。回滚已提交升级使用同一命令选回原正式版并重新验证。
- [upstream.yml](../.github/workflows/upstream.yml) 每日只读检查最新上游正式版兼容性，不自动提交。

## 发布

### 一次性凭据配置

发布流水线见 [release.yml](../.github/workflows/release.yml)，首次发布前需确认：

- 仓库设置允许 GitHub Actions 创建与批准拉取请求；
- **VS Code Marketplace**：在发布者 `BINGWU2003` 开启 Trusted Publishing（Owner `BINGWU2003`、Repo `t3code-vscode`、Workflow `release.yml`、Environment 留空）；
- **Open VSX**：创建令牌并保存为仓库 Actions Secret `OVSX_PAT`（未配置时自动跳过 Open VSX 发布）。

### 常规发版

1. 运行 `pnpm changeset`，选择 `t3code-vscode` 与版本级别，提交生成的 `.changeset/*.md`；
2. 合并自动创建的版本 PR 后，`release.yml` 自动打包并发布到 GitHub Releases、VS Code Marketplace 与 Open VSX；
3. 若单个市场失败，修复凭据后在对应 Actions 运行点击 **Re-run failed jobs**，无需重新打包或改版本号。

### 手动兜底发布

每个版本号只能发布一次。先执行 `pnpm ext:package` 并完成手工验收，再发布同一份 VSIX：

```powershell
$manifest = Get-Content -Raw package.json | ConvertFrom-Json
$vsix = "./$($manifest.name)-$($manifest.version).vsix"
pnpm ext:publish $vsix
# 可选：手动发布到 Open VSX（需先设置 $env:OVSX_PAT）
# npx ovsx publish $vsix -p $env:OVSX_PAT
```

## 文档同步项

- 升级上游版本时，两份 README 的版本徽章由 `pnpm update:upstream` 自动同步并由 CI 校验。
- 增删命令、快捷键或设置项后，同步更新 [README.md](../README.md) 与 [README.zh-CN.md](../README.zh-CN.md)。

# T3 上游升级

1. 从干净的主仓和子模块开始，记录旧标签及 SHA。先用 `pnpm update:upstream --check` 核对目标正式版，再用 `pnpm update:upstream` 选择目标。结构性重构单独验收。
2. `pnpm sync` 重新生成 SDK 清单、页面配置及临时源码。执行 `node scripts/check-generated.mjs` 检查同步差异。升级时应逐项审阅预期差异，纳入版本管理后再确认重复同步无漂移。
3. `scripts/adapt.mjs` 按顺序调用连接、工作区、输入框和编辑器补丁。补丁名必须唯一，默认精确命中一次。修改 `scripts/patches` 后缓存键会变化。仅在新导出的上游副本中打补丁。遇到失配先核对原文件和匹配次数，再更新 [差异说明](web-diff-summary.md)。
4. 运行 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm ext:package`。使用 `pnpm test:integration` 在隔离配置中测试配对、项目、引用、文件跳转与刷新。可用 VSCODE_TEST_EXE 指定 VS Code，T3_TEST_CLI 指定服务程序。CI 在 Linux 上按锁定标签安装测试 CLI，并在虚拟显示器里运行测试。
5. 如升级不兼容，使用升级命令选择原标签，恢复相应的手写补丁和依赖锁，重新同步、验证并打包。升级和发版分开。

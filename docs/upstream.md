# T3 上游升级

1. 从干净的主仓和完整检出的子模块开始，记录原正式版标签和提交。运行 `pnpm update:upstream --check` 查询正式版，再用 `pnpm update:upstream` 选择升级或回滚目标。保持结构重构、功能变更与升级分开验收。
2. 升级脚本核对发布记录与标签，切换子模块、更新中英文徽章与许可，再执行 `pnpm setup:upstream`、`pnpm typecheck`、`pnpm build` 和 `pnpm test`。失败时还原原提交及构建产物，按原锁文件恢复依赖。遇到网络错误可重新执行安装命令。
3. 检查上游 Vite+ 配置的入口、输出和插件变化。适配代码放在 `web/`。源码替换在 `scripts/patches/` 中登记文件、唯一名称和次数，默认精确一次。缺失、重复或未进入构建的目标都会使打包失败。同步维护 [Web 差异说明](web-diff-summary.md)。
4. 运行 `pnpm lint`、`pnpm typecheck`、`pnpm test` 和 `pnpm ext:package`。审查实际 VSIX 的入口、许可证、版本记录、字体和 WASM。运行 `pnpm test:integration`，在真实 VS Code 检查配对、项目、引用、文件跳转与重连。可通过 VSCODE_TEST_EXE 和 T3_TEST_CLI 指定测试程序。
5. 核对子模块状态、锁定记录、两份 README 和上游许可证。升级与发布分别提交。需要回滚已提交的升级时，使用同一命令选择原正式版并重复验证。

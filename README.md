# Agent Starter

一个离线运行的 VS Code Agent 侧边栏模板。基于 reactive-vscode、tsdown、Vite、React 19、Tailwind CSS 4、shadcn/ui 配置及本地定制 Button、assistant-ui ExternalStoreRuntime、Zustand 和 Zod。无需密钥。

## 快速开始

使用 Node.js 22.12+ 或 24 和 pnpm 10.27.0。在仓库根目录运行 `pnpm install`，用 VS Code 打开根目录并按 F5。在扩展开发宿主中点击活动栏的立方体或执行 `Agent Starter: Open Chat`。开发服务只监听本机，F5 使用 5174，独立浏览器预览使用 5173。Webview 支持 Vite 热更新，修改宿主代码后在开发宿主中执行 Reload Window。

| 命令 | 作用 |
| --- | --- |
| pnpm dev | 构建并监听宿主，启动 Webview 开发服务 |
| pnpm dev:web | 独立预览，URL 加 ?lang=zh 或 ?lang=en 切换语言 |
| pnpm format / pnpm lint | 自动修复 / 检查 |
| pnpm typecheck / pnpm test | 类型检查 / 单元测试 |
| pnpm build / pnpm ext:package | 生产构建 / 打包 VSIX |

## 试用

在 Agent 模式中输入 `/analyze` 或 `/tools` 查看搜索和读取演示，`/edit` 查看 Diff 并批准或拒绝，`/error` 模拟超时后点击重试。Ask 只输出文本。Mock Mini 加快流式回复。Enter 发送，Shift + Enter 换行，Esc 取消。每次仅运行一个请求。

所有工具结果使用固定示例。只有 @ 补全在扩展中查询工作区路径（最多扫描 3000 项，返回 12 项），不读文件内容。浏览器提供虚拟路径。消息和引用路径在本机以明文保存，扩展使用 workspaceState，浏览器使用 localStorage。避免输入机密信息。

## 二次开发

1. 在 src/agent 下实现 AgentProvider。run 收到历史、当前输入、模式、模型和 AbortSignal。逐步 yield 文本或工具事件，取消时释放资源。审批工具先创建 request.approve() 返回的 Promise，再发出 approval 为 true 的工具事件，等待批准后再执行。真实工具需另行验证权限和参数。
2. 在 src/index.ts 将 mock 替换成新 provider。真实凭证只在宿主侧通过 SecretStorage 管理。浏览器入口 webview/src/store.ts 保留离线适配器。
3. shared/protocol.ts 定义 Zod 协议和类型。shared/controller.ts 负责请求隔离、会话、审批和持久化。当前模板用完整快照同步 UI，长对话可改为增量更新和分页存储。
4. webview/src/components 下调整消息、输入框和基础组件。style.css 映射 VS Code 主题变量。发布前修改 package.json 中的 publisher、版本、仓库地址及发布工作流配置。

MIT 许可，原始模板版权见 LICENSE.md。

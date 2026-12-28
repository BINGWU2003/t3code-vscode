# T3 Code VS Code 架构

## 连接和视图

`src/connection.ts` 发现本机服务或显式配置的服务器，按环境 ID 和服务来源从 SecretStorage 读取令牌。`src/index.ts` 组装各模块，`src/view.ts` 管理侧栏与编辑器的独立页面。渲染时为每页分配通道，将启动数据传给 `web/bridge.ts`。页面复用上游配对界面和 HTTP、WebSocket 客户端。网络不可用时 `connectionView.ts` 显示引导。远程文件保持在上游预览。

正在进行的探测由两个视图共享。切换配置、开始配对或关闭全部视图会取消过期任务。凭据写入和删除按键顺序执行，每个异步步骤完成后核对当前连接。主环境确认在线后每 60 秒检查一次，未确认时每 6 秒检查一次，离线后按 2、4、8、16、30 秒退避。服务地址、身份和凭据均未变化时保留页面，由上游恢复 WebSocket。

## 双向请求

`shared/protocol.ts` 定义事件、方法和参数校验。`shared/rpc.ts` 通过通道、方法和随机请求 ID 关联回复并检查结果类型，发送失败、超时和页面销毁都会清理等待项。配置和就绪状态用单向事件。每次重建页面都换通道。

- 页面请求宿主配对、选项目或打开文件。`src/router.ts` 独立核对本机服务和目录，不把 Webview 输入当成授权。
- `src/referenceCommand.ts` 捕获编辑器选区，`src/insertTarget.ts` 等待视图事件。`web/runtime.ts` 为当前草稿注册临时目标 ID，切换草稿时更换。发送和接收时都校验目标，成功后才保存定位快照。
- 添加项目沿用上游 appActivation。请求 ID 传入上游，complete 返回结果后才回复宿主。页面未准备好时立即返回错误。

`src/workspaceController.ts` 共享双视图的项目选择请求，自动添加失败后允许再次尝试。`shared/paths.ts` 仅做路径匹配，文件访问授权留在宿主。

`auto` 在配置入口转换为 workspace，默认值为 auto。显式 preview 由上游处理，vscode 允许在确认后打开工作区外文件。`autoOpenWorkspace` 控制未匹配目录是否添加，自动匹配本身由上游页面与工作区 Hook 协作完成。

## Web 构建边界

[构建脚本](../scripts/build-web.mjs) 从锁定子模块的 `apps/web` 加载 Vite+ 和上游配置。静态资源、路由分包、翻译编译、Tailwind、Worker 和第三方许可证沿用上游实现。扩展提供 Webview 入口、相对资源路径、运行时服务地址和版本信息。Webview 由宿主生成 HTML，只加载 `assets/main.js` 和主样式表。

[适配插件](../scripts/adapt.mjs) 让外部 Hook 从上游工作区解析依赖，按文件在内存中应用补丁。Vitest 共用相同的源码入口和插件。构建前后校验子模块提交和工作区，打包时检查所有补丁目标均已加载。升级与回滚见 [升级说明](upstream.md)。

## 文件与连接

`src/fileAccess.ts` 核对工作区与实际路径。Git 删除文件会回溯到最近存在的父目录。`src/diff.ts` 只负责比较上游加载的快照，不读工作树代替历史版本，也不执行审批。两个文本合计最多 2,000,000 个 UTF-16 代码单元，最多同时保留 32 份虚拟文档。关闭文档后移除对应内容。

草稿定位先校验已有选区摘要，失配时用上游卡片文字核对摘要并搜索唯一匹配。工作区存储只保留原有定位元数据。视图焦点和指针事件更新最近使用的输入目标。`shared/i18n.ts` 根据 VS Code 界面语言选择中文或英文提示。`src/statusBar.ts` 提供状态入口，`src/diagnostics.ts` 只复制允许的状态字段。`t3code.status` 复用现有探测流程，按服务发现、环境读取、凭据读取和会话验证阶段提供提示，不展示原始凭据。

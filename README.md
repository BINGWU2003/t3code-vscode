# T3 Code for VSCode

非官方 Windows 客户端。基于 T3 Web 0.1.16，插件只连接已有服务，项目和正式会话由同一个 T3 Server 管理。草稿、当前页面和本地偏好各自独立。

## 安装与配对

1. 在 VSCode 扩展菜单选择「从 VSIX 安装」，选择 t3code-vscode-0.1.1.vsix。打开可信工作区和 T3 Code 桌面端。
2. 点击活动栏的 T3 Code，或通过命令面板运行 T3 Code: Open in Editor。可将活动栏图标拖到右侧辅助侧边栏。
3. 点击「配对服务器」，选「使用本机 T3 CLI 配对」。插件调用用户目录下的官方 t3.cmd pair，使用默认客户端权限，包含文件读写、终端和 Agent 操作。无需开启局域网访问。也可在终端执行 t3 pair，手动粘贴一次性链接。只输入所选服务器生成的链接。
4. 令牌保存在 VSCode SecretStorage。Forget Pairing 清除当前服务的本地令牌，服务端撤销请在 T3 的 Sharing & access 内操作。桌面端退出后等待服务恢复即可，若凭据失效请重新配对。

默认读取 T3CODE_HOME 或 ~/.t3 下的 userdata/server-runtime.json。自定义地址在用户设置 t3code.serverUrl 填 HTTPS 源地址或本机 HTTP 地址，不带路径和凭据。远端文件不会直接作为本地文件打开。

## 使用

- Open Sidebar 和 Open in Editor 分别打开窄屏和独立编辑器。两者可查看不同会话。窄屏用左上角菜单打开项目列表。
- 首次进入首页优先匹配当前工作区已有项目，没匹配时可手动添加。
- 在代码编辑器选择文本并使用右键菜单 Reference File or Selection，向已打开的输入框插入文件路径和所选内容。发送前请确认内容。文件链接通过 VSCode 打开，工作区外的文件需要确认。
- 正式会话使用 T3 的 WebSocket 订阅。需要 T3 主机已配置对应的 Agent。Electron 专属的升级、窗口、系统托盘及云登录能力不在此包内。

## 开发

使用 Node 24 和 pnpm 10。Web 依赖固定为 npm 的 `t3-sdk@0.1.17`，无需本地 SDK 仓库。Web 客户端用独立 npm 锁文件。上游快照必须和 SDK 来自同一份源代码。

```powershell
Set-Location D:\code\starter-vscode
pnpm install
npm --prefix t3-web ci --legacy-peer-deps
pnpm typecheck
pnpm test
pnpm ext:package
```

升级时先在 t3-web 中安装匹配的 npm 版本，再执行 `node scripts/sync.mjs D:\Download\t3code-main` 和 `npm --prefix t3-web install --legacy-peer-deps`。同步会覆盖 t3-web/src 与 public 的同名文件。升级前保存修改，检查上游删除的文件和依赖变化。SDK 版本对应上游 87fb78b5da4a987d06816b12e476f5ce1418cfbf。适配集中在 scripts/adapt.mjs、t3-web/bridge.js、vite.config.mjs 和 src/。旧模板的 webview 与 mock 测试保留供参考，不参与生产构建。F5 前确认 Web 依赖已安装。扩展宿主有类型检查，移植的 Web 以生产构建和运行测试验证。

## 验收

在测试用 T3 服务中添加空项目。先从插件发送一条无工具调用的消息，再用 t3 thread list 与 t3 thread show 核对。通过 t3 thread send 发回另一条消息，确认插件无需刷新即可看到。测试服务使用单独的 --base-dir，确保 CLI 和插件目标一致。最后关闭服务再恢复，检查离线提示和重新连接。

T3 源码许可见 t3-web/LICENSE.t3code。当前为本地开发版本，未获官方背书。

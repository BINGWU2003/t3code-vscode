# T3 Code for VS Code

> 本扩展由社区独立开发，与 T3 Tools, Inc. 无关联，也未获其背书或由其维护。

[English](README.md) · **简体中文**

在 VS Code 侧边栏或编辑器标签页中与 T3 Code 编程助手对话。按 **Ctrl+Alt+L** 将当前文件或选区加入草稿。连接本机服务时，点击输入框中的代码片段即可跳回原文件并选中对应代码。

https://github.com/user-attachments/assets/bc08b95a-2e07-4313-93d1-a2d661ec82bd

[观看 20 秒演示（MP4）](https://github.com/user-attachments/assets/bc08b95a-2e07-4313-93d1-a2d661ec82bd) · [宣传图](docs/media/selection-zh-CN.png) · [在 VS Code 扩展市场安装](https://marketplace.visualstudio.com/items?itemName=BINGWU2003.t3code-vscode)

## 快速开始

需要 Windows、VS Code 1.97 或更高版本和可信工作区。请先启动本机 T3 Code 桌面端，或准备好可访问的 T3 Server，并确保服务端已配置编程助手。

1. **安装** [T3 Code for VS Code](https://marketplace.visualstudio.com/items?itemName=BINGWU2003.t3code-vscode)。也可以从 [GitHub Releases](https://github.com/BINGWU2003/t3code-vscode/releases/latest) 下载 VSIX，在扩展菜单选择「从 VSIX 安装」。
2. **打开**活动栏中的 T3 Code，或在命令面板运行 `T3 Code: Open in Editor`。
3. 在 T3 Code 的 **设置 → 共享与访问（Sharing & access）** 中复制一次性配对码。在插件配对页粘贴 Token，或运行 `T3 Code: Pair Server` 输入 Token。请勿粘贴完整链接。

插件每 6 秒检测一次服务。服务恢复后，插件会使用已保存的访问令牌自动重连。如果令牌已失效，请使用新的一次性配对码重新配对。

**只与可信服务器配对。** 默认客户端权限包括读写文件、使用终端和操作编程助手。

## 常用操作

- **项目** T3 Code 会优先匹配当前工作区的项目。运行 `T3 Code: Add Project` 可打开本机目录，无需切换工作区。连接远程服务时，请在 T3 Code 页面内添加项目。
- **会话** 侧边栏和编辑器可分别查看不同会话。插件与桌面端共享同一服务器上的项目和已保存的会话，草稿和偏好设置各自独立。
- **代码引用** 在文件编辑器中选中代码，或取消选区以引用整个文件。按 `Ctrl+Alt+L` 或从右键菜单选择 **Reference File or Selection**，发送前可检查草稿。若原文已变更或无法定位，点击片段仍可查看预览。
- **文件引用** 在 VS Code 文件树中选中一个或多个文件，右键选择 **T3 Code: Reference File or Selection** 即可加入草稿。
- **Git Worktree** 打开工作树或其子目录时，优先恢复该工作树的未结束顶层会话。多根工作区按文件夹顺序选择首个匹配项，侧边栏同时显示各目录匹配的项目。

## 工作区和文件设置

| 设置 | 默认值 | 选项 |
| --- | --- | --- |
| `t3code.autoOpenWorkspace` | `prompt` | 本机未匹配的目录默认询问后添加。`always` 自动添加，`never` 仅允许手动添加。不会自动将本机目录添加到远程服务器。 |
| `t3code.fileOpenMode` | `preview` | 聊天文件链接默认在 T3 预览。`auto` 在 VS Code 打开工作区内文件，`vscode` 也可在确认后打开其他本机文件。远程文件或打开失败时保留预览。 |

## 连接与权限

插件会自动发现本机桌面端服务。连接其他服务器时，请在配对前将用户设置 `t3code.serverUrl` 设为 HTTPS 或本机 HTTP 地址，仅含协议、主机和可选端口。远程文件不会作为本机文件打开。

运行 `T3 Code: Forget Pairing` 可从 VS Code SecretStorage 删除当前服务器的本地令牌。如需在服务端撤销授权，请前往 T3 Code 的 **Sharing & access**。

## 更多信息

在插件内打开「设置 → 关于」可查看扩展及内置 Web 和 SDK 的版本。仓库当前采用的上游版本见[版本记录](.t3code-release.json)。

[开发与发布指南](docs/maintenance.md) · [Web 差异说明](docs/web-diff-summary.md) · [扩展许可证](LICENSE.md) · [T3 Code 许可证](t3-web/LICENSE.t3code)

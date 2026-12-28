# T3 Code for VS Code

> 本扩展由社区独立开发，与 T3 Tools, Inc. 无关联，也未获其背书或由其维护。

[English](README.md) · **简体中文**

[![T3 Code v0.1.18 Stable](https://img.shields.io/badge/T3_Code-v0.1.18_Stable-27864a)](https://github.com/pingdotgg/t3code/releases/tag/v0.1.18)

在 VS Code 侧边栏或编辑器标签页中与 T3 Code 编程助手对话。按 **Ctrl+Alt+L** 将当前文件或选区加入草稿。连接本机服务时，点击输入框中插入的代码片段即可跳回原文件并选中对应代码。

[![在 VS Code 中选中代码并按 Ctrl+Alt+L 提问 T3 Code](docs/media/selection-zh-CN.png)](https://github.com/user-attachments/assets/bc08b95a-2e07-4313-93d1-a2d661ec82bd)

[观看 20 秒演示（MP4）](https://github.com/user-attachments/assets/bc08b95a-2e07-4313-93d1-a2d661ec82bd) · [VS Code 扩展市场](https://marketplace.visualstudio.com/items?itemName=BINGWU2003.t3code-vscode) · [Open VSX](https://open-vsx.org/extension/BINGWU2003/t3code-vscode) · [GitHub Releases](https://github.com/BINGWU2003/t3code-vscode/releases/latest)

## 快速开始

主要面向并在 Windows 上验证（其他平台未做完整验证，快捷键统一为 `Ctrl+Alt+L`）。需要 VS Code 1.97 或更高版本、可信工作区，以及正在运行的本机 T3 Code 桌面端或可访问的 T3 Server（服务端需已配置编程助手）。

1. **安装**：通过 [VS Code 扩展市场](https://marketplace.visualstudio.com/items?itemName=BINGWU2003.t3code-vscode) 或 [Open VSX](https://open-vsx.org/extension/BINGWU2003/t3code-vscode) 安装；也可从 [GitHub Releases](https://github.com/BINGWU2003/t3code-vscode/releases/latest) 下载 VSIX，在扩展视图菜单选择「从 VSIX 安装」。
2. **打开**：点击活动栏中的 T3 Code（`T3 Code: Open Sidebar`），或在命令面板运行 `T3 Code: Open in Editor`。
3. **配对**：在 T3 Code 的 **设置 → 共享与访问（Sharing & access）** 复制一次性配对 Token，粘贴到 VS Code 中的 T3 配对页（请勿粘贴完整链接）。

## 常用操作

- **项目** — 优先匹配当前工作区的项目。运行 `T3 Code: Add Project`（或点击侧边栏标题栏的文件夹加号图标）可打开任意本机目录，无需切换工作区；连接远程服务时请在 T3 Code 页面内添加项目。
- **会话** — 侧边栏和编辑器可分别查看不同会话。插件与桌面端共享同一服务器上的项目和已保存会话，草稿与客户端偏好各自独立。
- **代码引用** — 在编辑器中选中代码后，按 `Ctrl+Alt+L` 或右键选择 **Reference in T3 Code** 加入草稿。无选区时，`Ctrl+Alt+L` 引用整个文件；通过编辑器右键菜单或命令面板触发时，若光标位于非空行则引用当前行，空行则回退为整个文件。发送前可检查草稿。 点击本机草稿引用时，若原文已移动，插件会定位唯一匹配的片段。无法确定时回退到 T3 预览。
- **原生 Git 差异** — 点击 T3 的 Git 差异标题中的文件名，使用只读快照查看完整前后内容。默认 `auto` 仅对工作区文件生效，显式设置保持不变。远程、二进制、超限或缺少完整内容时沿用 T3 原操作。
- **文件树引用** — 在资源管理器中选中一个或多个文件，右键选择 **Reference in T3 Code** 加入草稿。
- **Git Worktree** — 连接本机服务时，打开工作树或其子目录会优先恢复该工作树的未结束顶层会话；多根工作区按文件夹顺序选择首个匹配项，侧边栏同时展示各目录匹配的项目。远程服务仅按项目根目录匹配。

## 命令与快捷键

| 命令 | 快捷键 / 入口 | 说明 |
| --- | --- | --- |
| `T3 Code: Open Sidebar` | 活动栏图标 | 打开并聚焦 T3 Code 侧边栏视图 |
| `T3 Code: Open in Editor` | 侧边栏标题栏 | 在编辑器标签页中打开 T3 Code |
| `T3 Code: Add Project` | 侧边栏标题栏 | 选择并添加本机目录到已配对的本机服务 |
| `T3 Code: Connection Status` | 状态栏或命令面板 | 查看连接、配对和版本信息，重新检测、进入设置或复制诊断信息 |
| `T3 Code: Copy Diagnostics` | 命令面板 | 复制版本、服务类别、配对状态和视图数，不包含地址、凭据和路径 |
| `T3 Code: Refresh` | 侧边栏标题栏 | 重新检测服务、验证会话并重载 T3 侧边栏和已打开的 T3 编辑器标签页，保留配对凭据 |
| `Reference in T3 Code` | `Ctrl+Alt+L` / 编辑器与资源管理器右键（**Reference in T3 Code**） | 将当前文件、选区或资源管理器选中文件加入草稿 |
| `T3 Code: Forget Pairing` | 命令面板 | 从 VS Code SecretStorage 删除当前已发现服务的本地令牌 |

## 设置项

| 设置 | 作用域 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `t3code.serverUrl` | 用户 / 机器 | `""` | 留空时自动发现本机 T3 桌面端。连接其他服务器前，设为 HTTPS 或本机回环 HTTP 地址（仅含协议、主机与可选端口，不含路径、参数或凭据）。 |
| `t3code.autoOpenWorkspace` | 用户 / 机器 | `prompt` | 控制将未匹配的工作区目录添加到已配对的本机服务：`prompt` 先询问，`always` 自动添加，`never` 仅手动添加。不会自动将本机目录添加到远程服务器。 |
| `t3code.fileOpenMode` | 用户 / 工作区 | `auto` | 控制聊天文件链接、草稿引用和 Git 差异的打开方式：`preview` 在 T3 面板预览，`auto` 用 VS Code 打开工作区内文件，`vscode` 在确认后也可打开其他本机文件。远程文件或打开失败时回退为 T3 预览。 |

## 连接、权限与注意事项

- **自动重连** — 插件每 6 秒检测一次服务，服务恢复后会使用已保存的访问令牌自动重连；令牌失效或被撤销时，请使用新的一次性配对 Token 重新配对。
- **服务器信任** — 仅与可信服务器配对。默认客户端权限包括读写文件、使用终端和操作编程助手。
- **撤销授权** — `T3 Code: Forget Pairing` 会在当前服务可被发现/在线时删除 VS Code SecretStorage 中的本地令牌；如需在服务端撤销授权，请前往 T3 Code 的 **Settings → Sharing & access**。
- **远程服务限制** — 远程文件不会作为本机文件在 VS Code 中打开，始终在 T3 面板内预览。

## 更多信息

在插件内打开 **设置 → 关于（Settings → About）** 可查看扩展版本、内置 T3 Web 版本、上游提交与发布通道（锁定基线见 [`.t3code-release.json`](.t3code-release.json)）。

[更新日志](CHANGELOG.md) · [开发与发布指南](docs/maintenance.md) · [Web 差异说明](docs/web-diff-summary.md) · [扩展许可证](LICENSE.md) · [T3 Code 许可证](LICENSE.t3code)

# T3 Code for VS Code

> 本扩展由社区独立开发，与 T3 Tools, Inc. 无关联，也未获其背书或由其维护。

[English](README.md) · **简体中文**

[![T3 Code v0.1.18 Stable](https://img.shields.io/badge/T3_Code-v0.1.18_Stable-27864a)](https://github.com/pingdotgg/t3code/releases/tag/v0.1.18)

在 VS Code 侧边栏或编辑器标签页中与 T3 Code 编程助手对话。按 **Ctrl+Alt+L** 将当前文件或选区加入草稿。连接本机服务时，点击输入框中的代码片段即可跳回原文件并选中对应代码。

[![在 VS Code 中选中代码并按 Ctrl+Alt+L 提问 T3 Code](docs/media/selection-zh-CN.png)](https://github.com/user-attachments/assets/bc08b95a-2e07-4313-93d1-a2d661ec82bd)

[观看 20 秒演示（MP4）](https://github.com/user-attachments/assets/bc08b95a-2e07-4313-93d1-a2d661ec82bd) · [VS Code 扩展市场](https://marketplace.visualstudio.com/items?itemName=BINGWU2003.t3code-vscode) · [Open VSX](https://open-vsx.org/extension/BINGWU2003/t3code-vscode) · [GitHub Releases](https://github.com/BINGWU2003/t3code-vscode/releases/latest)

## 快速开始

主要在 Windows 上构建与验证（其他平台未做完整验证，快捷键统一为 `Ctrl+Alt+L`）。需要 VS Code 1.97+、可信工作区，以及本机 T3 Code 桌面端或可访问的 T3 Server（需已配置编程助手）。

1. **安装**：通过 [VS Code 扩展市场](https://marketplace.visualstudio.com/items?itemName=BINGWU2003.t3code-vscode)、[Open VSX](https://open-vsx.org/extension/BINGWU2003/t3code-vscode) 或 [GitHub Releases](https://github.com/BINGWU2003/t3code-vscode/releases/latest) 的 VSIX 安装。
2. **打开**：点击活动栏中的 T3 Code（`T3 Code: Open Sidebar`），或运行 `T3 Code: Open in Editor`。
3. **配对**：在 T3 Code 的 **设置 → 共享与访问（Sharing & access）** 复制一次性配对 Token，粘贴到配对页（拒绝完整链接）。

## 常用操作

- **项目与 Worktree** — 自动匹配当前工作区的项目。通过 `T3 Code: Add Project`（或侧边栏文件夹加号按钮）可添加任意本机目录，无需切换工作区；远程服务请在 T3 页面内添加。连接本机服务时，打开 Git Worktree 会优先恢复其未结束顶层会话。
- **会话** — 侧边栏与编辑器可分别查看不同会话。项目与已保存会话和桌面端共享，草稿与客户端偏好各自独立。
- **代码与文件树引用** — 在编辑器或资源管理器中按 `Ctrl+Alt+L` 或右键选择 **Reference in T3 Code**。无选区时，`Ctrl+Alt+L` 引用整文件，菜单/命令面板引用当前非空行（空行回退整文件）。本机草稿片段在文件编辑后会自动跟随唯一匹配文本，无法确定时回退到 T3 预览。
- **原生 Git 差异** — 点击 Git 差异标题中的文件名可比较两份只读快照。默认 `auto` 模式下工作区文件在 VS Code 打开；远程、二进制、超限或内容不完整时沿用 T3 原操作。

## 命令与快捷键

| 命令 | 入口 / 快捷键 | 说明 |
| --- | --- | --- |
| `T3 Code: Open Sidebar` | 活动栏图标 | 打开并聚焦 T3 Code 侧边栏 |
| `T3 Code: Open in Editor` | 侧边栏标题栏 | 在编辑器标签页中打开 T3 Code |
| `T3 Code: Add Project` | 侧边栏标题栏 | 选择并添加本机目录到已配对的本机服务 |
| `T3 Code: Connection Status` | 状态栏 / 命令面板 | 查看连接、配对与版本，支持重试、打开设置或复制诊断 |
| `T3 Code: Copy Diagnostics` | 命令面板 | 复制版本、服务类别、配对状态与视图数（不含地址、凭据与路径） |
| `T3 Code: Refresh` | 侧边栏标题栏 | 重新检测服务与会话并重载已打开的 T3 视图，保留配对凭据 |
| `Reference in T3 Code` | `Ctrl+Alt+L` / 编辑器与资源管理器右键 | 将当前文件、选区或资源管理器选中文件加入草稿 |
| `T3 Code: Forget Pairing` | 命令面板 | 从 VS Code SecretStorage 删除当前已发现服务的本地令牌 |

## 设置项

| 设置 | 作用域 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `t3code.serverUrl` | 用户 / 机器 | `""` | 留空自动发现本机 T3 桌面端；连接其他服务器前设为 HTTPS 或本机回环 HTTP 地址（不含路径、参数或凭据）。 |
| `t3code.autoOpenWorkspace` | 用户 / 机器 | `prompt` | 控制将未匹配工作区目录添加到本机服务：`prompt`（先询问）、`always`（自动）或 `never`（手动），不会自动添加到远程服务。 |
| `t3code.fileOpenMode` | 用户 / 工作区 | `auto` | 控制聊天文件链接、草稿引用与 Git 差异：`preview`（T3 面板）、`auto`（工作区文件用 VS Code 打开）或 `vscode`（确认后也可打开其他本机文件）。远程文件或打开失败时回退 T3 预览。 |

## 连接与安全

- **自动重连** — 插件会定期检测服务并在服务恢复后使用已保存的访问令牌自动重连；令牌失效或被撤销时，请使用新的一次性配对 Token 重新配对。
- **服务器信任与撤销** — 仅与可信服务器配对（默认权限包含读写文件、终端与编程助手操作）。`T3 Code: Forget Pairing` 在服务可发现时清除本地令牌；服务端撤销请前往 **Settings → Sharing & access**。
- **远程服务限制** — 远程文件不会作为本机文件在 VS Code 中打开，始终保留在 T3 面板预览。

## 更多信息

在插件内打开 **设置 → 关于（Settings → About）** 可查看扩展版本、内置 T3 Web 版本、上游提交与发布通道（锁定基线见 [`.t3code-release.json`](.t3code-release.json)）。

[更新日志](CHANGELOG.md) · [开发与发布指南](docs/maintenance.md) · [扩展许可证](LICENSE.md) · [T3 Code 许可证](LICENSE.t3code)

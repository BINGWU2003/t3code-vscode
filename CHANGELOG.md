# t3code-vscode

## 0.5.0

### Minor Changes

- e6054bd: 默认在 VS Code 打开工作区内文件，保留已设置的打开方式。支持在原生差异编辑器中查看本机 Git 对比，跟随移动后的引用片段，并通过 Connection Status 查看配对和连接状态。

## 0.4.0

### Minor Changes

- d4ebfcf: 侧边栏的配对按钮改为刷新按钮，可同时重载侧边栏和已打开的 T3 编辑器标签页，并保留已保存的配对凭据。移除 `T3 Code: Pair Server` 命令，首次配对或凭据失效时请在 T3 配对页输入一次性 Token。

## 0.3.3

### Patch Changes

- df1ceb2: 将内置的 T3 Code Web 界面和 SDK 升级到 v0.1.18 正式版，适配新版聊天文件弹窗、首页项目恢复逻辑与内置依赖变更。

## 0.3.2

### Patch Changes

- d232650: 将文件与选区引用命令文案调整为 `Reference in T3 Code`，避免在右键菜单中与其他扩展冲突。

## 0.3.1

### Patch Changes

- 0873a3b: 重绘原创蓝图风格 VS Code 扩展主图标、活动栏图标与编辑器标签页图标，同步更新连接页字标并补充扩展市场横幅配色。
- baf5e8c: 修复聊天区滚动条过宽、轨道出现灰色背景且顶部显示不完整的问题。

## 0.3.0

### Minor Changes

- 2513d5e: 打开工作区时，T3 Code 会优先恢复对应 Git 工作树的会话，并在工作区文件夹变化时刷新项目列表。连接本机服务时，可通过 `t3code.autoOpenWorkspace` 选择询问后添加新项目、自动添加或手动添加，默认先询问。

  新增 `t3code.fileOpenMode` 设置。聊天中的文件链接默认在 T3 内预览，也可选择用 VS Code 打开本机文件，或仅用 VS Code 打开当前工作区内的文件。改进输入框中复制、粘贴和撤销等快捷键的兼容性。

## 0.2.2

### Patch Changes

- 0677fd1: 恢复 T3 Code 的链接打开偏好。单击文件链接可在 T3 面板预览，按住 Ctrl（macOS 上为 Cmd）单击可使用首选编辑器打开。PR 链接遵循应用内打开和浏览器设置。

## 0.2.1

### Patch Changes

- d2de760: 将内置的 T3 Code Web 界面和 SDK 升级到 v0.1.17 正式版，适配新版 Ghostty 终端并随插件提供符号字体。

## 0.2.0

### Minor Changes

- 2c59d44: 修复 T3 Code 桌面端重启后插件无法自动重连的问题。已有访问令牌有效时会自动恢复连接。新配对仅接受一次性 Token，移除本机 CLI 配对和配对链接输入，保留本机服务自动发现与自定义服务器地址。

## 0.1.11

### Patch Changes

- 将扩展显示名和中英文说明标题统一为 `T3 Code for VS Code`，并在扩展简介和两份说明中注明项目由社区独立开发。

## 0.1.10

### Patch Changes

- 8dcdbe2: 更新插件市场主页，提供英文介绍和简体中文指南，整理安装配对、项目管理、代码引用和连接权限说明。

## 0.1.9

### Patch Changes

- a755ec1: 扩展 ID 更新为 `BINGWU2003.t3code-vscode`。使用旧版 `local-starter.t3code-vscode` 的用户请先禁用或卸载旧版，再安装新版并重新配对。

## 0.1.8

### Patch Changes

- c7ceb10: 修复侧边栏隐藏时按 Ctrl+Alt+L 误提示需要配对的问题。没有可见的 T3 面板时，插件会自动展开侧边栏，等待输入框就绪后插入文件或选区引用。

## 0.1.7

### Patch Changes

- d2d2618: 点击侧边栏最左侧的文件夹加号，可选择并打开任意本机项目，无需切换 VS Code 工作区。文件引用仍可通过 Ctrl+Alt+L 或右键菜单使用。

## 0.1.6

### Patch Changes

- 8183456: 内置 SDK 与 Web 改为从同一份 T3 Code 源码构建，关于页面统一显示上游版本和提交。

## 0.1.5

### Patch Changes

- f50c3e6: 连接本机服务时，点击输入框中从 VS Code 引用的代码片段即可打开原文件并选中对应代码。原位置的内容已变化或无法跳转时，仍可查看 T3 原生预览。

## 0.1.4

### Patch Changes

- 701c846: 在设置的「关于」页显示扩展、T3 Web、SDK 版本及上游提交，点击 Web 版本可复制完整信息。VSIX 内附版本记录。

## 0.1.3

### Patch Changes

- 0a320bd: 重新设计 VS Code 扩展图标：更新活动栏单色 T3 字标图标，新增现代扁平蓝图风格扩展主图标与编辑器标签页图标。

## 0.1.2

### Patch Changes

- 6f7b703: 可从 GitHub Releases 下载 VSIX 安装包。更新安装、配对和开发文档，移除旧示例与赞助配置。

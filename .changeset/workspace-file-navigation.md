---
"t3code-vscode": minor
---

打开工作区时，T3 Code 会优先恢复对应 Git 工作树的会话，并在工作区文件夹变化时刷新项目列表。连接本机服务时，可通过 `t3code.autoOpenWorkspace` 选择询问后添加新项目、自动添加或手动添加，默认先询问。

新增 `t3code.fileOpenMode` 设置。聊天中的文件链接默认在 T3 内预览，也可选择用 VS Code 打开本机文件，或仅用 VS Code 打开当前工作区内的文件。改进输入框中复制、粘贴和撤销等快捷键的兼容性。

# T3 Code for VS Code

> This extension is independently developed by the community and is not affiliated with, endorsed by, or maintained by T3 Tools, Inc.

**English** · [简体中文](https://github.com/BINGWU2003/t3code-vscode/blob/main/README.zh-CN.md)

[![T3 Code v0.1.17 Stable](https://img.shields.io/badge/T3_Code-v0.1.17_Stable-27864a)](https://github.com/pingdotgg/t3code/releases/tag/v0.1.17)

Chat with your T3 Code agents in the VS Code sidebar or an editor tab. Press **Ctrl+Alt+L** to add the current file or selection to your draft. With a local server, click a snippet in the composer to jump back to the original lines.

https://github.com/user-attachments/assets/f8f4e48b-4a85-49e3-85e8-cd1f91abab5c

[Watch the 20-second demo (MP4)](https://github.com/user-attachments/assets/f8f4e48b-4a85-49e3-85e8-cd1f91abab5c) · [Promo image](docs/media/selection-en.png) · [Install from VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=BINGWU2003.t3code-vscode)

## Get started

You need Windows, VS Code 1.97 or later, a trusted workspace, and either T3 Code Desktop running locally or a reachable T3 Server with an agent configured.

1. **Install** [T3 Code for VS Code](https://marketplace.visualstudio.com/items?itemName=BINGWU2003.t3code-vscode) or download a [VSIX from GitHub Releases](https://github.com/BINGWU2003/t3code-vscode/releases/latest) and run `Extensions: Install from VSIX...`.
2. **Open** T3 Code from the Activity Bar or run `T3 Code: Open in Editor` from the Command Palette.
3. In T3 Code, open **Settings → Sharing & access** and copy a one-time pairing code. Paste only the token into the extension’s pairing page or run `T3 Code: Pair Server`. Full links are rejected.

The extension checks the server every six seconds and reconnects with the saved access token when the server returns. If the token is no longer valid, pair again with a new code.

**Only pair with a server you trust.** Default client permissions include file reads and writes, terminal access, and agent actions.

## Working with projects and code

- **Projects** — T3 Code looks for a project matching your workspace. Use `T3 Code: Add Project` to open a local folder without switching workspaces. For remote servers, add projects inside T3 Code.
- **Threads** — The sidebar and editor can show different threads. VS Code and Desktop share projects and saved threads on the same server. Drafts and preferences stay local to each client.
- **References** — In a file editor, select code or leave the selection empty to reference the whole file. Press `Ctrl+Alt+L` or right-click and choose **Reference File or Selection**. Review the draft before sending. If the original lines changed or can no longer be located, clicking the snippet opens a preview.
- **Explorer** — Select one or more files, right-click and choose **T3 Code: Reference File or Selection** to add them to the draft.
- **Git worktrees** — Open a worktree or its subdirectory to resume a matching top-level thread. In multi-root workspaces the first matching folder determines the initial thread. The sidebar includes matches for all folders.

## Workspace and file settings

| Setting | Default | Options |
| --- | --- | --- |
| `t3code.autoOpenWorkspace` | `prompt` | Ask before adding unmatched folders to the paired local server. Use `always` to add automatically or `never` for manual additions. |
| `t3code.fileOpenMode` | `preview` | Preview chat file links in T3. Use `auto` to open workspace files in VS Code or `vscode` to also open other local files after confirmation. Remote files stay in T3. |

## Connection and access

The extension detects the local desktop server automatically. To connect elsewhere, set `t3code.serverUrl` in User Settings before pairing. Use an HTTPS origin or a local HTTP origin without a path or credentials. Remote files do not open as local files.

`T3 Code: Forget Pairing` removes the current server’s token from VS Code SecretStorage. To revoke access on the server, use **Sharing & access** in T3 Code.

## More information

Check **Settings → About** in T3 Code for the extension and bundled Web/SDK versions.

[Maintenance guide (Chinese)](https://github.com/BINGWU2003/t3code-vscode/blob/main/docs/maintenance.md) · [Web adaptations (Chinese)](https://github.com/BINGWU2003/t3code-vscode/blob/main/docs/web-diff-summary.md) · [Extension license](https://github.com/BINGWU2003/t3code-vscode/blob/main/LICENSE.md) · [T3 Code license](https://github.com/BINGWU2003/t3code-vscode/blob/main/t3-web/LICENSE.t3code)

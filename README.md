# T3 Code for VS Code

> This extension is independently developed by the community and is not affiliated with, endorsed by, or maintained by T3 Tools, Inc.

**English** · [简体中文](https://github.com/BINGWU2003/t3code-vscode/blob/main/README.zh-CN.md)

[![T3 Code v0.1.18 Stable](https://img.shields.io/badge/T3_Code-v0.1.18_Stable-27864a)](https://github.com/pingdotgg/t3code/releases/tag/v0.1.18)

Chat with your T3 Code agents in the VS Code sidebar or an editor tab. Press **Ctrl+Alt+L** to add the current file or selection to your draft. With a local server, click an inserted snippet in the composer to jump back to the original file and select the matching lines.

[![Select code in VS Code and press Ctrl+Alt+L to ask T3 Code](docs/media/selection-en.png)](https://github.com/user-attachments/assets/f8f4e48b-4a85-49e3-85e8-cd1f91abab5c)

[Watch 20s demo (MP4)](https://github.com/user-attachments/assets/f8f4e48b-4a85-49e3-85e8-cd1f91abab5c) · [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=BINGWU2003.t3code-vscode) · [Open VSX](https://open-vsx.org/extension/BINGWU2003/t3code-vscode) · [GitHub Releases](https://github.com/BINGWU2003/t3code-vscode/releases/latest)

## Get started

Primarily built and verified on Windows (other platforms are not fully verified; the keyboard shortcut is `Ctrl+Alt+L` across platforms). Requires VS Code 1.97 or later, a trusted workspace, and either T3 Code Desktop running locally or a reachable T3 Server with an agent configured.

1. **Install** from [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=BINGWU2003.t3code-vscode) or [Open VSX](https://open-vsx.org/extension/BINGWU2003/t3code-vscode), or download a VSIX from [GitHub Releases](https://github.com/BINGWU2003/t3code-vscode/releases/latest) and run `Extensions: Install from VSIX...`.
2. **Open** T3 Code from the Activity Bar (`T3 Code: Open Sidebar`) or run `T3 Code: Open in Editor` from the Command Palette.
3. **Pair** by opening **Settings → Sharing & access** in T3 Code and copying a one-time pairing token. Paste only the token into the T3 Code pairing page in VS Code. Full links are rejected.

## Working with projects and code

- **Projects** — Matches projects to your current workspace. Run `T3 Code: Add Project` (or click the folder-plus button in the sidebar title bar) to open a local folder without switching workspaces. For remote servers, add projects inside T3 Code.
- **Threads** — The sidebar and editor can show different threads. VS Code and Desktop share projects and saved threads on the same server, while drafts and client preferences stay local to each client.
- **Code references** — Select code in an editor and press `Ctrl+Alt+L` or right-click **Reference in T3 Code** to insert a snippet into the draft. Without a selection, `Ctrl+Alt+L` references the whole file, while the editor context menu or Command Palette quotes the current non-blank line (or the whole file on a blank line). Review the draft before sending. A local draft quote follows uniquely matching text after edits. Ambiguous or changed text falls back to T3 preview.
- **Native Git diffs** — Click a file name in a Git diff header to compare two read-only snapshots. The new `auto` default applies to workspace files only. Explicit preferences are preserved. Remote, binary, oversized and incomplete comparisons retain the T3 action.
- **Explorer references** — Select one or more files in the Explorer, right-click, and choose **Reference in T3 Code** to add them to the draft.
- **Git worktrees** — With a local server, opening a worktree or its subdirectory prioritizes resuming an unsettled top-level thread for that worktree. In multi-root workspaces, the first matching folder selects the initial thread while the sidebar displays matches for all folders. Remote servers match by project root only.

## Commands and shortcuts

| Command | Shortcut / Entry | Description |
| --- | --- | --- |
| `T3 Code: Open Sidebar` | Activity Bar | Focus the T3 Code sidebar view |
| `T3 Code: Open in Editor` | Sidebar title bar | Open T3 Code in an editor tab |
| `T3 Code: Add Project` | Sidebar title bar | Pick and add a local folder to the paired local server |
| `T3 Code: Connection Status` | Status bar or Command Palette | Check the server, pairing and build versions. Retry, open settings or copy diagnostics. |
| `T3 Code: Copy Diagnostics` | Command Palette | Copy versions, server type, pairing status and view count. The report excludes URLs, credentials and paths. |
| `T3 Code: Refresh` | Sidebar title bar | Reload the T3 Code sidebar and any open T3 Code editor tab, recheck the server and session, and keep the saved pairing |
| `Reference in T3 Code` | `Ctrl+Alt+L` / Editor & Explorer context menu (**Reference in T3 Code**) | Add the active file, selection, or Explorer files to the draft |
| `T3 Code: Forget Pairing` | Command Palette | Remove the currently detected server's token from VS Code SecretStorage |

## Settings

| Setting | Scope | Default | Description |
| --- | --- | --- | --- |
| `t3code.serverUrl` | User / Machine | `""` | Leave empty to auto-detect local T3 Desktop. Set an HTTPS origin or local loopback HTTP origin (without path, query, hash, or credentials) before pairing with another server. |
| `t3code.autoOpenWorkspace` | User / Machine | `prompt` | Controls adding unmatched workspace folders to a paired local server: `prompt` asks first, `always` adds automatically, and `never` requires manual addition. Local folders are never auto-added to remote servers. |
| `t3code.fileOpenMode` | User / Workspace | `auto` | Controls chat file links, draft quotes and Git diffs: `preview` opens them in T3's panel, `auto` opens workspace files in VS Code, and `vscode` also opens other local files after confirmation. Remote files or failed opens fall back to T3 preview. |

## Connection, security, and notes

- **Auto-reconnect** — The extension checks the server every 6 seconds and reconnects automatically with the saved access token once the server returns. If the token is revoked or expired, pair again with a new one-time token.
- **Server trust** — Only pair with a server you trust. Default client permissions include file reads and writes, terminal access, and agent actions.
- **Revoking access** — `T3 Code: Forget Pairing` removes the local token from VS Code SecretStorage while that server is detected/online. To revoke access on the server, remove the client in T3 Code under **Settings → Sharing & access**.
- **Remote servers** — Remote files do not open as local files in VS Code and remain in T3 preview.

## More information

Open **Settings → About** in T3 Code to view the Extension version, bundled T3 Web version, upstream commit, and release channel (pinned in [`.t3code-release.json`](https://github.com/BINGWU2003/t3code-vscode/blob/main/.t3code-release.json)).

[Changelog](https://github.com/BINGWU2003/t3code-vscode/blob/main/CHANGELOG.md) · [Maintenance guide (Chinese)](https://github.com/BINGWU2003/t3code-vscode/blob/main/docs/maintenance.md) · [Web adaptations (Chinese)](https://github.com/BINGWU2003/t3code-vscode/blob/main/docs/web-diff-summary.md) · [Extension license](https://github.com/BINGWU2003/t3code-vscode/blob/main/LICENSE.md) · [T3 Code license](https://github.com/BINGWU2003/t3code-vscode/blob/main/LICENSE.t3code)

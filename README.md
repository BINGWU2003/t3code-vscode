# T3 Code for VS Code

> This extension is independently developed by the community and is not affiliated with, endorsed by, or maintained by T3 Tools, Inc.

**English** · [简体中文](https://github.com/BINGWU2003/t3code-vscode/blob/main/README.zh-CN.md)

[![T3 Code v0.1.18 Stable](https://img.shields.io/badge/T3_Code-v0.1.18_Stable-27864a)](https://github.com/pingdotgg/t3code/releases/tag/v0.1.18)

Chat with your T3 Code agents in the VS Code sidebar or an editor tab. Press **Ctrl+Alt+L** to add the current file or selection to your draft. With a local server, click an inserted snippet in the composer to jump back to the matching lines in VS Code.

[![Select code in VS Code and press Ctrl+Alt+L to ask T3 Code](docs/media/selection-en.png)](https://github.com/user-attachments/assets/f8f4e48b-4a85-49e3-85e8-cd1f91abab5c)

[Watch 20s demo (MP4)](https://github.com/user-attachments/assets/f8f4e48b-4a85-49e3-85e8-cd1f91abab5c) · [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=BINGWU2003.t3code-vscode) · [Open VSX](https://open-vsx.org/extension/BINGWU2003/t3code-vscode) · [GitHub Releases](https://github.com/BINGWU2003/t3code-vscode/releases/latest)

## Get started

Primarily built and verified on Windows (other platforms are not fully verified; the shortcut is `Ctrl+Alt+L` across platforms). Requires VS Code 1.97+, a trusted workspace, and a local T3 Code Desktop or reachable T3 Server with an agent configured.

1. **Install** from [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=BINGWU2003.t3code-vscode), [Open VSX](https://open-vsx.org/extension/BINGWU2003/t3code-vscode), or a VSIX from [GitHub Releases](https://github.com/BINGWU2003/t3code-vscode/releases/latest).
2. **Open** T3 Code from the Activity Bar (`T3 Code: Open Sidebar`) or via `T3 Code: Open in Editor`.
3. **Pair** by copying a one-time token from **Settings → Sharing & access** in T3 Code and pasting only the token into the pairing page (full links are rejected).

## Working with projects and code

- **Projects & worktrees** — Matches projects to your workspace. Use `T3 Code: Add Project` (or the sidebar folder-plus button) to add a local folder without switching workspaces; on remote servers, add projects inside T3 Code. With a local server, opening a Git worktree prioritizes resuming its unsettled top-level thread.
- **Threads** — Sidebar and editor tabs can show different threads. Projects and saved threads are shared with T3 Desktop on the same server, while drafts and client preferences stay local.
- **Code & Explorer references** — Press `Ctrl+Alt+L` or right-click **Reference in T3 Code** in an editor or the Explorer. Without a selection, `Ctrl+Alt+L` references the whole file, while menus/Command Palette quote the current non-blank line (or the whole file on a blank line). Local draft quotes follow uniquely matching text after edits, falling back to T3 preview if ambiguous or changed.
- **Native Git diffs** — Click a file name in a Git diff header to compare two read-only snapshots. By default (`auto`), workspace files open in VS Code; remote, binary, oversized, or incomplete diffs keep T3's action.

## Commands and shortcuts

| Command | Entry / Shortcut | Description |
| --- | --- | --- |
| `T3 Code: Open Sidebar` | Activity Bar | Focus the T3 Code sidebar view |
| `T3 Code: Open in Editor` | Sidebar title bar | Open T3 Code in an editor tab |
| `T3 Code: Add Project` | Sidebar title bar | Pick and add a local folder to the paired local server |
| `T3 Code: Connection Status` | Status bar / Command Palette | Check server, pairing, and versions; retry, open settings, or copy diagnostics |
| `T3 Code: Copy Diagnostics` | Command Palette | Copy versions, server type, pairing state, and view count (no URLs, tokens, or paths) |
| `T3 Code: Refresh` | Sidebar title bar | Recheck server/session and reload open T3 views while keeping saved pairing |
| `Reference in T3 Code` | `Ctrl+Alt+L` / Editor & Explorer context menu | Add the active file, selection, or Explorer files to the draft |
| `T3 Code: Forget Pairing` | Command Palette | Remove the detected server's token from VS Code SecretStorage |

## Settings

| Setting | Scope | Default | Description |
| --- | --- | --- | --- |
| `t3code.serverUrl` | User / Machine | `""` | Leave empty to auto-detect local T3 Desktop, or set an HTTPS / local loopback HTTP origin (without path, query, hash, or credentials). |
| `t3code.autoOpenWorkspace` | User / Machine | `prompt` | Controls adding unmatched workspace folders to a paired local server: `prompt`, `always`, or `never` (never auto-added to remote servers). |
| `t3code.fileOpenMode` | User / Workspace | `auto` | Controls chat file links, draft quotes, and Git diffs: `preview` (T3 panel), `auto` (workspace files in VS Code), or `vscode` (also other local files after confirmation). Remote files or failures fall back to T3 preview. |

## Connection and security

- **Auto-reconnect** — Periodically checks server availability and reconnects automatically with the saved access token once the server returns. If the token is revoked or expired, pair again with a new one-time token.
- **Server trust & revocation** — Only pair with trusted servers (default permissions include file read/write, terminal, and agent actions). `T3 Code: Forget Pairing` clears the local token while the server is detected; revoke server-side access in T3 Code under **Settings → Sharing & access**.
- **Remote servers** — Remote files never open as local VS Code files and remain in T3 preview.

## More information

Open **Settings → About** in T3 Code to view the Extension version, bundled T3 Web version, upstream commit, and release channel (pinned in [`.t3code-release.json`](https://github.com/BINGWU2003/t3code-vscode/blob/main/.t3code-release.json)).

[Changelog](https://github.com/BINGWU2003/t3code-vscode/blob/main/CHANGELOG.md) · [Maintenance guide (Chinese)](https://github.com/BINGWU2003/t3code-vscode/blob/main/docs/maintenance.md) · [Extension license](https://github.com/BINGWU2003/t3code-vscode/blob/main/LICENSE.md) · [T3 Code license](https://github.com/BINGWU2003/t3code-vscode/blob/main/LICENSE.t3code)

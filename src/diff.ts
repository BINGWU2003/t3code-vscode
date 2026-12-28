import type { ExtensionContext, ViewColumn } from 'vscode'
import type { DiffPayload } from '../shared/protocol'
import { randomUUID } from 'node:crypto'
import { basename, isAbsolute, resolve } from 'node:path'
import { commands, Uri, workspace } from 'vscode'
import { t } from '../shared/i18n'

const scheme = 't3code-diff'

export function diffPaths({ root, oldPath, path }: DiffPayload) {
  const paths = [...new Set([oldPath, path])]
  if (!isAbsolute(root) || paths.some(name => isAbsolute(name) || name.split(/[\\/]/).includes('..') || /^[a-z]:/i.test(name)))
    return []
  return paths.map(name => Uri.file(resolve(root, name)))
}

export function createDiffProvider(ctx: ExtensionContext) {
  // Use immutable snapshots for both sides, including the right side of historical diffs.
  const snapshots = new Map<string, string>()
  ctx.subscriptions.push(
    workspace.registerTextDocumentContentProvider(scheme, {
      provideTextDocumentContent(uri) {
        const content = snapshots.get(uri.toString())
        if (content === undefined)
          throw new Error(t.diffExpired)
        return content
      },
    }),
    workspace.onDidCloseTextDocument((doc) => {
      if (doc.uri.scheme === scheme)
        snapshots.delete(doc.uri.toString())
    }),
  )

  return async (data: DiffPayload, viewColumn: ViewColumn) => {
    if (snapshots.size >= 32)
      return false
    const id = randomUUID()
    const left = Uri.from({ scheme, path: `/${id}/before/${basename(data.oldPath)}` })
    const right = Uri.from({ scheme, path: `/${id}/after/${basename(data.path)}` })
    snapshots.set(left.toString(), data.before)
    snapshots.set(right.toString(), data.after)
    try {
      await commands.executeCommand('vscode.diff', left, right, `T3 · ${data.path}`, { viewColumn, preview: true })
      return true
    }
    catch {
      snapshots.delete(left.toString())
      snapshots.delete(right.toString())
      return false
    }
  }
}

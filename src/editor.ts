import type { ExtensionContext, Uri as FileUri, ViewColumn } from 'vscode'
import type { DiffPayload } from '../shared/protocol'
import type { ComposerReferencePayload } from './editorReference'
import { isAbsolute, resolve } from 'node:path'
import { commands, Position, Range, Uri, window, workspace } from 'vscode'
import { createDiffProvider, diffPaths } from './diff'
import { fileBoundary } from './fileAccess'
import { locateQuote, quoteHash } from './quoteLocation'
import { settings } from './workspace'

type Quote = Extract<ComposerReferencePayload, { kind: 'quote' }>
interface QuoteTarget {
  id: string
  path: string
  range: Quote['range']
  hash: string
}

async function confirmFile(file: FileUri, workspaceOnly = false, missing = false) {
  const boundary = await fileBoundary(file.fsPath, settings().folders, missing)
  if (boundary === 'invalid')
    return false
  return boundary === 'workspace'
    || (!workspaceOnly && (await window.showWarningMessage(`打开工作区外文件 ${file.fsPath}？`, '打开')) === '打开')
}

export function createEditor(ctx: ExtensionContext) {
  const showDiff = createDiffProvider(ctx)
  const quotes = ctx.workspaceState.get<QuoteTarget[]>('quoteTargets', [])
  return {
    async openDiff(data: DiffPayload, column: ViewColumn) {
      const mode = settings().fileOpenMode
      if (mode === 'preview')
        return false
      const paths = diffPaths(data)
      if (!paths.length)
        return false
      for (const file of paths) {
        if (!await confirmFile(file, mode === 'workspace', true))
          return false
      }
      return showDiff(data, column)
    },
    remember(id: string, payload: Quote) {
      quotes.unshift({ id, path: payload.fsPath, range: payload.range, hash: quoteHash(payload.code) })
      quotes.splice(256)
      void ctx.workspaceState.update('quoteTargets', quotes)
    },
    async openQuote({ id, snippet }: { id: string, snippet: string }, column: ViewColumn) {
      const mode = settings().fileOpenMode
      if (mode === 'preview')
        return false
      const target = quotes.find(item => item.id === id)
      if (!target)
        return false
      const file = Uri.file(target.path)
      if (!await confirmFile(file, mode === 'workspace'))
        return false
      const document = await workspace.openTextDocument(file)
      const { start, end } = target.range
      let selection = new Range(start.line, start.character, end.line, end.character)
      if (!document.validateRange(selection).isEqual(selection) || quoteHash(document.getText(selection)) !== target.hash) {
        const moved = locateQuote(document.getText(), snippet, target.hash)
        if (!moved)
          return false
        selection = new Range(document.positionAt(moved.start), document.positionAt(moved.end))
      }
      const existing = window.visibleTextEditors.find(editor => editor.document === document)
      await window.showTextDocument(document, { selection, viewColumn: existing?.viewColumn ?? column })
      return true
    },
    async openFile({ path, root, workspaceOnly }: { path: string, root?: string | null, workspaceOnly?: boolean }, column: ViewColumn) {
      const uri = path.startsWith('file://') ? Uri.parse(path) : null
      if (uri?.authority)
        return false
      const raw = uri ? uri.fsPath + (uri.fragment ? `#${uri.fragment}` : '') : path
      const match = raw.match(/^(.*?)(?:[:#]L?(\d+)(?::(\d+))?(?:-L?\d+(?::\d+)?)?)?$/)
      if (!match)
        return false
      const [, name, line, col] = match
      if (!isAbsolute(name) && (!root || !isAbsolute(root)))
        return false
      const file = Uri.file(isAbsolute(name) ? name : resolve(root!, name))
      const mode = settings().fileOpenMode
      // Explicit editor commands omit workspaceOnly. Chat links follow the user's preference.
      if (workspaceOnly !== undefined && mode === 'preview')
        return false
      if (!await confirmFile(file, workspaceOnly === true || (workspaceOnly !== undefined && mode === 'workspace')))
        return false
      const viewColumn = window.visibleTextEditors.find(e => e.document.uri.toString() === file.toString())?.viewColumn ?? column
      const pos = new Position(Math.max(0, Number(line || 1) - 1), Math.max(0, Number(col || 1) - 1))
      await workspace.fs.stat(file)
      try {
        await window.showTextDocument(file, { selection: new Range(pos, pos), viewColumn })
      }
      catch {
        await commands.executeCommand('vscode.open', file, { viewColumn })
      }
      return true
    },
  }
}

import type { ExtensionContext, Uri as FileUri, ViewColumn } from 'vscode'
import type { ComposerReferencePayload } from './editorReference'
import { createHash } from 'node:crypto'
import { isAbsolute, resolve } from 'node:path'
import { commands, Position, Range, Uri, window, workspace } from 'vscode'

type Quote = Extract<ComposerReferencePayload, { kind: 'quote' }>
interface QuoteTarget {
  id: string
  path: string
  range: Quote['range']
  hash: string
}

function quoteHash(code: string) {
  return createHash('sha256').update(code.replaceAll('\r\n', '\n')).digest('hex')
}

async function confirmFile(file: FileUri) {
  return !!workspace.getWorkspaceFolder(file)
    || (await window.showWarningMessage(`打开工作区外文件 ${file.fsPath}？`, '打开')) === '打开'
}

export function createEditor(ctx: ExtensionContext) {
  const quotes = ctx.workspaceState.get<QuoteTarget[]>('quoteTargets', [])
  return {
    remember(id: string, payload: Quote) {
      quotes.unshift({ id, path: payload.fsPath, range: payload.range, hash: quoteHash(payload.code) })
      quotes.splice(256)
      void ctx.workspaceState.update('quoteTargets', quotes)
    },
    async openQuote(id: string, column: ViewColumn) {
      const target = quotes.find(item => item.id === id)
      if (!target)
        return false
      const file = Uri.file(target.path)
      if (!await confirmFile(file))
        return false
      const document = await workspace.openTextDocument(file)
      const { start, end } = target.range
      const selection = new Range(start.line, start.character, end.line, end.character)
      if (!document.validateRange(selection).isEqual(selection) || quoteHash(document.getText(selection)) !== target.hash)
        return false
      const existing = window.visibleTextEditors.find(editor => editor.document === document)
      await window.showTextDocument(document, { selection, viewColumn: existing?.viewColumn ?? column })
      return true
    },
    async openFile({ path, root, workspaceOnly }: { path: string, root?: string | null, workspaceOnly?: boolean }, column: ViewColumn) {
      const uri = path.startsWith('file://') ? Uri.parse(path) : null
      const raw = uri ? uri.fsPath + (uri.fragment ? `#${uri.fragment}` : '') : path
      const match = raw.match(/^(.*?)(?:[:#]L?(\d+)(?::(\d+))?(?:-L?\d+(?::\d+)?)?)?$/)
      if (!match)
        return false
      const [, name, line, col] = match
      if (!isAbsolute(name) && (!root || !isAbsolute(root)))
        return false
      const file = Uri.file(isAbsolute(name) ? name : resolve(root!, name))
      if (workspaceOnly && !workspace.getWorkspaceFolder(file))
        return false
      if (!await confirmFile(file))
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

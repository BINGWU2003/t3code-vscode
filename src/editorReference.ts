import { relative } from 'node:path'

export interface InsertReferenceOptions {
  omitCursorLine?: boolean
}

export interface EditorPositionLike {
  readonly line: number
  readonly character: number
}

export interface EditorSelectionLike {
  readonly start: EditorPositionLike
  readonly end: EditorPositionLike
  readonly isEmpty: boolean
}

export interface TextEditorLike<S extends EditorSelectionLike = EditorSelectionLike> {
  readonly document: {
    readonly uri: { readonly scheme: string, readonly fsPath: string }
    readonly getText: (selection?: S) => string
    readonly lineAt?: (line: number) => { readonly text: string }
  }
  readonly selection: S
}

export interface FileReferenceTarget {
  readonly fsPath: string
  readonly relativePath: string
}

export type ComposerReferencePayload
  = | {
    readonly kind: 'file'
    readonly files: readonly FileReferenceTarget[]
  }
  | {
    readonly kind: 'quote'
    readonly range: { start: EditorPositionLike, end: EditorPositionLike }
    readonly fsPath: string
    readonly relativePath: string
    readonly startLine: number
    readonly endLine: number
    readonly code: string
  }

function toRelativePath(fsPath: string, workspaceRoot?: string): string {
  const normalizedFull = fsPath.replaceAll('\\', '/')
  if (!workspaceRoot)
    return normalizedFull
  const rel = relative(workspaceRoot, fsPath)
  if (!rel || rel.startsWith('..') || /^[a-z]:[\\/]|^\//i.test(rel))
    return normalizedFull
  return rel.replaceAll('\\', '/')
}

export function buildFileUriPayload(
  uris: ReadonlyArray<{ readonly scheme: string, readonly fsPath: string }>,
  resolveWorkspaceRoot: (uri: { readonly scheme: string, readonly fsPath: string }) => string | undefined,
): ComposerReferencePayload {
  const files: FileReferenceTarget[] = []
  const seen = new Set<string>()
  for (const uri of uris) {
    if (uri.scheme !== 'file' || seen.has(uri.fsPath))
      continue
    seen.add(uri.fsPath)
    files.push({
      fsPath: uri.fsPath,
      relativePath: toRelativePath(uri.fsPath, resolveWorkspaceRoot(uri)),
    })
  }
  if (files.length === 0)
    throw new Error('请先选择本地文件。')
  return { kind: 'file', files }
}

/** Capture before changing focus; getText(selection) preserves unsaved edits and partial lines. */
export function buildEditorReferencePayload<S extends EditorSelectionLike>(
  editor: TextEditorLike<S>,
  workspaceRoot?: string,
  options?: InsertReferenceOptions,
): ComposerReferencePayload {
  const { document, selection } = editor
  if (document.uri.scheme !== 'file')
    throw new Error('请先选择本地文件。')

  const fsPath = document.uri.fsPath
  const relativePath = toRelativePath(fsPath, workspaceRoot)

  if (selection.isEmpty) {
    if (options?.omitCursorLine === true) {
      return {
        kind: 'file',
        files: [{ fsPath, relativePath }],
      }
    }
    const lineNumber = selection.start.line + 1
    const lineText = document.lineAt?.(selection.start.line)?.text ?? ''
    if (!lineText.trim()) {
      return {
        kind: 'file',
        files: [{ fsPath, relativePath }],
      }
    }
    return {
      kind: 'quote',
      fsPath,
      relativePath,
      startLine: lineNumber,
      range: {
        start: { line: selection.start.line, character: 0 },
        end: { line: selection.start.line, character: lineText.length },
      },
      endLine: lineNumber,
      code: lineText,
    }
  }

  const startLine = selection.start.line + 1
  const endLine = selection.end.character === 0 && selection.end.line > selection.start.line
    ? selection.end.line
    : selection.end.line + 1
  return {
    kind: 'quote',
    fsPath,
    relativePath,
    startLine,
    endLine,
    code: document.getText(selection),
    range: {
      start: { line: selection.start.line, character: selection.start.character },
      end: { line: selection.end.line, character: selection.end.character },
    },
  }
}

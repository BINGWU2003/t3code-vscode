import { describe, expect, it } from 'vitest'
import { buildEditorReferencePayload, buildFileUriPayload } from '../src/editorReference'

describe('editorReference', () => {
  it('builds file payload for empty selection when omitCursorLine is true, and quote payload otherwise', () => {
    const editor = {
      document: {
        uri: { scheme: 'file', fsPath: '/workspace/src/index.ts' },
        getText: () => '',
        lineAt: () => ({ text: 'export function activate() {' }),
      },
      selection: {
        start: { line: 14, character: 7 },
        end: { line: 14, character: 7 },
        isEmpty: true,
      },
    }
    expect(buildEditorReferencePayload(editor, '/workspace', { omitCursorLine: true })).toEqual({
      kind: 'file',
      files: [{ fsPath: '/workspace/src/index.ts', relativePath: 'src/index.ts' }],
    })
    expect(buildEditorReferencePayload(editor, '/workspace')).toEqual({
      kind: 'quote',
      fsPath: '/workspace/src/index.ts',
      relativePath: 'src/index.ts',
      startLine: 15,
      range: { start: { line: 14, character: 0 }, end: { line: 14, character: 28 } },
      endLine: 15,
      code: 'export function activate() {',
    })
  })

  it('builds quote payload for multi-line selections with exclusive trailing newline adjusted', () => {
    const selected = 'const a = 1\n```\nconst b = 2\n'
    const editor = {
      document: {
        uri: { scheme: 'file', fsPath: '/workspace/src/app.ts' },
        getText: () => selected,
      },
      selection: {
        start: { line: 9, character: 0 },
        end: { line: 12, character: 0 },
        isEmpty: false,
      },
    }
    expect(buildEditorReferencePayload(editor, '/workspace', { omitCursorLine: true })).toEqual({
      kind: 'quote',
      fsPath: '/workspace/src/app.ts',
      relativePath: 'src/app.ts',
      startLine: 10,
      range: { start: editor.selection.start, end: editor.selection.end },
      endLine: 12,
      code: selected,
    })
  })

  it('preserves partial lines and zero-based UTF-16 columns', () => {
    const start = { line: 3, character: 5 }
    const end = { line: 3, character: 7 }
    const payload = buildEditorReferencePayload({
      document: { uri: { scheme: 'file', fsPath: '/src/app.ts' }, getText: () => '😀' },
      selection: { start, end, isEmpty: false },
    })
    expect(payload).toMatchObject({ kind: 'quote', startLine: 4, endLine: 4, range: { start, end } })
  })

  it('builds multi-file payload from explorer URIs', () => {
    const uris = [
      { scheme: 'file', fsPath: '/workspace/src/server.ts' },
      { scheme: 'file', fsPath: '/workspace/src/index.ts' },
    ]
    expect(buildFileUriPayload(uris, () => '/workspace')).toEqual({
      kind: 'file',
      files: [
        { fsPath: '/workspace/src/server.ts', relativePath: 'src/server.ts' },
        { fsPath: '/workspace/src/index.ts', relativePath: 'src/index.ts' },
      ],
    })
  })
})

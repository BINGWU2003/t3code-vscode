import type { ComposerReferencePayload } from '../shared/protocol'
import type { Connection } from './connection'
import type { createEditor } from './editor'
import type { InsertReferenceOptions } from './editorReference'
import type { ViewManager, Views } from './view'
import { randomUUID } from 'node:crypto'
import * as vscode from 'vscode'
import { t } from '../shared/i18n'
import { buildEditorReferencePayload, buildFileUriPayload } from './editorReference'
import { resolveInsertTarget } from './insertTarget'

const { Uri, window, workspace } = vscode

export function createReferenceCommand(views: Views, manager: ViewManager, connection: Connection, editor: ReturnType<typeof createEditor>) {
  return async (arg?: unknown, selectedUris?: unknown[]) => {
    let payload: ComposerReferencePayload
    try {
      const uris = Array.isArray(selectedUris) && selectedUris.length > 0
        ? selectedUris.filter((item): item is vscode.Uri => item instanceof Uri && item.scheme === 'file')
        : arg instanceof Uri && arg.scheme === 'file'
          ? [arg]
          : []
      if (uris.length > 0) {
        payload = buildFileUriPayload(uris, uri => workspace.getWorkspaceFolder(uri as vscode.Uri)?.uri.fsPath)
      }
      else {
        const editor = window.activeTextEditor
        if (!editor || editor.document.uri.scheme !== 'file') {
          void window.showInformationMessage(t.localFile)
          return
        }
        const options: InsertReferenceOptions | undefined = typeof arg === 'object' && arg !== null
          ? arg as InsertReferenceOptions
          : undefined
        const root = workspace.getWorkspaceFolder(editor.document.uri)?.uri.fsPath
        payload = buildEditorReferencePayload(editor, root, options)
      }
    }
    catch (error) {
      void window.showInformationMessage(error instanceof Error ? error.message : t.localFile)
      return
    }
    const target = await resolveInsertTarget(views, () => manager.active, manager.open, () => manager.sidebar, () => {
      if (connection.endpoint)
        return connection.endpoint.token ? 'paired' : 'unpaired'
      return !connection.busy && connection.state.mode === 'offline' ? 'offline' : 'connecting'
    }, manager.listeners)
    const state = target && views.get(target.view)
    if (!connection.endpoint?.token) {
      void window.showInformationMessage(connection.endpoint ? t.pair : t.offline)
      return
    }
    if (!target || !state?.visible() || state.channel !== target.channel || state.targetId !== target.targetId) {
      void window.showInformationMessage(t.waitComposer)
      return
    }
    let id: string | undefined
    if (payload.kind === 'quote' && connection.endpoint.local) {
      id = `vscode-${randomUUID()}`
    }
    try {
      const inserted = await state.client.request('insert', { ...payload, targetId: target.targetId, ...(id ? { id } : {}) })
      if (!inserted)
        void window.showInformationMessage(t.targetChanged)
      else if (id && payload.kind === 'quote')
        editor.remember(id, payload)
    }
    catch {
      void window.showWarningMessage(t.insertFailed)
    }
  }
}

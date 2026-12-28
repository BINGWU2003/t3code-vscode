import type { Settings } from '../shared/protocol'
import { workspace } from 'vscode'
import { normalizeFileMode } from '../shared/protocol'

export function settings(): Settings {
  const config = workspace.getConfiguration('t3code')
  const mode = config.get<string>('autoOpenWorkspace', 'prompt')
  return {
    folders: workspace.workspaceFolders?.filter(f => f.uri.scheme === 'file').map(f => f.uri.fsPath) ?? [],
    autoOpenWorkspace: mode === 'always' || mode === 'never' ? mode : 'prompt',
    fileOpenMode: normalizeFileMode(config.get('fileOpenMode', 'auto')),
  }
}

export function serverUrl() {
  return workspace.getConfiguration('t3code').get('serverUrl', '').trim()
}

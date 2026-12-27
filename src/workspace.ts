import type { Settings } from '../shared/protocol'
import type { HostClient } from '../shared/rpc'
import process from 'node:process'
import { window, workspace } from 'vscode'
import { normalizeFileMode } from '../shared/protocol'

export function settings(): Settings {
  const config = workspace.getConfiguration('t3code')
  return {
    folders: workspace.workspaceFolders?.filter(f => f.uri.scheme === 'file').map(f => f.uri.fsPath) ?? [],
    autoOpenWorkspace: config.get<Settings['autoOpenWorkspace']>('autoOpenWorkspace', 'prompt'),
    fileOpenMode: normalizeFileMode(config.get('fileOpenMode', 'auto')),
  }
}

export async function addProject(client: HostClient, workspaceRoot: string) {
  try {
    if (!await client.request('addProject', { version: 1, type: 'open-workspace', platform: process.platform, workspaceRoot }))
      throw new Error('无法打开项目')
  }
  catch (error) {
    void window.showErrorMessage(`添加项目失败：${error instanceof Error ? error.message : '操作失败'}`)
  }
}

import type { HostEvent, Settings } from './protocol'
import { randomUUID } from 'node:crypto'
import process from 'node:process'
import { workspace } from 'vscode'

export function settings(): Settings {
  const config = workspace.getConfiguration('t3code')
  return {
    folders: workspace.workspaceFolders?.filter(f => f.uri.scheme === 'file').map(f => f.uri.fsPath) ?? [],
    autoOpenWorkspace: config.get<Settings['autoOpenWorkspace']>('autoOpenWorkspace', 'prompt'),
    fileOpenMode: config.get<Settings['fileOpenMode']>('fileOpenMode', 'preview'),
  }
}

export function addProject(channel: string, workspaceRoot: string): HostEvent {
  return {
    channel,
    kind: 'event',
    type: 'addProject',
    request: { version: 1, requestId: randomUUID(), type: 'open-workspace', platform: process.platform, workspaceRoot },
  }
}

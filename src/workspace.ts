import type { HostClient } from '../shared/rpc'
import process from 'node:process'
import { window } from 'vscode'
import { t } from '../shared/i18n'

export async function addProject(client: HostClient, workspaceRoot: string, navigation?: number) {
  try {
    const platform = process.platform
    if (platform !== 'win32' && platform !== 'linux' && platform !== 'darwin')
      throw new Error('Unsupported platform')
    return await client.request('addProject', { version: 1, type: 'open-workspace', platform, workspaceRoot, ...(navigation === undefined ? {} : { navigation }) })
  }
  catch (error) {
    void window.showErrorMessage(`${t.addFailed} · ${error instanceof Error ? error.message : t.failed}`)
    return false
  }
}

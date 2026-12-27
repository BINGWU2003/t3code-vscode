import type { Settings } from '../shared/protocol'

export function workspaceDecision(prompt: (folder: string) => Promise<boolean>) {
  const seen = new Set<string>()
  return async ({ folders, autoOpenWorkspace }: Settings, folder: string) => {
    if (!folders.includes(folder) || autoOpenWorkspace === 'never' || seen.has(folder))
      return false
    seen.add(folder)
    return autoOpenWorkspace === 'always' || prompt(folder)
  }
}

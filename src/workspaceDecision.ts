import type { Settings } from '../shared/protocol'
import { normalizePathKey } from '../shared/paths'

export function workspaceDecision(prompt: (folder: string) => Promise<boolean>) {
  const seen = new Set<string>()
  return async ({ folders, autoOpenWorkspace }: Settings, folder: string, add: () => Promise<boolean>) => {
    const key = normalizePathKey(folder)
    if (!folders.includes(folder) || autoOpenWorkspace === 'never' || seen.has(key))
      return false
    seen.add(key)
    let retain = false
    try {
      if (autoOpenWorkspace === 'prompt' && !await prompt(folder)) {
        retain = true
        return false
      }
      retain = await add()
      return retain
    }
    finally {
      if (!retain)
        seen.delete(key)
    }
  }
}

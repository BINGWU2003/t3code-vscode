import { validDiff } from '../shared/protocol'

// Let the upstream loader verify the selection and hunk contents. Never infer
// a missing side from a partial patch, the current file, or a blank document.
export function createNativeDiff(client, environmentId, local, mode) {
  return async (targetId, root, load) => {
    if (!local || targetId !== environmentId || !root || mode() === 'preview')
      return false
    try {
      const { oldFile, newFile } = await load()
      const payload = {
        root,
        path: newFile?.name,
        oldPath: oldFile?.name,
        before: oldFile?.contents,
        after: newFile?.contents,
      }
      if (!validDiff(payload) || mode() === 'preview')
        return false
      return await client.request('openDiff', payload)
    } catch {
      return false
    }
  }
}

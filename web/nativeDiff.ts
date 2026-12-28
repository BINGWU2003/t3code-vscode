import type { Settings } from '../shared/protocol'
import type { createClient } from '../shared/rpc'
import { validDiff } from '../shared/protocol'

interface Snapshot { name: string, contents: string }
type LoadFiles = () => Promise<{ oldFile?: Snapshot | null, newFile?: Snapshot | null }>

// Let the upstream loader verify the selection and hunk contents. Never infer
// a missing side from a partial patch, the current file, or a blank document.
export function createNativeDiff(client: Pick<ReturnType<typeof createClient>, 'request'>, environmentId: string, local: boolean, mode: () => Settings['fileOpenMode']) {
  return async (targetId: string, root: string | null | undefined, load: LoadFiles) => {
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
    }
    catch {
      return false
    }
  }
}

import { lstat, realpath } from 'node:fs/promises'
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path'

function contains(root: string, file: string) {
  const path = relative(root, file)
  return !isAbsolute(path) && path !== '..' && !path.startsWith(`..${sep}`)
}

// A deleted file can still have a complete Git comparison. Resolve its nearest
// existing ancestor, but never treat a dangling link as a deleted file.
async function physicalPath(path: string, missing: boolean): Promise<string> {
  let ancestor = path
  for (;;) {
    try {
      await lstat(ancestor)
    }
    catch (error) {
      if (!missing || (error as NodeJS.ErrnoException).code !== 'ENOENT' || dirname(ancestor) === ancestor)
        throw error
      ancestor = dirname(ancestor)
      continue
    }
    return resolve(await realpath(ancestor), relative(ancestor, path))
  }
}

export async function fileBoundary(path: string, folders: string[], missing = false) {
  if (!isAbsolute(path) || /^[\\/]{2}/.test(path) || path.includes('\0'))
    return 'invalid'
  try {
    const actual = await physicalPath(path, missing)
    for (const folder of folders) {
      if (contains(folder, path) && contains(await realpath(folder), actual))
        return 'workspace'
    }
    return 'outside'
  }
  catch {
    return 'invalid'
  }
}

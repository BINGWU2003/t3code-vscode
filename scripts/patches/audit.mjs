import fs from 'node:fs'
import { resolve } from 'node:path'

// Read only the files touched by the adapter. A later patch sees earlier replacements.
export function createAudit(web) {
  const changes = new Set()
  const files = new Map()
  const loaded = new Set()
  function patch(name, file, from, to, expected = 1) {
    if (changes.has(name))
      throw new Error(`Repeated T3 patch: ${name}`)
    const id = resolve(web, 'src', file).replaceAll('\\', '/')
    const source = files.get(id) ?? fs.readFileSync(id, 'utf8').replaceAll('\r\n', '\n')
    const parts = source.split(from)
    if (!from || !Number.isSafeInteger(expected) || expected < 1 || parts.length !== expected + 1)
      throw new Error(`T3 patch ${file}#${name}: expected ${expected} matches, found ${parts.length - 1}`)
    files.set(id, parts.join(to))
    changes.add(name)
  }

  function load(id) {
    // TanStack Router compiles lazy routes from a second request for the same source.
    // Leave other Vite requests (e.g. ?raw and ?url) to their own loaders.
    const key = id.replaceAll('\\', '/').replace(/\?tsr-(?:split|shared)=[^&?]+$/, '')
    if (files.has(key)) {
      loaded.add(key)
      return files.get(key)
    }
  }

  function verify() {
    for (const file of files.keys()) {
      if (!loaded.has(file))
        throw new Error(`Patched module missing from T3 build: ${file}`)
    }
    return changes.size
  }
  return { patch, load, verify, files }
}

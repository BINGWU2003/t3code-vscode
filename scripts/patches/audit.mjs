import fs from 'node:fs'
import { join } from 'node:path'

// Each call declares a unique purpose, target and exact match count.
// Only run against a fresh staging tree. Never silently accept an old replacement.
export function createAudit(output) {
  const changes = new Set()
  function patch(name, file, from, to, expected = 1) {
    if (changes.has(name))
      throw new Error(`Repeated T3 patch: ${name}`)
    const path = join(output, 'src', file)
    const source = fs.readFileSync(path, 'utf8')
    const parts = source.split(from)
    if (!from || !Number.isSafeInteger(expected) || expected < 1 || parts.length !== expected + 1)
      throw new Error(`T3 patch ${file}#${name}: expected ${expected} matches, found ${parts.length - 1}`)
    fs.writeFileSync(path, parts.join(to))
    changes.add(name)
  }
  return { patch, changes }
}

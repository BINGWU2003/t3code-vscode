import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, it } from 'vitest'
import { createAudit } from '../scripts/patches/audit.mjs'

it('requires exact T3 anchors, unique names and literal replacements', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 't3-patch-'))
  try {
    fs.mkdirSync(path.join(dir, 'src'))
    const file = path.join(dir, 'src/entry.ts')
    fs.writeFileSync(file, 'a a')
    const { patch, load, verify } = createAudit(dir)
    expect(() => patch('open', 'entry.ts', 'missing', 'a')).toThrow(/found 0/)
    expect(() => patch('open', 'entry.ts', 'a', 'b')).toThrow(/found 2/)
    patch('open', 'entry.ts', 'a', '$&', 2)
    expect(fs.readFileSync(file, 'utf8')).toBe('a a')
    expect(() => verify()).toThrow(/missing/)
    expect(load(file)).toBe('$& $&')
    expect(verify()).toBe(1)
    expect(() => patch('open', 'entry.ts', '$&', 'a')).toThrow(/Repeated/)
  }
  finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

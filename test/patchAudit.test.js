import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, it } from 'vitest'
import { web, webAdapter } from '../scripts/adapt.mjs'
import { createAudit } from '../scripts/patches/audit.mjs'

it('keeps workspace navigation in the lazy home component', () => {
  const { load } = webAdapter()
  const home = path.join(web, 'src/routes/_chat.index.tsx')
  expect(load(`${home}?tsr-split=component`)).toContain('useWorkspaceLanding(defaultProject')
})

it('serves patched pairing code to router modules only, leaving Vite assets untouched', () => {
  const { load } = webAdapter()
  const pair = path.join(web, 'src/routes/pair.tsx')
  expect(load(`${pair}?tsr-split=component`)).toContain('window.t3Host.reload()')
  expect(load(`${pair}?tsr-shared=1`)).toBe(load(pair))
  expect(load(`${pair}?raw`)).toBeUndefined()
  expect(load(`${pair}?url`)).toBeUndefined()
})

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

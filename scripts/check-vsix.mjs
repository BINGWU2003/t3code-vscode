import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'
import { strFromU8, unzipSync } from 'fflate'
import { buildInfo } from './build-info.mjs'

const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const file = process.argv[2] ?? `${pkg.name}-${pkg.version}.vsix`
const zip = unzipSync(readFileSync(file))
function entry(path) {
  const data = zip[`extension/${path}`]
  assert(data?.length, `Missing VSIX entry: ${path}`)
  return data
}
const manifest = JSON.parse(strFromU8(entry('package.json')))
for (const key of ['name', 'publisher', 'version', 'main', 'license'])
  assert.equal(manifest[key], pkg[key])
assert.deepEqual(JSON.parse(strFromU8(entry('dist/web/upstream.json'))), buildInfo('.'))
for (const path of ['dist/index.cjs', 'dist/web/assets/main.js', 'LICENSE.md', ...pkg.files.filter(name => /LICENSE|NOTICE/.test(name)), pkg.icon, 'res/tab.svg', 'res/activitybar.svg'])
  entry(path)
for (const name of ['third-party-licenses.json', 'LICENSE.pierre-words', 'NOTICE.pierre-words', 'LICENSE.ghostty', 'LICENSE.nerd-fonts'])
  entry(`dist/web/${name}`)
const assets = Object.keys(zip).filter(name => name.startsWith('extension/dist/web/assets/'))
for (const pattern of [/\/main-[^/]+\.css$/, /\/ghostty-vt-[^/]+\.wasm$/, /\/ghostty-write-pty-[^/]+\.wasm$/, /\/SymbolsNerdFontMono-Regular-[^/]+\.woff2$/])
  assert(assets.some(name => pattern.test(name)), `Missing Webview asset: ${pattern}`)
// The eager route can pass patch auditing while the lazy component uses upstream code.
const chunks = JSON.parse(strFromU8(entry('dist/web/.vite/manifest.json')))
for (const [route, marker] of [['_chat.index', 'latestWorkspaceThread'], ['pair', 'window.t3Host.reload(']]) {
  const chunk = chunks[`src/routes/${route}.tsx?tsr-split=component`]?.file
  assert(chunk, `Missing route component: ${route}`)
  assert(strFromU8(entry(`dist/web/${chunk}`)).includes(marker), `Missing route patch in ${chunk}: ${marker}`)
}
for (const name of readdirSync('dist/web', { recursive: true, withFileTypes: true })) {
  if (!name.isFile())
    continue
  const path = join(name.parentPath, name.name).replaceAll('\\', '/')
  assert(zip[`extension/${path}`], path)
}
for (const path of Object.keys(zip))
  assert(!/^extension\/(?:src|shared|test|upstream|node_modules|scripts|\.github|web|packages|\.cache)\//.test(path), path)
console.log('Verified', file, buildInfo('.').tag)

import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { strFromU8, unzipSync } from 'fflate'
import { buildInfo } from './build-info.mjs'

const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const file = `${pkg.name}-${pkg.version}.vsix`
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
for (const name of readdirSync('dist/web', { recursive: true, withFileTypes: true })) {
  if (!name.isFile())
    continue
  const path = join(name.parentPath, name.name).replaceAll('\\', '/')
  assert(zip[`extension/${path}`], path)
}
for (const path of Object.keys(zip))
  assert(!/^extension\/(?:src|shared|test|upstream|node_modules|scripts|\.github|t3-web\/\.cache|packages\/t3-sdk\/src)\//.test(path), path)
console.log('Verified', file, buildInfo('.').tag)

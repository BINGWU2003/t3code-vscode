import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { currentRelease, replaceOutputs, upstream as root, webCache } from './upstream.mjs'

const web = `${root}/apps/web`
const stamp = `${webCache}/.version`

function cacheKey(release) {
  const hash = createHash('sha256')
    .update(release.commit)
    .update(fs.readFileSync('scripts/prepare-web.mjs'))
    .update(fs.readFileSync('scripts/adapt.mjs'))
  for (const file of fs.readdirSync('scripts/patches').sort())
    hash.update(file).update(fs.readFileSync(path.join('scripts/patches', file)))
  return hash.digest('hex')
}

// The caller owns the backup during a full sync.
export function generateWeb(release, output = webCache) {
  const key = cacheKey(release)
  fs.cpSync(`${web}/public`, `${output}/public`, { recursive: true })
  const terminal = `${root}/packages/terminal-ghostty/src`
  if (fs.existsSync(terminal)) {
    fs.copyFileSync(`${terminal}/fonts/LICENSE`, `${output}/public/LICENSE.nerd-fonts`)
    fs.writeFileSync(`${output}/public/LICENSE.ghostty`, execFileSync('git', ['-C', root, 'show', 'HEAD:native/libghostty-vt/LICENSE']))
  }
  for (const file of fs.readdirSync(`${web}/src`, { recursive: true, withFileTypes: true })) {
    if (!file.isFile() || /\.(?:test|bench|stories)\./.test(file.name))
      continue
    const source = path.join(file.parentPath, file.name)
    const dest = path.join(output, path.relative(web, source))
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    if (/\.[tj]sx?$/.test(file.name)) {
      const code = fs.readFileSync(source, 'utf8')
        .replaceAll('\r\n', '\n')
        .replaceAll(/(["'])@t3tools\//g, '$1t3-sdk/')
        .replaceAll(/(["'])@pierre\/words\//g, '$1t3-sdk/pierre-words/')
      fs.writeFileSync(dest, code)
    }
    else {
      fs.copyFileSync(source, dest)
    }
  }
  execFileSync(process.execPath, ['scripts/adapt.mjs', output], { stdio: 'inherit' })
  fs.writeFileSync(path.join(output, '.version'), key)
}

export function prepareWeb() {
  const release = currentRelease()
  if (fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8') === cacheKey(release)
    && fs.existsSync(`${webCache}/src/bootstrap.ts`) && fs.existsSync(`${webCache}/public/apple-touch-icon.png`)) {
    return
  }
  // Keep the last working tree readable until all files and patches are ready.
  fs.mkdirSync('.cache', { recursive: true })
  const pending = fs.mkdtempSync('.cache/t3-web-')
  try {
    generateWeb(release, pending)
    replaceOutputs([webCache], () => fs.renameSync(pending, webCache))
  }
  finally {
    fs.rmSync(pending, { recursive: true, force: true, maxRetries: 3 })
  }
}

if (import.meta.main) {
  process.chdir(path.resolve(import.meta.dirname, '..'))
  prepareWeb()
}

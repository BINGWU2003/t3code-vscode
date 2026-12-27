import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

export const upstream = 'upstream/t3code'
export const lock = '.t3code-release.json'
export const webCache = 't3-web/.cache'
const webOutputs = [webCache, 't3-web/LICENSE.t3code', 't3-web/gt.config.json', 't3-web/package.json']
const sdkOutputs = ['package.json', 'src', 'vendor', 'dist', 'tsconfig.json', 'upstream.json', 'LICENSE.pierre-words', 'NOTICE.pierre-words']
export const generated = [...webOutputs, ...sdkOutputs.map(name => `packages/t3-sdk/${name}`)]
export const json = file => JSON.parse(fs.readFileSync(file, 'utf8'))
export const git = (...args) => execFileSync('git', ['-C', upstream, ...args], { encoding: 'utf8' }).trim()
export const stable = /^v\d+\.\d+\.\d+$/

function releaseCommit(tag) {
  const ref = `refs/tags/${tag}`
  // A shallow submodule checkout can fetch the pinned commit without its tag.
  if (!git('tag', '--list', tag) && git('rev-parse', '--is-shallow-repository') === 'true')
    git('fetch', '--no-tags', '--depth=1', 'origin', `${ref}:${ref}`)
  return git('rev-parse', '--verify', `${ref}^{commit}`)
}

export function currentRelease() {
  const current = json(lock)
  if (!fs.existsSync(`${upstream}/.git`))
    throw new Error('请先运行 git submodule update --init --recursive')
  if (!stable.test(current.tag) || !/^[a-f0-9]{40}$/.test(current.commit)
    || !Number.isFinite(Date.parse(current.releasedAt))
    || git('rev-parse', 'HEAD') !== current.commit
    || releaseCommit(current.tag) !== current.commit
    || git('status', '--porcelain', '--untracked-files=all')) {
    throw new Error(`请检查子模块工作区、tag 与 ${lock} 的提交是否一致`)
  }
  return current
}

// Rename only owned outputs on the same volume. Keep backups if restoration fails.
export function replaceOutputs(files, generate) {
  const temp = fs.mkdtempSync('.t3-sync-')
  const moved = []
  try {
    for (const file of files) {
      const backup = path.join(temp, file)
      fs.mkdirSync(path.dirname(backup), { recursive: true })
      if (fs.existsSync(file))
        fs.renameSync(file, backup)
      moved.push([file, backup])
    }
    generate(temp)
  }
  catch (error) {
    for (const [file, backup] of moved.reverse()) {
      fs.rmSync(file, { recursive: true, force: true, maxRetries: 3 })
      if (fs.existsSync(backup))
        fs.renameSync(backup, file)
    }
    fs.rmSync(temp, { recursive: true, force: true })
    throw error
  }
  fs.rmSync(temp, { recursive: true, force: true, maxRetries: 3 })
}

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { parseArgs } from 'node:util'
import { cancel, confirm, isCancel, select } from '@clack/prompts'
import { refreshBadge } from './build-info.mjs'
import { currentRelease, git, lock, replaceOutputs, stable, upstream } from './upstream.mjs'

const repo = 'pingdotgg/t3code'
const remote = 'https://github.com/pingdotgg/t3code.git'

async function github(endpoint) {
  const headers = { 'User-Agent': 't3code-vscode' }
  if (process.env.GITHUB_TOKEN)
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`
  const response = await fetch(`https://api.github.com/repos/${repo}${endpoint}`, {
    headers,
    signal: AbortSignal.timeout(30000),
  })
  if (!response.ok)
    throw new Error(`GitHub ${response.status} ${endpoint}`)
  return response.json()
}

function isStable(r) {
  return r.draft === false && r.prerelease === false && stable.test(r.tag_name)
    && Number.isFinite(Date.parse(r.published_at))
}

export async function recent(request = github) {
  const results = []
  for (let page = 1; results.length < 20; page++) {
    const batch = await request(`/releases?per_page=100&page=${page}`)
    results.push(...batch.filter(isStable))
    if (batch.length < 100)
      break
  }
  if (!results.length)
    throw new Error('没有找到正式 Release')
  return results.slice(0, 20)
}

export function validateRelease(release, tag, commit) {
  if (!isStable(release) || release.tag_name !== tag || !/^[a-f0-9]{40}$/.test(commit)
    || release.target_commitish !== commit) {
    throw new Error(`无法确认正式 Release 的 target_commitish 与 Git tag 一致 ${tag}`)
  }
  return { tag, commit, releasedAt: release.published_at }
}

async function resolveRelease(tag) {
  if (!stable.test(tag))
    throw new Error('只支持稳定版 vX.Y.Z')
  const release = await github(`/releases/tags/${tag}`)
  const ref = `refs/tags/${tag}`
  const refs = git('ls-remote', '--exit-code', remote, ref, `${ref}^{}`).split('\n')
  const commit = (refs.find(line => line.endsWith('^{}')) ?? refs[0]).split('\t')[0]
  return validateRelease(release, tag, commit)
}

function clean() {
  const status = execFileSync('git', ['status', '--porcelain', '--untracked-files=all', '--ignore-submodules=none'], { encoding: 'utf8' })
  if (status)
    throw new Error('工作区有未提交修改，请先提交或暂存到 stash')
}

function run(command) {
  execFileSync(process.platform === 'win32' ? 'cmd.exe' : 'sh', process.platform === 'win32' ? ['/d', '/s', '/c', command] : ['-c', command], { stdio: 'inherit' })
}

export function update(current, next, execute = run) {
  const files = [lock, 'README.md', 'README.zh-CN.md', 'LICENSE.t3code', 'dist']
  const original = git('rev-parse', '--abbrev-ref', 'HEAD')
  try {
    git('checkout', '--detach', next.commit)
    replaceOutputs(files, (backup) => {
      for (const file of ['README.md', 'README.zh-CN.md'])
        fs.copyFileSync(path.join(backup, file), file)
      fs.writeFileSync(lock, `${JSON.stringify(next, null, 2)}\n`)
      fs.copyFileSync(path.join(upstream, 'LICENSE'), 'LICENSE.t3code')
      refreshBadge()
      execute('pnpm setup:upstream')
      execute('pnpm typecheck')
      execute('pnpm build')
      execute('pnpm test')
    })
  }
  catch (error) {
    if (original === 'HEAD')
      git('checkout', '--detach', current.commit)
    else
      git('checkout', original)
    // Recreate workspace links using the restored upstream lockfile.
    try {
      execute('pnpm setup:upstream')
    }
    catch (restoreError) {
      throw new AggregateError([error, restoreError], '升级失败且原版依赖未能恢复，请执行 pnpm setup:upstream', { cause: error })
    }
    throw error
  }
}

async function main() {
  const { values: { tag, check } } = parseArgs({
    args: process.argv.slice(2).filter(arg => arg !== '--'),
    options: { tag: { type: 'string' }, check: { type: 'boolean' } },
  })
  const current = currentRelease()
  console.log('当前版本', current.tag, current.commit)
  if (!check)
    clean()
  const verified = await resolveRelease(current.tag)
  if (verified.commit !== current.commit || verified.releasedAt !== current.releasedAt)
    throw new Error('远端 Release 与本地锁定记录不一致')

  let choice = tag
  if (!tag) {
    const releases = await recent()
    const options = releases.map(r => ({
      value: r.tag_name,
      label: [r.tag_name, r.published_at.slice(0, 10), r.tag_name === current.tag ? '当前' : ''].join(' ').trim(),
    }))
    if (check) {
      console.log(options.map(o => o.label).join('\n'))
      return
    }
    choice = await select({ message: '选择稳定版', options })
    if (isCancel(choice))
      return cancel('已取消')
  }
  if (choice === current.tag) {
    console.log('已经是所选版本')
    return
  }
  const next = await resolveRelease(choice)
  const direction = Date.parse(next.releasedAt) > Date.parse(current.releasedAt) ? '升级' : '回滚'
  console.log(direction, current.tag, '→', next.tag, next.commit)
  if (check)
    return
  if (!tag) {
    const ok = await confirm({ message: `确认${direction}到 ${next.tag}？`, initialValue: false })
    if (ok !== true)
      return cancel('已取消')
  }
  const ref = `refs/tags/${next.tag}`
  git('fetch', '--no-tags', '--depth=1', remote, `${ref}:${ref}`)
  if (git('rev-parse', `${ref}^{commit}`) !== next.commit)
    throw new Error('下载期间 tag 发生变化')
  clean()
  update(current, next)
  execFileSync('git', ['diff', '--shortstat'], { stdio: 'inherit' })
  console.log('请检查 git status 并手动提交')
}

if (import.meta.main) {
  main().catch((error) => {
    console.error(error.message, error.cause?.message ?? '')
    process.exitCode = 1
  })
}

import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import process from 'node:process'
import { badge, buildInfo } from './build-info.mjs'
import { currentRelease, upstream } from './upstream.mjs'

if (!existsSync(`${upstream}/.git`))
  execFileSync('git', ['submodule', 'update', '--init', '--', upstream], { stdio: 'inherit' })

currentRelease()
for (const file of ['README.md', 'README.zh-CN.md']) {
  if (!readFileSync(file, 'utf8').includes(badge(buildInfo('.'))))
    throw new Error(`${file} 的上游版本徽章与锁定版本不一致`)
}
if (!readFileSync('LICENSE.t3code').equals(readFileSync(`${upstream}/LICENSE`)))
  throw new Error('LICENSE.t3code 与锁定的上游许可不一致')

// Corepack selects the package manager pinned by the upstream workspace.
const args = ['pnpm', '--filter', '@t3tools/web...', '--filter', '@t3tools/monorepo', '--filter', './scripts', 'install', '--ignore-scripts', '--frozen-lockfile']
const options = { cwd: upstream, stdio: 'inherit' }
if (process.platform === 'win32')
  execFileSync('cmd.exe', ['/d', '/s', '/c', 'corepack', ...args], options)
else
  execFileSync('corepack', args, options)
currentRelease()

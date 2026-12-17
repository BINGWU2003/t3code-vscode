import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { badge, buildInfo } from './build-info.mjs'

const changes = execFileSync('git', ['status', '--porcelain', '--untracked-files=all', '--', 'packages/t3-sdk/package.json', 't3-web', 'upstream/t3code'], { encoding: 'utf8' })
  .split('\n')
  .filter(line => line && line[1] !== ' ')
if (changes.length)
  throw new Error(`生成结果或子模块与 Git 索引不一致\n${changes.join('\n')}`)

if (!fs.readFileSync('README.md', 'utf8').includes(badge(buildInfo('.'))))
  throw new Error('README 版本徽章与锁定版本不一致')

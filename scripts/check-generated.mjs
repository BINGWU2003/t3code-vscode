import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { badge, buildInfo } from './build-info.mjs'
import { generated, upstream } from './upstream.mjs'

const trackedCopies = execFileSync('git', ['ls-files', '--', 't3-web/src', 't3-web/public', 't3-web/.cache'], { encoding: 'utf8' })
if (trackedCopies)
  throw new Error('上游 Web 源码与静态资源应只保存在本地缓存，不能纳入 Git 索引')

const changes = execFileSync('git', ['status', '--porcelain', '--untracked-files=all', '--', ...generated, upstream], { encoding: 'utf8' })
  .split('\n')
  .filter(line => line && line[1] !== ' ')
if (changes.length)
  throw new Error(`生成结果或子模块与 Git 索引不一致\n${changes.join('\n')}`)

if (!fs.readFileSync('README.md', 'utf8').includes(badge(buildInfo('.'))))
  throw new Error('README 版本徽章与锁定版本不一致')

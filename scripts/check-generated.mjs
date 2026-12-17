import { execFileSync } from 'node:child_process'

const changes = execFileSync('git', ['status', '--porcelain', '--untracked-files=all', '--', 't3-web', 'upstream/t3code'], { encoding: 'utf8' })
  .split('\n')
  .filter(line => line && line[1] !== ' ')
if (changes.length)
  throw new Error(`生成结果或子模块与 Git 索引不一致\n${changes.join('\n')}`)

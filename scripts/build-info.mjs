import fs from 'node:fs'
import { json, lock, stable } from './upstream.mjs'

export function buildInfo(root) {
  return releaseInfo(json(`${root}/${lock}`), json(`${root}/package.json`).version)
}

export function releaseInfo(release, extensionVersion) {
  if (!stable.test(release.tag)
    || !/^[a-f0-9]{40}$/.test(release.commit) || !Number.isFinite(Date.parse(release.releasedAt))) {
    throw new Error('无效的上游正式版锁定记录')
  }
  return {
    ...release,
    repository: 'pingdotgg/t3code',
    channel: 'stable',
    extensionVersion,
  }
}

export function badge({ tag }) {
  return `[![T3 Code ${tag} Stable](https://img.shields.io/badge/T3_Code-${tag}_Stable-27864a)](https://github.com/pingdotgg/t3code/releases/tag/${tag})`
}

export function refreshBadge() {
  const line = badge(buildInfo('.'))
  for (const file of ['README.md', 'README.zh-CN.md']) {
    const text = fs.readFileSync(file, 'utf8')
    const next = text.replace(/^\[!\[T3 Code .*$/m, () => line)
    if (!next.includes(line))
      throw new Error(`${file} 缺少版本徽章`)
    if (text !== next)
      fs.writeFileSync(file, next)
  }
}

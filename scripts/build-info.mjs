import fs from 'node:fs'
import { json, lock, stable } from './upstream.mjs'

export function buildInfo(root) {
  const release = json(`${root}/${lock}`)
  const web = json(`${root}/t3-web/package.json`)
  if (!stable.test(release.tag) || release.tag !== `v${web.version}`
    || !/^[a-f0-9]{40}$/.test(release.commit) || !Number.isFinite(Date.parse(release.releasedAt))) {
    throw new Error('Web 版本与正式版锁定记录不一致，请执行 pnpm sync')
  }
  return {
    ...release,
    repository: 'pingdotgg/t3code',
    channel: 'stable',
    extensionVersion: json(`${root}/package.json`).version,
    sdkVersion: web.dependencies['t3-sdk'],
  }
}

export function badge({ tag, sdkVersion }) {
  return `[![T3 Code ${tag} Stable](https://img.shields.io/badge/T3_Code-${tag}_Stable-27864a)](https://github.com/pingdotgg/t3code/releases/tag/${tag}) [![T3 SDK ${sdkVersion}](https://img.shields.io/badge/T3_SDK-${sdkVersion}-2563eb)](https://www.npmjs.com/package/t3-sdk/v/${sdkVersion})`
}

export function refreshBadge() {
  const text = fs.readFileSync('README.md', 'utf8')
  const line = badge(buildInfo('.'))
  const next = text.replace(/^\[!\[T3 Code .*$/m, () => line)
  if (!next.includes(line))
    throw new Error('README 缺少版本徽章')
  if (text !== next)
    fs.writeFileSync('README.md', next)
}

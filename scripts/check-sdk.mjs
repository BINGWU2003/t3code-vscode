import { json, lock } from './upstream.mjs'

const sdk = 't3-web/node_modules/t3-sdk/'
const release = json(lock)
if (json(`${sdk}upstream.json`).commit !== release.commit
  || json(`${sdk}package.json`).version !== json('t3-web/package.json').dependencies['t3-sdk']) {
  throw new Error('SDK 与锁定的上游提交不匹配，请检查已安装的依赖或使用 --sdk 指定对应的已发布版本')
}

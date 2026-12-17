import { buildInfo } from './build-info.mjs'
import { json } from './upstream.mjs'

const sdk = 't3-web/node_modules/t3-sdk/'
const release = buildInfo('.')
const metadata = json(`${sdk}upstream.json`)
if (metadata.commit !== release.commit
  || (metadata.tag && metadata.tag !== release.tag)
  || json(`${sdk}package.json`).version !== release.sdkVersion) {
  throw new Error('SDK 与锁定的上游提交不匹配，请检查已安装的依赖或使用 --sdk 指定对应的已发布版本')
}

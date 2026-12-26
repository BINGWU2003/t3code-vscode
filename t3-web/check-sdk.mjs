import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { buildInfo } from '../scripts/build-info.mjs'
import { json } from '../scripts/upstream.mjs'

const release = buildInfo('.')
const metadata = json('packages/t3-sdk/dist/upstream.json')
if (fileURLToPath(import.meta.resolve('t3-sdk')) !== fs.realpathSync('packages/t3-sdk/index.js')
  || metadata.commit !== release.commit || metadata.tag !== release.tag
  || json('packages/t3-sdk/package.json').version !== release.tag.slice(1)
  || !fs.existsSync('packages/t3-sdk/dist/contracts/src/baseSchemas.js')) {
  throw new Error('请运行 pnpm install 和 pnpm build，确认 Web 使用当前上游提交构建的本地 SDK')
}

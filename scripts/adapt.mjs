import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { createAudit } from './patches/audit.mjs'
import { composer } from './patches/composer.mjs'
import { connection } from './patches/connection.mjs'
import { integration } from './patches/integration.mjs'
import { workspace } from './patches/workspace.mjs'
import { upstream } from './upstream.mjs'

export const root = resolve(import.meta.dirname, '..')
export const web = resolve(root, upstream, 'apps/web')
export const fromWeb = createRequire(resolve(web, 'package.json'))
const paths = JSON.parse(readFileSync(resolve(root, 'web/tsconfig.json'), 'utf8')).compilerOptions.paths
function aliasRoot(name) {
  const [source] = paths[`${name}/*`]
  return resolve(root, 'web', source.slice(0, -2))
}
export const alias = { '~': aliasRoot('~'), '@vscode': aliasRoot('@vscode') }

export function webPatches() {
  const audit = createAudit(web)
  const { patch } = audit
  connection(patch)
  workspace(patch, web)
  composer(patch, web)
  integration(patch)

  return audit
}

export function webAdapter() {
  const { load, verify } = webPatches()
  // Resolve imports from the extension's hooks and tests as if they lived in apps/web.
  const adapter = `${alias['@vscode'].replaceAll('\\', '/')}/`
  const tests = `${resolve(root, 'test').replaceAll('\\', '/')}/`
  return {
    name: 't3code-vscode',
    enforce: 'pre',
    resolveId(id, importer) {
      if ((importer?.startsWith(adapter) || importer?.startsWith(tests))
        && /^(?:@t3tools\/|react$|@tanstack\/react-router$|gt-react$|effect\/)/.test(id)) {
        return this.resolve(id, resolve(web, 'src/bootstrap.ts'), { skipSelf: true })
      }
    },
    load,
    generateBundle() {
      console.log('Verified %d T3 Web patches', verify())
    },
  }
}

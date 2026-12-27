import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { parse } from 'yaml'
import { generateWeb } from './prepare-web.mjs'
import { currentRelease, generated, replaceOutputs, upstream as root } from './upstream.mjs'

const release = currentRelease()
const { catalog } = parse(fs.readFileSync(`${root}/pnpm-workspace.yaml`, 'utf8'))
const web = `${root}/apps/web`
const pkg = JSON.parse(fs.readFileSync(`${web}/package.json`))
const deps = { ...pkg.dependencies }
for (const k of [
  'oxc-transform-react',
  '@generaltranslation/compiler',
  '@tailwindcss/vite',
  'tailwindcss',
  '@tanstack/router-plugin',
  '@vitejs/plugin-react',
  'gt',
])
  deps[k] = pkg.devDependencies[k]
for (const [k, v] of Object.entries(deps)) {
  if (v === 'catalog:')
    deps[k] = catalog[k]
  if (k.startsWith('@t3tools/') || k === '@pierre/words')
    delete deps[k]
}
deps.vite = '^8.0.0'
deps['t3-sdk'] = 'workspace:*'
replaceOutputs(generated, (backup) => {
  fs.copyFileSync(path.join(backup, 'packages/t3-sdk/package.json'), 'packages/t3-sdk/package.json')
  execFileSync(process.execPath, ['scripts/prepare.mjs', '--sync'], { cwd: 'packages/t3-sdk', stdio: 'inherit' })
  fs.writeFileSync(
    't3-web/package.json',
    `${JSON.stringify(
      {
        name: 't3-web',
        private: true,
        type: 'module',
        scripts: { build: 'node ../scripts/prepare-web.mjs && vite build' },
        version: release.tag.slice(1),
        dependencies: deps,
      },
      null,
      2,
    )}\n`,
  )
  fs.copyFileSync(`${root}/LICENSE`, 't3-web/LICENSE.t3code')
  const config = fs.readFileSync(`${web}/gt.config.json`, 'utf8').replaceAll('"src/', '".cache/src/')
  fs.writeFileSync('t3-web/gt.config.json', config)
  generateWeb(release)
})
console.log('已同步', release.tag, release.commit)

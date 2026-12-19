import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { parse } from 'yaml'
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
        scripts: { build: 'vite build' },
        version: release.tag.slice(1),
        dependencies: deps,
      },
      null,
      2,
    )}\n`,
  )
  fs.cpSync(`${web}/public`, 't3-web/public', { recursive: true })
  const terminal = `${root}/packages/terminal-ghostty/src`
  if (fs.existsSync(terminal)) {
    fs.copyFileSync(`${terminal}/fonts/LICENSE`, 't3-web/public/LICENSE.nerd-fonts')
    fs.writeFileSync('t3-web/public/LICENSE.ghostty', execFileSync('git', ['-C', root, 'show', 'HEAD:native/libghostty-vt/LICENSE']))
  }
  fs.copyFileSync(`${web}/gt.config.json`, 't3-web/gt.config.json')
  fs.copyFileSync(`${root}/LICENSE`, 't3-web/LICENSE.t3code')
  for (const file of fs.readdirSync(`${web}/src`, { recursive: true, withFileTypes: true })) {
    if (!file.isFile() || /\.(?:test|bench|stories)\./.test(file.name))
      continue
    const source = path.join(file.parentPath, file.name)
    const dest = path.join('t3-web', path.relative(web, source))
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    if (/\.[tj]sx?$/.test(file.name)) {
      const code = fs.readFileSync(source, 'utf8')
        .replaceAll('\r\n', '\n')
        .replaceAll(/(["'])@t3tools\//g, '$1t3-sdk/')
        .replaceAll(/(["'])@pierre\/words\//g, '$1t3-sdk/pierre-words/')
      fs.writeFileSync(dest, code)
    }
    else {
      fs.copyFileSync(source, dest)
    }
  }
  execFileSync(process.execPath, ['scripts/adapt.mjs'], { stdio: 'inherit' })
})
console.log('已同步', release.tag, release.commit)

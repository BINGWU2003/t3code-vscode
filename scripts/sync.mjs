import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { parse } from 'yaml'

const root = path.resolve(process.argv[2] || 'D:/Download/t3code-main')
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
const sdk = JSON.parse(fs.readFileSync('t3-web/package.json', 'utf8')).dependencies['t3-sdk']
if (!/^\d+\.\d+\.\d+$/.test(sdk))
  throw new Error('Pin an exact t3-sdk release before syncing')
deps['t3-sdk'] = sdk
fs.rmSync('t3-web/deps', { recursive: true, force: true })
fs.writeFileSync(
  't3-web/package.json',
  JSON.stringify(
    {
      private: true,
      type: 'module',
      scripts: { build: 'vite build' },
      version: pkg.version,
      dependencies: deps,
    },
    null,
    2,
  ),
)
for (const name of ['src', 'public', 'gt.config.json']) {
  fs.cpSync(`${web}/${name}`, `t3-web/${name}`, {
    recursive: true,
    filter: f => !/\.(?:test|bench|stories)\./.test(f),
  })
}
fs.copyFileSync(`${root}/LICENSE`, 't3-web/LICENSE.t3code')
for (const file of fs.readdirSync('t3-web/src', { recursive: true })) {
  if (!/\.[tj]sx?$/.test(file))
    continue
  const p = `t3-web/src/${file}`
  const original = fs.readFileSync(p, 'utf8')
  const code = original
    .replaceAll(/(["'])@t3tools\//g, '$1t3-sdk/')
    .replaceAll(/(["'])@pierre\/words\//g, '$1t3-sdk/pierre-words/')
  if (code !== original)
    fs.writeFileSync(p, code)
}
await import('./adapt.mjs')
